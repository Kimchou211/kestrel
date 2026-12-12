import { createLocalJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';
import type { Context, MiddlewareHandler } from 'hono';
import type { AppEnv, FirebaseUser } from './env';

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const MAX_ID_TOKEN_AGE_SECONDS = 60 * 60;

interface FirebaseJwkSet {
  keys: JsonWebKey[];
}

interface CachedJwks {
  expiresAt: number;
  getKey: JWTVerifyGetKey;
}

let cachedJwks: CachedJwks | undefined;

class JwksUnavailableError extends Error {}

function jwksCacheLifetime(response: Response): number {
  const maxAge = response.headers.get('cache-control')?.match(/(?:^|,)\s*max-age=(\d+)/i)?.[1];
  return maxAge ? Number(maxAge) * 1000 : 60 * 60 * 1000;
}

async function getFirebaseJwkSet(): Promise<JWTVerifyGetKey> {
  if (cachedJwks && cachedJwks.expiresAt > Date.now()) {
    return cachedJwks.getKey;
  }

  let response: Response;
  try {
    response = await fetch(FIREBASE_JWKS_URL);
  } catch {
    throw new JwksUnavailableError('Firebase signing keys are temporarily unavailable.');
  }
  if (!response.ok) {
    throw new JwksUnavailableError('Firebase signing keys are temporarily unavailable.');
  }

  let jwks: FirebaseJwkSet;
  try {
    jwks = (await response.json()) as FirebaseJwkSet;
  } catch {
    throw new JwksUnavailableError('Firebase signing keys are temporarily unavailable.');
  }
  if (!Array.isArray(jwks.keys) || jwks.keys.length === 0) {
    throw new JwksUnavailableError('Firebase signing keys are temporarily unavailable.');
  }

  let getKey: JWTVerifyGetKey;
  try {
    getKey = createLocalJWKSet(jwks);
  } catch {
    throw new JwksUnavailableError('Firebase signing keys are temporarily unavailable.');
  }
  cachedJwks = {
    getKey,
    expiresAt: Date.now() + jwksCacheLifetime(response),
  };
  return getKey;
}

export async function verifyFirebaseIdToken(
  token: string,
  projectId: string
): Promise<FirebaseUser> {
  if (!projectId) {
    throw new JwksUnavailableError('Firebase project ID is not configured.');
  }

  const { payload } = await jwtVerify(token, await getFirebaseJwkSet(), {
    algorithms: ['RS256'],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
    maxTokenAge: MAX_ID_TOKEN_AGE_SECONDS,
    requiredClaims: ['sub', 'iat', 'exp'],
  });

  return mapFirebaseUser(payload);
}

function mapFirebaseUser(payload: JWTPayload): FirebaseUser {
  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    throw new Error('Invalid Firebase token subject.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > Math.floor(Date.now() / 1000) + 60) {
    throw new Error('Invalid Firebase token issue time.');
  }

  return {
    uid: payload.sub,
    ...(typeof payload.email === 'string' ? { email: payload.email } : {}),
  };
}

export const requireFirebaseAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const authorization = c.req.header('Authorization');
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) {
    return c.json({ error: 'A Firebase ID token is required.' }, 401);
  }

  let user: FirebaseUser;
  try {
    user = await verifyFirebaseIdToken(token, c.env.FIREBASE_PROJECT_ID);
  } catch (error) {
    if (error instanceof JwksUnavailableError) {
      return c.json({ error: error.message }, 503);
    }
    return c.json({ error: 'Invalid or expired Firebase ID token.' }, 401);
  }

  c.set('user', user);
  await next();
};

export function authenticatedUser(c: Context<AppEnv>): FirebaseUser {
  return c.get('user');
}

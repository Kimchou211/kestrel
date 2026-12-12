import { Hono } from 'hono';
import type { Context } from 'hono';
import { cors } from 'hono/cors';
import { runIntelligencePipeline } from './analysis';
import { authenticatedUser, requireFirebaseAuth } from './auth';
import type { AppEnv } from './env';
import {
  checkNeonConnection,
  deleteNeonJournal,
  insertNeonBacktest,
  listNeonJournal,
  listNeonSignals,
  upsertNeonJournal,
  upsertNeonSignal,
} from './neon';
import { RateLimitDurableObject } from './rateLimit';
import {
  computeSnapshotFromCandles,
  generateMarketSnapshot,
  getActiveSession,
  roundPrice,
  runBacktestSimulation,
  STYLE_TIMEFRAMES,
  SYMBOL_SPECS,
} from '../server/marketEngine';
import type {
  BacktestSimulationResult,
  CandleBar,
  ConfigStatus,
  DeepSignalResult,
  JournalEntryRecord,
  MarketSnapshot,
  MarketDataSource,
  PublicRuntimeConfig,
  TradingStyle,
} from '../types/trading';
import {
  getDefaultLlmProvider,
  getLlmProviderStatuses,
} from '../server/llmRouter';

const app = new Hono<AppEnv>();
const PUBLIC_PATHS = new Set([
  '/api/health',
  '/api/config/public',
  '/api/config/status',
  '/api/watchlist',
]);
const encoder = new TextEncoder();

interface JsonRecord {
  [key: string]: unknown;
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function isValidId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

function isDeepSignal(value: unknown): value is DeepSignalResult {
  if (!isRecord(value)) return false;
  return (
    isValidId(value.id) &&
    typeof value.symbol === 'string' &&
    value.symbol.length <= 20 &&
    ['BUY', 'SELL', 'NO_TRADE'].includes(String(value.direction)) &&
    ['Scalping', 'Intraday', 'Swing'].includes(String(value.style)) &&
    typeof value.primaryTimeframe === 'string' &&
    [value.entry, value.stopLoss, value.takeProfit1, value.takeProfit2, value.confidence, value.riskReward]
      .every((number) => typeof number === 'number' && Number.isFinite(number))
  );
}

function isJournalEntry(value: unknown): value is JournalEntryRecord {
  if (!isRecord(value)) return false;
  return (
    isValidId(value.id) &&
    typeof value.symbol === 'string' &&
    value.symbol.length <= 20 &&
    ['BUY', 'SELL'].includes(String(value.direction)) &&
    ['Scalping', 'Intraday', 'Swing'].includes(String(value.style)) &&
    ['WIN', 'LOSS', 'BREAKEVEN', 'OPEN'].includes(String(value.outcome)) &&
    [value.entryPrice, value.stopLoss, value.takeProfit, value.lotSize, value.pnlUsd, value.rMultiple]
      .every((number) => typeof number === 'number' && Number.isFinite(number))
  );
}

function isBacktestRun(value: unknown): value is BacktestSimulationResult {
  if (!isRecord(value)) return false;
  return (
    isValidId(value.id) &&
    typeof value.symbol === 'string' &&
    value.symbol.length <= 20 &&
    ['Scalping', 'Intraday', 'Swing'].includes(String(value.style)) &&
    typeof value.timeframe === 'string' &&
    typeof value.lookbackDays === 'number' &&
    typeof value.strictMode === 'boolean' &&
    [value.totalTrades, value.winRate, value.profitFactor, value.netR, value.maxDrawdownR]
      .every((number) => typeof number === 'number' && Number.isFinite(number))
  );
}

function isCandle(value: unknown): value is CandleBar {
  if (!isRecord(value)) return false;
  return [value.time, value.open, value.high, value.low, value.close, value.volume]
    .every((number) => typeof number === 'number' && Number.isFinite(number));
}

function getTradingStyle(value: string | undefined): TradingStyle {
  return value === 'Scalping' || value === 'Intraday' || value === 'Swing'
    ? value
    : 'Intraday';
}

function secretIsSet(value: string | undefined): boolean {
  return Boolean(value?.trim());
}

function geminiKeyIsSet(value: string | undefined): boolean {
  const trimmed = value?.trim();
  return Boolean(trimmed && trimmed !== 'MY_GEMINI_API_KEY');
}

function marketStatus(
  source: MarketDataSource,
  reason: string
): MarketSnapshot['marketStatus'] {
  return {
    source,
    label: source === 'mt5'
      ? 'Live'
      : source === 'demo'
        ? 'Demo data'
        : 'No data source',
    reason,
  };
}

interface MarketStreamTick {
  symbol: string;
  bid: number;
  ask: number;
  candle: CandleBar;
  timestamp: number;
  source: MarketDataSource;
  marketStatus: MarketSnapshot['marketStatus'];
}

async function getMt5StreamTick(
  env: AppEnv['Bindings'],
  symbol: string,
  timeframe: string
): Promise<{ tick?: MarketStreamTick; reason?: string }> {
  if (!secretIsSet(env.MT5_BRIDGE_URL)) {
    return { reason: 'missing MT5_BRIDGE_URL' };
  }
  if (!secretIsSet(env.MT5_BRIDGE_TOKEN)) {
    return { reason: 'missing MT5_BRIDGE_TOKEN' };
  }

  try {
    const query = new URLSearchParams({
      timeframe,
      bars: '140',
      suffix: env.MT5_SYMBOL_SUFFIX || '',
    });
    const response = await fetchBridge(
      env,
      `/mt5/market/${encodeURIComponent(symbol)}?${query.toString()}`
    );
    if (!response.ok) {
      return { reason: 'MT5 bridge did not return market data' };
    }
    const data: unknown = await response.json();
    if (
      !isRecord(data) ||
      !Array.isArray(data.candles) ||
      data.candles.length === 0 ||
      !data.candles.every(isCandle)
    ) {
      return { reason: 'MT5 bridge returned invalid candles' };
    }
    const candle = data.candles[data.candles.length - 1];
    const bid = typeof data.bid === 'number' ? data.bid : candle.close;
    const ask = typeof data.ask === 'number' ? data.ask : bid;
    return {
      tick: {
        symbol,
        bid,
        ask,
        candle,
        timestamp: Date.now(),
        source: 'mt5',
        marketStatus: marketStatus('mt5', 'MT5 bridge'),
      },
    };
  } catch {
    return { reason: 'bridge not reachable from cloud' };
  }
}

function sseEvent(event: string, payload: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!trimmed) throw new Error('MT5_BRIDGE_URL is not configured.');

  const parsed = new URL(trimmed);
  const localHttp = parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (parsed.protocol !== 'https:' && !localHttp) {
    throw new Error('MT5_BRIDGE_URL must use HTTPS except for a local development bridge.');
  }
  return trimmed;
}

async function fetchBridge(
  env: AppEnv['Bindings'],
  pathname: string,
  init: RequestInit = {}
): Promise<Response> {
  const token = env.MT5_BRIDGE_TOKEN?.trim();
  if (!token) throw new Error('MT5_BRIDGE_TOKEN is not configured.');

  const baseUrl = normalizeBaseUrl(env.MT5_BRIDGE_URL || '');
  try {
    return await fetch(`${baseUrl}${pathname}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...Object.fromEntries(new Headers(init.headers)),
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new Error('MT5 bridge is unreachable. The market will use the synthetic feed until it reconnects.');
  }
}

async function checkMt5Bridge(
  env: AppEnv['Bindings']
): Promise<ConfigStatus['mt5']> {
  const urlSet = secretIsSet(env.MT5_BRIDGE_URL);
  if (!urlSet) {
    return {
      urlSet: false,
      bridgeResponds: false,
      authenticated: false,
      reason: 'missing MT5_BRIDGE_URL',
    };
  }
  if (!secretIsSet(env.MT5_BRIDGE_TOKEN)) {
    return {
      urlSet: true,
      bridgeResponds: false,
      authenticated: false,
      reason: 'missing MT5_BRIDGE_TOKEN',
    };
  }

  try {
    const response = await fetchBridge(env, '/health');
    return {
      urlSet: true,
      bridgeResponds: true,
      authenticated: response.ok,
      reason: response.ok
        ? 'bridge reachable'
        : `bridge responded with HTTP ${response.status}`,
    };
  } catch {
    return {
      urlSet: true,
      bridgeResponds: false,
      authenticated: false,
      reason: 'bridge not reachable from cloud',
    };
  }
}

async function checkNeonStatus(
  env: AppEnv['Bindings']
): Promise<{ configured: boolean; connected: boolean }> {
  if (!secretIsSet(env.NEON_DATABASE_URL)) {
    return { configured: false, connected: false };
  }

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      checkNeonConnection(env),
      new Promise<{ configured: boolean; connected: boolean }>((resolve) => {
        timeoutId = setTimeout(
          () => resolve({ configured: true, connected: false }),
          5_000
        );
      }),
    ]);
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

async function rateLimit(
  c: Context<AppEnv>,
  bucket: string,
  maxRequests: number
): Promise<Response | null> {
  return rateLimitByKey(c, bucket, maxRequests, authenticatedUser(c).uid);
}

async function rateLimitByKey(
  c: Context<AppEnv>,
  bucket: string,
  maxRequests: number,
  key: string
): Promise<Response | null> {
  const limiter = c.env.RATE_LIMITER.getByName(`${bucket}:${key}`);
  const allowed = await limiter.consume(maxRequests, 60);
  return allowed ? null : c.json({ error: 'Rate limit exceeded. Try again shortly.' }, 429, {
    'Retry-After': '60',
  });
}

async function publicRateLimit(
  c: Context<AppEnv>,
  bucket: string,
  maxRequests: number
): Promise<Response | null> {
  const ipAddress = c.req.header('cf-connecting-ip') || 'local';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ipAddress));
  const key = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
  return rateLimitByKey(c, `public:${bucket}`, maxRequests, key);
}

app.use('/api/*', async (c, next) => {
  const ownOrigin = new URL(c.req.url).origin;
  const configuredOrigin = envOrigin(c.env.APP_URL);
  const corsHandler = cors({
    origin: (origin) =>
      origin && (origin === ownOrigin || origin === configuredOrigin) ? origin : '',
    allowHeaders: ['Authorization', 'Content-Type'],
    allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    maxAge: 600,
  });
  await corsHandler(c, next);
});

app.use('/api/*', async (c, next) => {
  const publicMarketRead =
    c.req.method === 'GET' && c.req.path.startsWith('/api/market/');
  const guestAnalysis =
    c.req.method === 'POST' && c.req.path === '/api/analyze-stream';
  if ((publicMarketRead || guestAnalysis) && c.req.header('Authorization')) {
    return requireFirebaseAuth(c, next);
  }
  if (
    PUBLIC_PATHS.has(c.req.path) ||
    c.req.path.startsWith('/api/market-stream/') ||
    publicMarketRead ||
    guestAnalysis
  ) {
    return next();
  }
  return requireFirebaseAuth(c, next);
});

app.get('/api/health', (c) =>
  c.json({ status: 'ok', timestamp: new Date().toISOString() })
);

app.get('/api/config/public', async (c) => {
  const env = c.env;
  const database = await checkNeonConnection(env);
  const payload: PublicRuntimeConfig = {
    defaultProvider: getDefaultLlmProvider(env),
    providers: getLlmProviderStatuses(env),
    database: {
      provider: 'neon',
      neonConfigured: database.configured,
      neonConnected: database.connected,
      envHint: 'NEON_DATABASE_URL',
    },
    mt5Defaults: {
      terminalPath: '',
      bridgeUrl: env.MT5_BRIDGE_URL || '',
      accountServer: env.MT5_ACCOUNT_SERVER || '',
      symbolSuffix: env.MT5_SYMBOL_SUFFIX || '',
    },
    deskDefaults: {
      strictMode: (env.DEFAULT_STRICT_MODE || 'true').toLowerCase() !== 'false',
      accountBalance: Math.max(100, Number(env.DEFAULT_ACCOUNT_BALANCE) || 25_000),
      riskPerTradePct: Math.max(0.1, Number(env.DEFAULT_RISK_PER_TRADE_PCT) || 1),
    },
    telegramConfigured: Boolean(env.TELEGRAM_BOT_TOKEN?.trim() && env.TELEGRAM_CHAT_ID?.trim()),
  };
  return c.json(payload);
});

app.get('/api/config/status', async (c) => {
  const env = c.env;
  const neon = await checkNeonStatus(env);
  const mt5 = await checkMt5Bridge(env);
  const geminiKeySet = geminiKeyIsSet(env.GEMINI_API_KEY);
  const deepseekKeySet = secretIsSet(env.DEEPSEEK_API_KEY);
  const openaiKeySet = secretIsSet(env.OPENAI_API_KEY);
  const selfHostedKeySet = secretIsSet(env.SELF_HOSTED_LLM_API_KEY);
  const selfHostedUrlSet = secretIsSet(env.SELF_HOSTED_LLM_URL);
  const neonUrlSet = secretIsSet(env.NEON_DATABASE_URL);

  const status: ConfigStatus = {
    providers: {
      gemini: {
        keySet: geminiKeySet,
        reason: geminiKeySet ? 'GEMINI_API_KEY is set' : 'missing GEMINI_API_KEY',
      },
      deepseek: {
        keySet: deepseekKeySet,
        reason: deepseekKeySet ? 'DEEPSEEK_API_KEY is set' : 'missing DEEPSEEK_API_KEY',
      },
      openai: {
        keySet: openaiKeySet,
        reason: openaiKeySet ? 'OPENAI_API_KEY is set' : 'missing OPENAI_API_KEY',
      },
      selfhosted: {
        keySet: selfHostedKeySet,
        urlSet: selfHostedUrlSet,
        reason: !selfHostedKeySet
          ? 'missing SELF_HOSTED_LLM_API_KEY'
          : !selfHostedUrlSet
            ? 'missing SELF_HOSTED_LLM_URL'
            : 'self-hosted provider configured',
      },
    },
    neon: {
      urlSet: neonUrlSet,
      querySucceeded: neon.connected,
      reason: !neonUrlSet
        ? 'missing NEON_DATABASE_URL'
        : neon.connected
          ? 'SELECT 1 succeeded'
          : 'NEON_DATABASE_URL query failed',
    },
    mt5,
  };

  return c.json(status);
});

app.get('/api/db/status', async (c) => c.json(await checkNeonConnection(c.env)));

app.get('/api/db/signals', async (c) => {
  try {
    return c.json({ items: await listNeonSignals(c.env, authenticatedUser(c).uid, 15) });
  } catch (error) {
    console.error(JSON.stringify({ event: 'neon.signals.list.failed', message: errorMessage(error, 'unknown') }));
    return c.json({ error: 'Failed to load Neon signals.' }, 500);
  }
});

app.post('/api/db/signals', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Valid JSON signal payload is required.' }, 400);
  }
  if (!isDeepSignal(body)) {
    return c.json({ error: 'Valid signal payload is required.' }, 400);
  }

  try {
    await upsertNeonSignal(c.env, authenticatedUser(c).uid, body);
    return c.json({ saved: true });
  } catch (error) {
    console.error(JSON.stringify({ event: 'neon.signals.save.failed', message: errorMessage(error, 'unknown') }));
    return c.json({ error: 'Failed to save Neon signal.' }, 500);
  }
});

app.get('/api/db/journal', async (c) => {
  try {
    return c.json({ items: await listNeonJournal(c.env, authenticatedUser(c).uid, 50) });
  } catch (error) {
    console.error(JSON.stringify({ event: 'neon.journal.list.failed', message: errorMessage(error, 'unknown') }));
    return c.json({ error: 'Failed to load Neon journal.' }, 500);
  }
});

app.post('/api/db/journal', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Valid JSON journal entry is required.' }, 400);
  }
  if (!isJournalEntry(body)) {
    return c.json({ error: 'Valid journal entry is required.' }, 400);
  }

  try {
    await upsertNeonJournal(c.env, authenticatedUser(c).uid, body);
    return c.json({ saved: true, entry: body });
  } catch (error) {
    console.error(JSON.stringify({ event: 'neon.journal.save.failed', message: errorMessage(error, 'unknown') }));
    return c.json({ error: 'Failed to save Neon journal entry.' }, 500);
  }
});

app.delete('/api/db/journal/:id', async (c) => {
  const id = c.req.param('id');
  if (!isValidId(id)) return c.json({ error: 'Valid journal entry ID is required.' }, 400);
  try {
    await deleteNeonJournal(c.env, authenticatedUser(c).uid, id);
    return c.json({ deleted: true });
  } catch (error) {
    console.error(JSON.stringify({ event: 'neon.journal.delete.failed', message: errorMessage(error, 'unknown') }));
    return c.json({ error: 'Failed to delete Neon journal entry.' }, 500);
  }
});

app.post('/api/db/backtests', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Valid JSON backtest payload is required.' }, 400);
  }
  if (!isBacktestRun(body)) {
    return c.json({ error: 'Valid backtest run is required.' }, 400);
  }
  try {
    await insertNeonBacktest(c.env, authenticatedUser(c).uid, body);
    return c.json({ saved: true });
  } catch (error) {
    console.error(JSON.stringify({ event: 'neon.backtests.save.failed', message: errorMessage(error, 'unknown') }));
    return c.json({ error: 'Failed to save Neon backtest.' }, 500);
  }
});

app.get('/api/watchlist', (c) => {
  const items = Object.keys(SYMBOL_SPECS).map((symbol) => {
    const snapshot = generateMarketSnapshot(symbol, 'Intraday', 'M15');
    const previous = snapshot.candles[Math.max(0, snapshot.candles.length - 12)];
    const changePct = previous ? ((snapshot.bid - previous.close) / previous.close) * 100 : 0;
    return {
      symbol: snapshot.symbol,
      displayName: snapshot.displayName,
      category: snapshot.category,
      bid: snapshot.bid,
      ask: snapshot.ask,
      digits: snapshot.digits,
      spreadPips: snapshot.spreadPips,
      changePct: Math.round(changePct * 100) / 100,
      session: snapshot.session,
    };
  });
  return c.json({ session: getActiveSession(), items });
});

app.post('/api/mt5/connect', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ connected: false, error: 'Invalid MT5 connection request.' }, 400);
  }
  if (!isRecord(body)) {
    return c.json({ connected: false, error: 'Invalid MT5 connection request.' }, 400);
  }
  const allowedBody: JsonRecord = {};
  if (body.terminal_path !== undefined) {
    if (typeof body.terminal_path !== 'string' || body.terminal_path.length > 512) {
      return c.json({ connected: false, error: 'Invalid MT5 terminal path.' }, 400);
    }
    allowedBody.terminal_path = body.terminal_path;
  }
  if (body.login !== undefined) {
    if (typeof body.login !== 'number' || !Number.isInteger(body.login) || body.login <= 0) {
      return c.json({ connected: false, error: 'Invalid MT5 login ID.' }, 400);
    }
    allowedBody.login = body.login;
  }
  if (body.password !== undefined) {
    if (typeof body.password !== 'string' || body.password.length > 256) {
      return c.json({ connected: false, error: 'Invalid MT5 account password.' }, 400);
    }
    allowedBody.password = body.password;
  }
  if (body.server !== undefined) {
    if (typeof body.server !== 'string' || body.server.length > 120) {
      return c.json({ connected: false, error: 'Invalid MT5 broker server.' }, 400);
    }
    allowedBody.server = body.server;
  }

  try {
    const response = await fetchBridge(c.env, '/mt5/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(allowedBody),
    });
    const payload: unknown = await response.json();
    if (!response.ok) {
      const error =
        isRecord(payload) && typeof payload.detail === 'string'
          ? payload.detail
          : 'MT5 terminal refused the connection.';
      return c.json({ connected: false, error }, 503);
    }
    if (!isRecord(payload) || payload.connected !== true) {
      return c.json({ connected: false, error: 'MT5 bridge returned an invalid response.' }, 502);
    }
    return c.json(payload);
  } catch (error) {
    return c.json({
      connected: false,
      mode: 'DEMO',
      error: errorMessage(error, 'MT5 bridge is unavailable.'),
    }, 503);
  }
});

app.get('/api/market/:symbol', async (c) => {
  const limited = c.req.header('Authorization')
    ? await rateLimit(c, 'market', 60)
    : await publicRateLimit(c, 'market', 60);
  if (limited) return limited;

  const symbol = (c.req.param('symbol') || 'XAUUSD').toUpperCase();
  const style = getTradingStyle(c.req.query('style'));
  const timeframe = c.req.query('timeframe') || STYLE_TIMEFRAMES[style]?.[2] || 'M15';
  const fallback = (reason: string) => {
    const snapshot = generateMarketSnapshot(symbol, style, timeframe);
    snapshot.marketStatus = marketStatus('demo', reason);
    return snapshot;
  };

  try {
    const query = new URLSearchParams({
      timeframe,
      bars: '140',
      suffix: c.req.query('suffix') || c.env.MT5_SYMBOL_SUFFIX || '',
    });
    const terminalPath = c.req.header('Authorization')
      ? c.req.query('terminal_path')
      : c.env.MT5_TERMINAL_PATH?.trim();
    if (terminalPath) query.set('terminal_path', terminalPath);

    const response = await fetchBridge(
      c.env,
      `/mt5/market/${encodeURIComponent(symbol)}?${query.toString()}`
    );
    if (!response.ok) throw new Error('MT5 bridge did not return market data.');

    const data: unknown = await response.json();
    if (
      !isRecord(data) ||
      !Array.isArray(data.candles) ||
      data.candles.length < 30 ||
      !data.candles.every(isCandle)
    ) {
      throw new Error('MT5 bridge returned insufficient market data.');
    }
    const candles = data.candles;
    const snapshot = computeSnapshotFromCandles({
      symbol,
      timeframe,
      candles,
      mt5TerminalPath: terminalPath,
      mt5Connected: true,
      mt5Server: c.env.MT5_ACCOUNT_SERVER || 'MT5 Bridge',
      bidOverride: typeof data.bid === 'number' ? data.bid : undefined,
      askOverride: typeof data.ask === 'number' ? data.ask : undefined,
    });
    return c.json(snapshot);
  } catch (error) {
    console.warn(JSON.stringify({
      event: 'mt5.market.fallback',
      message: errorMessage(error, 'MT5 bridge unavailable.'),
    }));
    const reason = errorMessage(error, 'MT5 bridge unavailable.');
    return c.json(fallback(reason));
  }
});

app.post('/api/mt5/enrich', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Valid JSON MT5 payload is required.' }, 400);
  }
  if (
    !isRecord(body) ||
    !Array.isArray(body.candles) ||
    body.candles.length === 0 ||
    !body.candles.every(isCandle)
  ) {
    return c.json({ error: 'MT5 candles array is required.' }, 400);
  }
  try {
    const snapshot = computeSnapshotFromCandles({
      symbol: typeof body.symbol === 'string' ? body.symbol.toUpperCase() : 'XAUUSD',
      timeframe: typeof body.timeframe === 'string' ? body.timeframe : 'M15',
      candles: body.candles,
      mt5TerminalPath: typeof body.mt5TerminalPath === 'string' ? body.mt5TerminalPath : undefined,
      mt5Connected: true,
      mt5Server: typeof body.mt5Server === 'string' ? body.mt5Server : 'MT5 Bridge',
      bidOverride: typeof body.bid === 'number' ? body.bid : undefined,
      askOverride: typeof body.ask === 'number' ? body.ask : undefined,
    });
    return c.json(snapshot);
  } catch (error) {
    return c.json({ error: errorMessage(error, 'Failed to enrich MT5 data.') }, 400);
  }
});

app.get('/api/market-stream/:symbol', async (c) => {
  const limited = await publicRateLimit(c, 'market-stream', 10);
  if (limited) return limited;

  const symbol = (c.req.param('symbol') || 'XAUUSD').toUpperCase();
  const style = getTradingStyle(c.req.query('style'));
  const timeframe = c.req.query('timeframe') || STYLE_TIMEFRAMES[style]?.[2] || 'M15';
  const spec = SYMBOL_SPECS[symbol] || SYMBOL_SPECS.XAUUSD;
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  let tickTimer: ReturnType<typeof setTimeout> | undefined;
  let heartbeatTimer: ReturnType<typeof setTimeout> | undefined;
  let wallTimer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  const close = async () => {
    if (closed) return;
    closed = true;
    if (tickTimer !== undefined) clearTimeout(tickTimer);
    if (heartbeatTimer !== undefined) clearTimeout(heartbeatTimer);
    if (wallTimer !== undefined) clearTimeout(wallTimer);
    try {
      await writer.close();
    } catch {
      // The client may have canceled the stream.
    }
  };

  const write = async (text: string) => {
    if (closed) return;
    try {
      await writer.write(encoder.encode(text));
    } catch {
      await close();
    }
  };

  const demoSnapshot = generateMarketSnapshot(symbol, style, timeframe);
  const demoCandle = { ...demoSnapshot.candles[demoSnapshot.candles.length - 1] };
  const tickStep = spec.volatility * 0.08;
  let demoReason = 'Synthetic demo generator';

  const sendDemoTick = async () => {
    const delta = (Math.random() - 0.49) * tickStep;
    demoCandle.close = roundPrice(demoCandle.close + delta, spec.digits);
    demoCandle.high = roundPrice(Math.max(demoCandle.high, demoCandle.close), spec.digits);
    demoCandle.low = roundPrice(Math.min(demoCandle.low, demoCandle.close), spec.digits);
    demoCandle.volume += Math.floor(Math.random() * 6 + 1);
    const bid = demoCandle.close;
    const ask = roundPrice(bid + spec.spreadPips * spec.pipSize, spec.digits);
    await write(`data: ${JSON.stringify({
      symbol: spec.symbol,
      bid,
      ask,
      candle: demoCandle,
      timestamp: Date.now(),
      source: 'demo',
      marketStatus: marketStatus('demo', demoReason),
    })}\n\n`);
  };

  const sendTick = async () => {
    const bridge = await getMt5StreamTick(c.env, symbol, timeframe);
    if (bridge.tick) {
      await write(`data: ${JSON.stringify(bridge.tick)}\n\n`);
    } else {
      demoReason = bridge.reason || 'Synthetic demo generator';
      await sendDemoTick();
    }
    if (!closed) tickTimer = setTimeout(() => void sendTick(), 1_000);
  };

  const sendHeartbeat = () => {
    if (closed) return;
    void write(': ping\n\n');
    heartbeatTimer = setTimeout(sendHeartbeat, 15_000);
  };

  void sendTick();
  heartbeatTimer = setTimeout(sendHeartbeat, 15_000);
  wallTimer = setTimeout(() => void close(), 55_000);
  c.req.raw.signal.addEventListener('abort', () => void close(), { once: true });

  return new Response(readable, {
    headers: {
      'Cache-Control': 'no-cache, no-transform',
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Connection': 'keep-alive',
      'X-Content-Type-Options': 'nosniff',
      'X-Accel-Buffering': 'no',
    },
  });
});

app.post('/api/analyze', async (c) => {
  const limited = await rateLimit(c, 'analysis', 5);
  if (limited) return limited;
  let input: unknown;
  try {
    input = await c.req.json();
  } catch {
    return c.json({ error: 'Valid JSON analysis request is required.' }, 400);
  }
  if (!isRecord(input)) return c.json({ error: 'Valid analysis request is required.' }, 400);
  try {
    const result = await runIntelligencePipeline(input, undefined, c.env);
    return c.json(result);
  } catch (error) {
    console.error(JSON.stringify({ event: 'analysis.failed', message: errorMessage(error, 'unknown') }));
    return c.json({ error: errorMessage(error, 'Failed to execute AI deep analysis.') }, 500);
  }
});

app.post('/api/analyze-stream', async (c) => {
  const authenticated = Boolean(c.req.header('Authorization'));
  const limited = authenticated
    ? await rateLimit(c, 'analysis', 5)
    : await publicRateLimit(c, 'analysis', 2);
  if (limited) return limited;
  const contentLength = Number(c.req.header('Content-Length') || 0);
  if (contentLength > 1_000_000) {
    return c.json({ error: 'Analysis request is too large.' }, 413);
  }
  let input: unknown;
  try {
    const body = await c.req.text();
    if (encoder.encode(body).byteLength > 1_000_000) {
      return c.json({ error: 'Analysis request is too large.' }, 413);
    }
    input = JSON.parse(body);
  } catch {
    return c.json({ error: 'Valid JSON analysis request is required.' }, 400);
  }
  if (!isRecord(input)) return c.json({ error: 'Valid analysis request is required.' }, 400);
  if (
    !authenticated &&
    (!Array.isArray(input.liveMt5Snapshots) || input.liveMt5Snapshots.length !== 3)
  ) {
    return c.json({ error: 'Live MT5 snapshots are required for guest analysis.' }, 400);
  }
  const analysisInput = authenticated
    ? input
    : {
        ...input,
        llmProvider: getDefaultLlmProvider(c.env),
        journalLessons: [],
      };

  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, payload: unknown) => {
        if (!cancelled) controller.enqueue(sseEvent(event, payload));
      };
      void runIntelligencePipeline(
        analysisInput,
        (stageUpdate) => send('stage', stageUpdate),
        c.env
      ).then((result) => {
        send('result', result);
        if (!cancelled) controller.close();
      }).catch((error: unknown) => {
        console.error(JSON.stringify({ event: 'analysis.stream.failed', message: errorMessage(error, 'unknown') }));
        send('error', { error: errorMessage(error, 'Failed to execute AI deep analysis.') });
        if (!cancelled) controller.close();
      });
    },
    cancel() {
      cancelled = true;
    },
  });
  return new Response(stream, {
    headers: {
      'Cache-Control': 'no-cache, no-transform',
      'Content-Type': 'text/event-stream; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});

app.post('/api/backtest', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Valid JSON backtest request is required.' }, 400);
  }
  if (!isRecord(body)) return c.json({ error: 'Valid backtest request is required.' }, 400);
  try {
    const symbol = typeof body.symbol === 'string' ? body.symbol.toUpperCase() : 'XAUUSD';
    const style = ['Scalping', 'Intraday', 'Swing'].includes(String(body.style))
      ? body.style as TradingStyle
      : 'Intraday';
    const timeframe = typeof body.timeframe === 'string' ? body.timeframe : 'M15';
    const lookbackDays = Math.min(365, Math.max(14, Number(body.lookbackDays) || 60));
    const result = runBacktestSimulation({
      symbol,
      style,
      timeframe,
      lookbackDays,
      strictMode: body.strictMode === undefined ? true : Boolean(body.strictMode),
    });
    return c.json(result);
  } catch (error) {
    return c.json({ error: errorMessage(error, 'Backtest simulation failed.') }, 500);
  }
});

app.post('/api/alerts/telegram', async (c) => {
  const limited = await rateLimit(c, 'telegram', 10);
  if (limited) return limited;
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Valid JSON signal payload is required.' }, 400);
  }
  const signal = isRecord(body) && isDeepSignal(body.signal)
    ? body.signal
    : undefined;
  if (!signal) return c.json({ error: 'Signal payload is required.' }, 400);
  if (signal.direction === 'NO_TRADE') {
    return c.json({ error: 'Cannot send an alert: the latest analysis has no actionable trade.' }, 400);
  }

  const requiredValues = [
    signal.entry,
    signal.stopLoss,
    signal.takeProfit1,
    signal.takeProfit2,
    signal.confidence,
    signal.riskReward,
  ];
  if (!requiredValues.every(Number.isFinite)) {
    return c.json({ error: 'Cannot send an alert: the analysis is missing valid trade levels.' }, 400);
  }

  const text = [
    `${signal.direction === 'BUY' ? '🟢' : '🔴'} KESTREL DESK · ${signal.direction} DESK`,
    `${signal.symbol} · ${signal.primaryTimeframe} · ${signal.style} · ${signal.session}`,
    `Engine: ${signal.llmModel || signal.llmProvider || 'Gemini 4'} · Conviction: ${signal.confidence}% (${signal.convictionLabel})`,
    `✅ Entry: ${signal.entry} | ❌ SL: ${signal.stopLoss} | ✅ TP1: ${signal.takeProfit1} | ✅ TP2: ${signal.takeProfit2}`,
    `❌ Invalidation: ${signal.invalidation} | R:R 1:${signal.riskReward}`,
  ].join('\n');

  const token = c.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = c.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) {
    return c.json({
      delivered: false,
      reason: 'Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID as Cloudflare Worker secrets.',
      preview: text,
    });
  }

  try {
    const telegramResponse = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
    const payload: unknown = await telegramResponse.json();
    if (!telegramResponse.ok) {
      const description =
        isRecord(payload) && typeof payload.description === 'string'
          ? payload.description
          : 'Telegram API rejected the request.';
      return c.json({ error: description }, 400);
    }
    return c.json({ delivered: true, preview: text });
  } catch (error) {
    return c.json({ error: errorMessage(error, 'Failed to dispatch Telegram alert.') }, 502);
  }
});

app.notFound((c) => {
  if (c.req.path.startsWith('/api/')) return c.json({ error: 'API route not found.' }, 404);
  return c.env.ASSETS.fetch(c.req.raw);
});

app.onError((error, c) => {
  console.error(JSON.stringify({ event: 'worker.request.failed', path: c.req.path, message: error.message }));
  return c.json({ error: 'Request failed.' }, 500);
});

function envOrigin(value: string): string {
  try {
    return new URL(value).origin;
  } catch {
    return '';
  }
}

export { RateLimitDurableObject };
export default app;

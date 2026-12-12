import type { RateLimitDurableObject } from './rateLimit';

export interface Env {
  ASSETS: Fetcher;
  RATE_LIMITER: DurableObjectNamespace<RateLimitDurableObject>;
  HYPERDRIVE?: Hyperdrive;
  APP_URL: string;
  FIREBASE_PROJECT_ID: string;
  DEFAULT_LLM_PROVIDER: string;
  GEMINI_MODEL: string;
  DEEPSEEK_BASE_URL: string;
  DEEPSEEK_MODEL: string;
  OPENAI_BASE_URL: string;
  OPENAI_MODEL: string;
  SELF_HOSTED_LLM_URL: string;
  SELF_HOSTED_LLM_MODEL: string;
  MT5_BRIDGE_URL: string;
  MT5_TERMINAL_PATH: string;
  MT5_SYMBOL_SUFFIX: string;
  MT5_ACCOUNT_SERVER: string;
  DEFAULT_STRICT_MODE: string;
  DEFAULT_ACCOUNT_BALANCE: string;
  DEFAULT_RISK_PER_TRADE_PCT: string;
  GEMINI_API_KEY: string;
  DEEPSEEK_API_KEY: string;
  OPENAI_API_KEY: string;
  SELF_HOSTED_LLM_API_KEY: string;
  NEON_DATABASE_URL: string;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_CHAT_ID: string;
  MT5_BRIDGE_TOKEN: string;
}

export interface FirebaseUser {
  uid: string;
  email?: string;
}

export interface AppEnv {
  Bindings: Env;
  Variables: {
    user: FirebaseUser;
  };
}

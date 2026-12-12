CREATE TABLE IF NOT EXISTS kestrel_signals (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  symbol TEXT NOT NULL,
  style TEXT NOT NULL,
  primary_timeframe TEXT NOT NULL,
  direction TEXT NOT NULL,
  confidence INTEGER NOT NULL,
  high_conviction BOOLEAN NOT NULL DEFAULT FALSE,
  conviction_label TEXT NOT NULL DEFAULT '',
  session TEXT NOT NULL,
  entry_price DOUBLE PRECISION NOT NULL,
  stop_loss DOUBLE PRECISION NOT NULL,
  take_profit_1 DOUBLE PRECISION NOT NULL,
  take_profit_2 DOUBLE PRECISION NOT NULL,
  invalidation DOUBLE PRECISION NOT NULL,
  risk_reward DOUBLE PRECISION NOT NULL,
  pip_stop DOUBLE PRECISION NOT NULL,
  llm_provider TEXT NOT NULL DEFAULT 'gemini',
  llm_model TEXT NOT NULL DEFAULT '',
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE kestrel_signals ADD COLUMN IF NOT EXISTS user_id TEXT;
CREATE INDEX IF NOT EXISTS kestrel_signals_user_created_idx
  ON kestrel_signals (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS kestrel_journal_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  signal_id TEXT,
  symbol TEXT NOT NULL,
  direction TEXT NOT NULL,
  style TEXT NOT NULL,
  entry_price DOUBLE PRECISION NOT NULL,
  exit_price DOUBLE PRECISION,
  stop_loss DOUBLE PRECISION NOT NULL,
  take_profit DOUBLE PRECISION NOT NULL,
  lot_size DOUBLE PRECISION NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'OPEN',
  pnl_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  r_multiple DOUBLE PRECISION NOT NULL DEFAULT 0,
  bbma_sequence TEXT,
  ict_confluence TEXT,
  notes TEXT,
  lessons_learned TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE kestrel_journal_entries ADD COLUMN IF NOT EXISTS user_id TEXT;
CREATE INDEX IF NOT EXISTS kestrel_journal_user_created_idx
  ON kestrel_journal_entries (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS kestrel_backtest_runs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  symbol TEXT NOT NULL,
  style TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  lookback_days INTEGER NOT NULL,
  strict_mode BOOLEAN NOT NULL,
  total_trades INTEGER NOT NULL,
  win_rate DOUBLE PRECISION NOT NULL,
  profit_factor DOUBLE PRECISION NOT NULL,
  net_r DOUBLE PRECISION NOT NULL,
  max_drawdown_r DOUBLE PRECISION NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE kestrel_backtest_runs ADD COLUMN IF NOT EXISTS user_id TEXT;
CREATE INDEX IF NOT EXISTS kestrel_backtests_user_created_idx
  ON kestrel_backtest_runs (user_id, created_at DESC);

import { neon } from '@neondatabase/serverless';
import { Client } from 'pg';
import type {
  BacktestSimulationResult,
  DeepSignalResult,
  JournalEntryRecord,
} from '../types/trading';
import type { Env } from './env';

type SqlValue = string | number | boolean | null;
type QueryRow = Record<string, unknown>;

interface QueryResult<Row extends QueryRow> {
  rows: Row[];
  rowCount: number;
}

async function query<Row extends QueryRow>(
  env: Env,
  statement: string,
  values: SqlValue[] = []
): Promise<QueryResult<Row>> {
  if (env.HYPERDRIVE) {
    const client = new Client({ connectionString: env.HYPERDRIVE.connectionString });
    await client.connect();
    try {
      const result = await client.query<Row>(statement, values);
      return { rows: result.rows, rowCount: result.rowCount ?? result.rows.length };
    } finally {
      await client.end();
    }
  }

  const connectionString = env.NEON_DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('NEON_DATABASE_URL is not configured.');
  }

  const sql = neon(connectionString);
  const rows = await sql.query(statement, values);
  return { rows: rows as Row[], rowCount: rows.length };
}

export async function checkNeonConnection(
  env: Env
): Promise<{ configured: boolean; connected: boolean; error?: string }> {
  if (!env.HYPERDRIVE && !env.NEON_DATABASE_URL?.trim()) {
    return { configured: false, connected: false };
  }
  try {
    await query(env, 'SELECT 1');
    return { configured: true, connected: true };
  } catch (error) {
    return {
      configured: true,
      connected: false,
      error: error instanceof Error ? error.message : 'Neon connection failed.',
    };
  }
}

export async function upsertNeonSignal(
  env: Env,
  userId: string,
  signal: DeepSignalResult
): Promise<void> {
  const result = await query<{ id: string }>(
    env,
    `INSERT INTO kestrel_signals (
      id, user_id, symbol, style, primary_timeframe, direction, confidence, high_conviction,
      conviction_label, session, entry_price, stop_loss, take_profit_1, take_profit_2,
      invalidation, risk_reward, pip_stop, llm_provider, llm_model, payload, status, created_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
      $18, $19, $20::jsonb, $21, $22::timestamptz
    )
    ON CONFLICT (id) DO UPDATE SET
      status = EXCLUDED.status,
      payload = EXCLUDED.payload
    WHERE kestrel_signals.user_id = EXCLUDED.user_id
    RETURNING id`,
    [
      signal.id,
      userId,
      signal.symbol,
      signal.style,
      signal.primaryTimeframe,
      signal.direction,
      signal.confidence,
      signal.highConviction,
      signal.convictionLabel,
      signal.session,
      signal.entry,
      signal.stopLoss,
      signal.takeProfit1,
      signal.takeProfit2,
      signal.invalidation,
      signal.riskReward,
      signal.pipStop,
      signal.llmProvider || 'gemini',
      signal.llmModel || '',
      JSON.stringify(signal),
      signal.status,
      signal.createdAt || new Date().toISOString(),
    ]
  );
  if (result.rowCount !== 1) {
    throw new Error('Signal ID is already assigned to another account.');
  }
}

export async function listNeonSignals(
  env: Env,
  userId: string,
  limitCount = 15
): Promise<DeepSignalResult[]> {
  const result = await query<{ payload: DeepSignalResult }>(
    env,
    `SELECT payload
       FROM kestrel_signals
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT $2`,
    [userId, Math.max(1, Math.min(50, limitCount))]
  );
  return result.rows.map((row) => row.payload);
}

export async function listNeonJournal(
  env: Env,
  userId: string,
  limitCount = 50
): Promise<JournalEntryRecord[]> {
  const result = await query<Record<string, unknown> & { createdAt: string; updatedAt: string }>(
    env,
    `SELECT
       id,
       signal_id AS "signalId",
       symbol,
       direction,
       style,
       entry_price AS "entryPrice",
       exit_price AS "exitPrice",
       stop_loss AS "stopLoss",
       take_profit AS "takeProfit",
       lot_size AS "lotSize",
       outcome,
       pnl_usd AS "pnlUsd",
       r_multiple AS "rMultiple",
       bbma_sequence AS "bbmaSequence",
       ict_confluence AS "ictConfluence",
       notes,
       lessons_learned AS "lessonsLearned",
       created_at AS "createdAt",
       updated_at AS "updatedAt"
     FROM kestrel_journal_entries
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [userId, Math.max(1, Math.min(100, limitCount))]
  );
  return result.rows.map((row) => ({
    ...row,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  })) as JournalEntryRecord[];
}

export async function upsertNeonJournal(
  env: Env,
  userId: string,
  entry: JournalEntryRecord
): Promise<void> {
  const result = await query<{ id: string }>(
    env,
    `INSERT INTO kestrel_journal_entries (
      id, user_id, signal_id, symbol, direction, style, entry_price, exit_price,
      stop_loss, take_profit, lot_size, outcome, pnl_usd, r_multiple,
      bbma_sequence, ict_confluence, notes, lessons_learned, created_at, updated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
      $18, $19::timestamptz, $20::timestamptz
    )
    ON CONFLICT (id) DO UPDATE SET
      exit_price = EXCLUDED.exit_price,
      outcome = EXCLUDED.outcome,
      pnl_usd = EXCLUDED.pnl_usd,
      r_multiple = EXCLUDED.r_multiple,
      notes = EXCLUDED.notes,
      lessons_learned = EXCLUDED.lessons_learned,
      updated_at = NOW()
    WHERE kestrel_journal_entries.user_id = EXCLUDED.user_id
    RETURNING id`,
    [
      entry.id,
      userId,
      entry.signalId || null,
      entry.symbol,
      entry.direction,
      entry.style,
      entry.entryPrice,
      entry.exitPrice ?? null,
      entry.stopLoss,
      entry.takeProfit,
      entry.lotSize,
      entry.outcome,
      entry.pnlUsd,
      entry.rMultiple,
      entry.bbmaSequence || null,
      entry.ictConfluence || null,
      entry.notes || null,
      entry.lessonsLearned || null,
      entry.createdAt || new Date().toISOString(),
      entry.updatedAt || new Date().toISOString(),
    ]
  );
  if (result.rowCount !== 1) {
    throw new Error('Journal entry ID is already assigned to another account.');
  }
}

export async function deleteNeonJournal(
  env: Env,
  userId: string,
  id: string
): Promise<void> {
  await query(env, 'DELETE FROM kestrel_journal_entries WHERE id = $1 AND user_id = $2', [
    id,
    userId,
  ]);
}

export async function insertNeonBacktest(
  env: Env,
  userId: string,
  run: BacktestSimulationResult
): Promise<void> {
  const result = await query<{ id: string }>(
    env,
    `INSERT INTO kestrel_backtest_runs (
      id, user_id, symbol, style, timeframe, lookback_days, strict_mode,
      total_trades, win_rate, profit_factor, net_r, max_drawdown_r, payload
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
    ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload
    WHERE kestrel_backtest_runs.user_id = EXCLUDED.user_id
    RETURNING id`,
    [
      run.id,
      userId,
      run.symbol,
      run.style,
      run.timeframe,
      run.lookbackDays,
      run.strictMode,
      run.totalTrades,
      run.winRate,
      run.profitFactor,
      run.netR,
      run.maxDrawdownR,
      JSON.stringify(run),
    ]
  );
  if (result.rowCount !== 1) {
    throw new Error('Backtest ID is already assigned to another account.');
  }
}

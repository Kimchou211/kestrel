import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';

interface RateLimitResult {
  [key: string]: number;
  count: number;
}

export class RateLimitDurableObject extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS rate_limits (
        id TEXT PRIMARY KEY,
        window_start INTEGER NOT NULL,
        count INTEGER NOT NULL
      )
    `);
  }

  consume(limit: number, periodSeconds: number): boolean {
    const now = Date.now();
    const windowStart = Math.floor(now / (periodSeconds * 1000)) * periodSeconds * 1000;
    const rows = this.ctx.storage.sql
      .exec<RateLimitResult>(
        `INSERT INTO rate_limits (id, window_start, count)
         VALUES ('requests', ?, 1)
         ON CONFLICT (id) DO UPDATE SET
           count = CASE
             WHEN rate_limits.window_start <> excluded.window_start THEN 1
             WHEN rate_limits.count < ? THEN rate_limits.count + 1
             ELSE rate_limits.count
           END,
           window_start = excluded.window_start
         RETURNING count`,
        windowStart,
        limit
      )
      .one();

    return rows.count <= limit;
  }
}

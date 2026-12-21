/**
 * Daily scan counters, stored in one Cloudflare Durable Object (a tiny database that
 * handles one request at a time, so counts are exact). Rows hold only hashed ids and
 * a number, and anything older than today is deleted.
 */
import { DurableObject } from 'cloudflare:workers';

import type { TakeResult } from './handler';

const TOTAL = '*';

export class Quota extends DurableObject {
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as any);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, who))');
  }

  private count(day: string, who: string): number {
    const row = this.ctx.storage.sql.exec<{ n: number }>('SELECT n FROM usage WHERE day = ? AND who = ?', day, who).toArray()[0];
    return row?.n ?? 0;
  }

  private add(day: string, who: string, delta: number) {
    this.ctx.storage.sql.exec(
      'INSERT INTO usage (day, who, n) VALUES (?, ?, ?) ON CONFLICT (day, who) DO UPDATE SET n = MAX(0, n + excluded.n)',
      day,
      who,
      delta
    );
  }

  async take(day: string, keys: { device: string; network: string }, limits: { device: number; network: number; total: number }): Promise<TakeResult> {
    this.ctx.storage.sql.exec('DELETE FROM usage WHERE day < ?', day);
    const device = this.count(day, `d:${keys.device}`);
    if (device >= limits.device) return { ok: false, reason: 'device' };
    if (this.count(day, `n:${keys.network}`) >= limits.network) return { ok: false, reason: 'network' };
    if (this.count(day, TOTAL) >= limits.total) return { ok: false, reason: 'total' };
    this.add(day, `d:${keys.device}`, 1);
    this.add(day, `n:${keys.network}`, 1);
    this.add(day, TOTAL, 1);
    return { ok: true, remaining: limits.device - device - 1 };
  }

  async refund(day: string, keys: { device: string; network: string }) {
    this.add(day, `d:${keys.device}`, -1);
    this.add(day, `n:${keys.network}`, -1);
    this.add(day, TOTAL, -1);
  }
}

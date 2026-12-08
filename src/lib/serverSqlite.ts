import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const ALLOWED_WORKSPACE_KEYS = new Set([
  'plans',
  'skills',
  'connectors',
  'projects',
  'chats',
  'runs',
  'preferredChannel',
]);

export class WorkspaceSqliteStore {
  private db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS workspace_kv (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  }

  getAll(): Record<string, unknown> {
    const stmt = this.db.prepare(
      'SELECT key, value_json FROM workspace_kv'
    );
    const rows = stmt.all() as Array<{ key: string; value_json: string }>;
    const out: Record<string, unknown> = {};
    for (const row of rows) {
      if (!ALLOWED_WORKSPACE_KEYS.has(row.key)) continue;
      try {
        out[row.key] = JSON.parse(row.value_json);
      } catch {
        // Ignore corrupted row
      }
    }
    return out;
  }

  putMany(entries: Record<string, unknown>): string[] {
    const now = new Date().toISOString();
    const upsert = this.db.prepare(`
      INSERT INTO workspace_kv (key, value_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value_json = excluded.value_json,
        updated_at = excluded.updated_at
    `);
    const savedKeys: string[] = [];

    this.db.exec('BEGIN');
    try {
      for (const [key, val] of Object.entries(entries)) {
        if (!ALLOWED_WORKSPACE_KEYS.has(key) || val === undefined) continue;
        upsert.run(key, JSON.stringify(val), now);
        savedKeys.push(key);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return savedKeys;
  }

  close(): void {
    this.db.close();
  }
}

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { config } from '../config.js';
import { applySchema } from './schema.js';
import { seedDatabase } from './seed.js';

export interface StudioStatement {
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
}

export interface StudioDatabase {
  exec(sql: string): void;
  prepare(sql: string): StudioStatement;
  transaction<T extends (...args: never[]) => unknown>(fn: T): T;
  close(): void;
}

type SqliteParam = string | number | bigint | Uint8Array | null;

type RawDatabaseSync = {
  exec(sql: string): void;
  prepare(sql: string): {
    get(...params: SqliteParam[]): Record<string, unknown> | undefined;
    all(...params: SqliteParam[]): Array<Record<string, unknown>>;
    run(...params: SqliteParam[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  };
  close(): void;
};

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (location: string) => RawDatabaseSync;
};

function normalizeParams(params: unknown[]): SqliteParam[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p as SqliteParam;
  });
}

function createStudioDatabase(dbPath: string): StudioDatabase {
  let raw: RawDatabaseSync;
  try {
    raw = new DatabaseSync(dbPath);
  } catch {
    console.warn('[AI Studio] SQLite file unavailable — falling back to in-memory node:sqlite');
    raw = new DatabaseSync(':memory:');
  }

  let txDepth = 0;

  return {
    exec(sql: string) {
      raw.exec(sql);
    },
    prepare(sql: string): StudioStatement {
      const stmt = raw.prepare(sql);
      return {
        get(...params: unknown[]) {
          const row = stmt.get(...normalizeParams(params));
          return row ? { ...row } : undefined;
        },
        all(...params: unknown[]) {
          return stmt.all(...normalizeParams(params)).map((row) => ({ ...row }));
        },
        run(...params: unknown[]) {
          return stmt.run(...normalizeParams(params));
        },
      };
    },
    transaction<T extends (...args: never[]) => unknown>(fn: T): T {
      return ((...args: Parameters<T>): ReturnType<T> => {
        const isRoot = txDepth === 0;
        const spName = `sp_${txDepth}`;
        txDepth += 1;
        raw.exec(isRoot ? 'BEGIN' : `SAVEPOINT ${spName}`);
        try {
          const result = fn(...args);
          raw.exec(isRoot ? 'COMMIT' : `RELEASE SAVEPOINT ${spName}`);
          return result as ReturnType<T>;
        } catch (err) {
          try {
            raw.exec(isRoot ? 'ROLLBACK' : `ROLLBACK TO SAVEPOINT ${spName}`);
          } catch {
            // ignore rollback errors
          }
          throw err;
        } finally {
          txDepth -= 1;
        }
      }) as T;
    },
    close() {
      raw.close();
    },
  };
}

let dbInstance: StudioDatabase | null = null;

export function getDb(): StudioDatabase {
  if (dbInstance) {
    return dbInstance;
  }

  const dbDir = path.dirname(config.sqlitePath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  if (!fs.existsSync(config.dataDir)) {
    fs.mkdirSync(config.dataDir, { recursive: true });
  }

  const db = createStudioDatabase(config.sqlitePath);
  applySchema(db);
  seedDatabase(db);
  dbInstance = db;
  return db;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

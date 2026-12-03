import type { Response } from 'express';
import type { LogEntry } from '@stickman/shared';
import { getDb } from '../db/index.js';

type LogLevel = LogEntry['level'];

class StudioLogger {
  private sseClients = new Set<Response>();

  addClient(res: Response): void {
    this.sseClients.add(res);
  }

  removeClient(res: Response): void {
    this.sseClients.delete(res);
  }

  log(
    nodeId: string,
    message: string,
    level: LogLevel = 'info',
    episodeId: string | null = null,
    jobId: string | null = null,
    meta: Record<string, unknown> | null = null
  ): LogEntry {
    const db = getDb();
    const metaJson = meta ? JSON.stringify(meta) : null;
    const info = db
      .prepare(`
        INSERT INTO logs (episode_id, job_id, level, node_id, message, meta_json)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(episodeId, jobId, level, nodeId, message, metaJson);

    const row = db
      .prepare(`SELECT * FROM logs WHERE id = ?`)
      .get(info.lastInsertRowid) as {
      id: number;
      episode_id: string | null;
      job_id: string | null;
      level: LogLevel;
      node_id: string;
      message: string;
      meta_json: string | null;
      created_at: string;
    };

    const entry: LogEntry = {
      id: row.id,
      episode_id: row.episode_id,
      job_id: row.job_id,
      level: row.level,
      node_id: row.node_id,
      message: row.message,
      meta_json: row.meta_json ? (JSON.parse(row.meta_json) as Record<string, unknown>) : null,
      created_at: row.created_at,
    };

    const payload = `event: log\ndata: ${JSON.stringify(entry)}\n\n`;
    for (const client of this.sseClients) {
      client.write(payload);
    }

    return entry;
  }

  recent(limit = 120, episodeId?: string): LogEntry[] {
    const db = getDb();
    const rows = episodeId
      ? (db
          .prepare(
            `SELECT * FROM logs WHERE episode_id = ? OR episode_id IS NULL ORDER BY id DESC LIMIT ?`
          )
          .all(episodeId, limit) as Array<{
          id: number;
          episode_id: string | null;
          job_id: string | null;
          level: LogLevel;
          node_id: string;
          message: string;
          meta_json: string | null;
          created_at: string;
        }>)
      : (db.prepare(`SELECT * FROM logs ORDER BY id DESC LIMIT ?`).all(limit) as Array<{
          id: number;
          episode_id: string | null;
          job_id: string | null;
          level: LogLevel;
          node_id: string;
          message: string;
          meta_json: string | null;
          created_at: string;
        }>);

    return rows.reverse().map((row) => ({
      id: row.id,
      episode_id: row.episode_id,
      job_id: row.job_id,
      level: row.level,
      node_id: row.node_id,
      message: row.message,
      meta_json: row.meta_json ? (JSON.parse(row.meta_json) as Record<string, unknown>) : null,
      created_at: row.created_at,
    }));
  }
}

export const logger = new StudioLogger();

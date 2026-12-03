import type { StudioDatabase } from './index.js';

export function applySchema(db: StudioDatabase): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS series (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      premise TEXT NOT NULL,
      genre TEXT NOT NULL DEFAULT 'US Relatable Drama',
      target_audience TEXT NOT NULL DEFAULT 'USA 18-44 Shorts',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS episodes (
      id TEXT PRIMARY KEY,
      series_id TEXT NOT NULL REFERENCES series(id) ON DELETE CASCADE,
      part_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      hook TEXT NOT NULL DEFAULT '',
      pov_header TEXT NOT NULL DEFAULT '',
      cliffhanger TEXT NOT NULL DEFAULT '',
      prior_summary TEXT NOT NULL DEFAULT '',
      is_final_part INTEGER NOT NULL DEFAULT 0,
      script_json TEXT,
      metadata_json TEXT,
      audio_manifest_path TEXT,
      video_path TEXT,
      contact_sheet_path TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      approval_status TEXT NOT NULL DEFAULT 'pending',
      revision_count INTEGER NOT NULL DEFAULT 0,
      youtube_video_id TEXT,
      youtube_url TEXT,
      analytics_json TEXT,
      scheduled_at TEXT,
      published_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(series_id, part_number)
    );

    CREATE TABLE IF NOT EXISTS characters (
      id TEXT PRIMARY KEY,
      series_id TEXT REFERENCES series(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      voice_id TEXT NOT NULL,
      hair_style TEXT NOT NULL,
      hair_color TEXT NOT NULL,
      skin_tone TEXT NOT NULL DEFAULT '#F5D0B5',
      shirt_color TEXT NOT NULL,
      pants_color TEXT NOT NULL DEFAULT '#1E293B',
      glasses INTEGER NOT NULL DEFAULT 0,
      accessory TEXT NOT NULL DEFAULT 'none',
      personality TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS lessons (
      id TEXT PRIMARY KEY,
      series_id TEXT REFERENCES series(id) ON DELETE SET NULL,
      episode_id TEXT REFERENCES episodes(id) ON DELETE SET NULL,
      source TEXT NOT NULL CHECK (source IN ('human_denial', 'youtube_analytics', 'vision_qa')),
      category TEXT NOT NULL DEFAULT 'general',
      pattern_type TEXT NOT NULL CHECK (pattern_type IN ('hit', 'flop', 'improvement')),
      feedback_note TEXT NOT NULL,
      rule_summary TEXT NOT NULL,
      metrics_json TEXT,
      applied_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      episode_id TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
      stage INTEGER NOT NULL CHECK (stage IN (1, 2, 3)),
      node_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idle',
      attempt INTEGER NOT NULL DEFAULT 1,
      payload_json TEXT,
      result_json TEXT,
      error_message TEXT,
      started_at TEXT,
      finished_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      episode_id TEXT REFERENCES episodes(id) ON DELETE SET NULL,
      job_id TEXT REFERENCES jobs(id) ON DELETE SET NULL,
      level TEXT NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'warn', 'error', 'success')),
      node_id TEXT NOT NULL DEFAULT 'system',
      message TEXT NOT NULL,
      meta_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS oauth_tokens (
      provider TEXT PRIMARY KEY,
      access_token TEXT,
      refresh_token TEXT,
      expiry_date INTEGER,
      scope TEXT,
      account_email TEXT,
      channel_title TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS youtube_channel_videos (
      video_id TEXT PRIMARY KEY,
      channel_id TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      published_at TEXT,
      privacy_status TEXT,
      synced_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL CHECK (provider IN ('gemini', 'groq', 'cerebras', 'mistral', 'openrouter')),
      label TEXT NOT NULL,
      api_key TEXT NOT NULL,
      key_masked TEXT NOT NULL,
      model_override TEXT,
      daily_limit_est INTEGER NOT NULL DEFAULT 250,
      requests_today INTEGER NOT NULL DEFAULT 0,
      tokens_today INTEGER NOT NULL DEFAULT 0,
      requests_total INTEGER NOT NULL DEFAULT 0,
      tokens_total INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'warning', 'rate_limited', 'quota_exhausted', 'invalid')),
      cooldown_until TEXT,
      last_error TEXT,
      last_used_at TEXT,
      usage_date TEXT NOT NULL DEFAULT (date('now')),
      priority INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'pool',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_episodes_series_part ON episodes(series_id, part_number);
    CREATE INDEX IF NOT EXISTS idx_jobs_episode_node ON jobs(episode_id, node_id);
    CREATE INDEX IF NOT EXISTS idx_logs_created_at ON logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_lessons_series ON lessons(series_id, pattern_type);
    CREATE INDEX IF NOT EXISTS idx_yt_videos_published ON youtube_channel_videos(published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_api_keys_provider ON api_keys(provider, priority ASC);
  `);

  // Safe idempotent column migrations for existing SQLite databases
  const epCols = db.prepare(`PRAGMA table_info(episodes)`).all() as Array<{ name: string }>;
  const colNames = new Set(epCols.map((c) => c.name));
  if (!colNames.has('youtube_url')) {
    db.exec(`ALTER TABLE episodes ADD COLUMN youtube_url TEXT`);
  }
  if (!colNames.has('analytics_json')) {
    db.exec(`ALTER TABLE episodes ADD COLUMN analytics_json TEXT`);
  }

  const seriesCols = db.prepare(`PRAGMA table_info(series)`).all() as Array<{ name: string }>;
  const seriesColNames = new Set(seriesCols.map((c) => c.name));
  if (!seriesColNames.has('story_scope')) {
    db.exec(`ALTER TABLE series ADD COLUMN story_scope TEXT`);
  }
  if (!seriesColNames.has('estimated_parts')) {
    db.exec(`ALTER TABLE series ADD COLUMN estimated_parts INTEGER`);
  }

  const charCols = db.prepare(`PRAGMA table_info(characters)`).all() as Array<{ name: string }>;
  const charColNames = new Set(charCols.map((c) => c.name));
  if (!charColNames.has('shirt_style')) {
    db.exec(`ALTER TABLE characters ADD COLUMN shirt_style TEXT`);
  }
}

import crypto from 'node:crypto';
import type { AiQuotaOverview, ApiKeyStatus, ApiKeySummary, LlmProvider } from '@stickman/shared';
import { config } from '../config.js';
import { getDb } from '../db/index.js';

export interface InternalApiKeyRow {
  id: string;
  provider: LlmProvider;
  label: string;
  api_key: string;
  key_masked: string;
  model_override: string | null;
  daily_limit_est: number;
  requests_today: number;
  tokens_today: number;
  requests_total: number;
  tokens_total: number;
  status: ApiKeyStatus;
  cooldown_until: string | null;
  last_error: string | null;
  last_used_at: string | null;
  usage_date: string;
  priority: number;
  source: 'pool' | 'env_or_legacy';
}

export const ALL_LLM_PROVIDERS: LlmProvider[] = [
  'gemini',
  'groq',
  'openrouter',
  'mistral',
];

export const DEFAULT_DAILY_LIMITS: Record<LlmProvider, number> = {
  gemini: 250,
  groq: 1000,
  openrouter: 50,
  mistral: 500,
};

export function maskApiKey(raw: string): string {
  const clean = raw.trim();
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

function getTodayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getSettingRaw(key: string): string | undefined {
  const db = getDb();
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row?.value;
}

export function getDefaultLimitForProvider(provider: LlmProvider, model?: string | null): number {
  const m = (model || '').toLowerCase();
  if (provider === 'gemini' && m.includes('lite')) return 1000;
  if (provider === 'groq' && m.includes('8b')) return 14400;
  return DEFAULT_DAILY_LIMITS[provider];
}

export function rolloverDailyUsageIfNeeded(): void {
  const db = getDb();
  const today = getTodayUtcDate();
  db.prepare(`
    UPDATE api_keys
    SET requests_today = 0,
        tokens_today = 0,
        usage_date = ?,
        cooldown_until = NULL,
        last_error = CASE WHEN status = 'invalid' THEN last_error ELSE NULL END,
        status = CASE WHEN status = 'invalid' THEN 'invalid' ELSE 'active' END,
        updated_at = datetime('now')
    WHERE usage_date < ?
  `).run(today, today);

  // Release temporary rate-limit cooldowns whose retry window expired
  db.prepare(`
    UPDATE api_keys
    SET status = CASE
          WHEN daily_limit_est > 0 AND (CAST(requests_today AS REAL) / daily_limit_est) >= 0.8 THEN 'warning'
          ELSE 'active'
        END,
        cooldown_until = NULL,
        last_error = NULL,
        updated_at = datetime('now')
    WHERE status = 'rate_limited'
      AND cooldown_until IS NOT NULL
      AND cooldown_until <= datetime('now')
  `).run();
}

export function syncLegacyKeysIntoPool(): void {
  const db = getDb();
  const today = getTodayUtcDate();

  const legacySources: Array<{
    provider: LlmProvider;
    settingKey: string;
    envValue: string;
    label: string;
    model: string;
  }> = [
    {
      provider: 'gemini',
      settingKey: 'gemini_api_key',
      envValue: config.geminiApiKey,
      label: 'Gemini Key #1',
      model: getSettingRaw('gemini_model') || config.geminiModel,
    },
    {
      provider: 'groq',
      settingKey: 'groq_api_key',
      envValue: config.groqApiKey,
      label: 'Groq Key #1',
      model: getSettingRaw('groq_model') || config.groqModel,
    },
    {
      provider: 'openrouter',
      settingKey: 'openrouter_api_key',
      envValue: config.openrouterApiKey,
      label: 'OpenRouter Key #1',
      model: getSettingRaw('openrouter_model') || config.openrouterModel,
    },
    {
      provider: 'mistral',
      settingKey: 'mistral_api_key',
      envValue: config.mistralApiKey,
      label: 'Mistral Key #1',
      model: getSettingRaw('mistral_model') || config.mistralModel,
    },
  ];

  for (const src of legacySources) {
    const raw = (getSettingRaw(src.settingKey) || src.envValue || '').trim();
    if (!raw) continue;

    // Support newline/comma separated keys if pasted into settings input
    const parts = raw
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 10);

    for (let idx = 0; idx < parts.length; idx++) {
      const token = parts[idx];
      const existing = db
        .prepare('SELECT id FROM api_keys WHERE provider = ? AND api_key = ?')
        .get(src.provider, token) as { id: string } | undefined;
      if (existing) continue;

      const countRow = db
        .prepare('SELECT COUNT(*) as c FROM api_keys WHERE provider = ?')
        .get(src.provider) as { c: number };
      const label =
        parts.length === 1 && countRow.c === 0
          ? src.label
          : `${src.provider.charAt(0).toUpperCase() + src.provider.slice(1)} Key #${countRow.c + 1}`;

      db.prepare(`
        INSERT INTO api_keys (
          id, provider, label, api_key, key_masked, daily_limit_est,
          usage_date, priority, source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'env_or_legacy')
      `).run(
        crypto.randomUUID(),
        src.provider,
        label,
        token,
        maskApiKey(token),
        getDefaultLimitForProvider(src.provider, src.model),
        today,
        countRow.c
      );
    }
  }
}

function toSummary(row: InternalApiKeyRow): ApiKeySummary {
  const limit = Math.max(1, row.daily_limit_est || DEFAULT_DAILY_LIMITS[row.provider]);
  const remaining =
    row.status === 'quota_exhausted' || row.status === 'invalid'
      ? 0
      : Math.max(0, limit - row.requests_today);
  const usagePct =
    row.status === 'quota_exhausted'
      ? 100
      : Math.min(100, Math.round((row.requests_today / limit) * 100));

  return {
    id: row.id,
    provider: row.provider,
    label: row.label,
    key_masked: row.key_masked,
    model_override: row.model_override,
    daily_limit_est: limit,
    requests_today: row.requests_today,
    tokens_today: row.tokens_today,
    requests_total: row.requests_total,
    tokens_total: row.tokens_total,
    remaining_requests: remaining,
    usage_pct: usagePct,
    episodes_remaining_est: Math.floor(remaining / 3),
    status: row.status,
    needs_swap:
      row.status === 'quota_exhausted' || row.status === 'invalid' || usagePct >= 85,
    cooldown_until: row.cooldown_until,
    last_error: row.last_error,
    last_used_at: row.last_used_at,
    usage_date: row.usage_date,
    priority: row.priority,
    source: row.source,
  };
}

export function listApiKeys(): ApiKeySummary[] {
  syncLegacyKeysIntoPool();
  rolloverDailyUsageIfNeeded();

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM api_keys
       WHERE provider IN ('gemini', 'groq', 'openrouter', 'mistral')
       ORDER BY CASE provider
         WHEN 'gemini' THEN 1
         WHEN 'groq' THEN 2
         WHEN 'openrouter' THEN 3
         WHEN 'mistral' THEN 4
         ELSE 5
       END, priority ASC, created_at ASC`
    )
    .all() as InternalApiKeyRow[];

  return rows.map(toSummary);
}

export function hasAnyKeyForProvider(provider: LlmProvider): boolean {
  syncLegacyKeysIntoPool();
  const db = getDb();
  const row = db
    .prepare('SELECT 1 as ok FROM api_keys WHERE provider = ? LIMIT 1')
    .get(provider) as { ok: number } | undefined;
  return Boolean(row?.ok);
}

export function getProviderOrder(primary: LlmProvider): LlmProvider[] {
  const qualityOrder: LlmProvider[] = ['gemini', 'groq', 'openrouter', 'mistral'];
  return [primary, ...qualityOrder.filter((p) => p !== primary)];
}

export function getCandidateKeysForCall(primaryProvider: LlmProvider): InternalApiKeyRow[] {
  syncLegacyKeysIntoPool();
  rolloverDailyUsageIfNeeded();

  const db = getDb();
  const order = getProviderOrder(primaryProvider);
  const allRows = db
    .prepare(
      `SELECT * FROM api_keys
       WHERE provider IN ('gemini', 'groq', 'openrouter', 'mistral')
         AND (
           status IN ('active', 'warning')
           OR (status = 'rate_limited' AND (cooldown_until IS NULL OR cooldown_until <= datetime('now')))
         )
       ORDER BY
         priority ASC,
         created_at ASC`
    )
    .all() as InternalApiKeyRow[];

  const ordered: InternalApiKeyRow[] = [];
  for (const provider of order) {
    ordered.push(...allRows.filter((r) => r.provider === provider));
  }
  return ordered;
}

export function getCandidateKeysForProvider(provider: LlmProvider): InternalApiKeyRow[] {
  syncLegacyKeysIntoPool();
  rolloverDailyUsageIfNeeded();

  const db = getDb();
  return db
    .prepare(
      `SELECT * FROM api_keys
       WHERE provider = ?
         AND (
           status IN ('active', 'warning')
           OR (status = 'rate_limited' AND (cooldown_until IS NULL OR cooldown_until <= datetime('now')))
         )
       ORDER BY
         priority ASC,
         created_at ASC`
    )
    .all(provider) as InternalApiKeyRow[];
}

export function recordKeySuccess(
  keyId: string,
  tokensUsed = 0,
  headerRemaining?: number,
  headerLimit?: number
): void {
  const db = getDb();
  const row = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(keyId) as
    | InternalApiKeyRow
    | undefined;
  if (!row) return;

  const nextRequestsToday = row.requests_today + 1;
  const nextTokensToday = row.tokens_today + Math.max(0, Math.round(tokensUsed));
  const nextRequestsTotal = row.requests_total + 1;
  const nextTokensTotal = row.tokens_total + Math.max(0, Math.round(tokensUsed));

  let dailyLimit = row.daily_limit_est;
  if (headerLimit && Number.isFinite(headerLimit) && headerLimit >= 20) {
    dailyLimit = Math.round(headerLimit);
  }
  // If provider reports exact remaining <= 0 on RPD header, reflect it cleanly
  let nextStatus: ApiKeyStatus =
    dailyLimit > 0 && nextRequestsToday / dailyLimit >= 0.8 ? 'warning' : 'active';
  let lastError: string | null = null;
  if (typeof headerRemaining === 'number' && headerRemaining <= 0) {
    nextStatus = 'quota_exhausted';
    lastError = 'Provider header reported 0 requests remaining — swap key';
  }

  db.prepare(`
    UPDATE api_keys
    SET requests_today = ?,
        tokens_today = ?,
        requests_total = ?,
        tokens_total = ?,
        daily_limit_est = ?,
        status = ?,
        cooldown_until = NULL,
        last_error = ?,
        last_used_at = datetime('now'),
        updated_at = datetime('now')
    WHERE id = ?
  `).run(
    nextRequestsToday,
    nextTokensToday,
    nextRequestsTotal,
    nextTokensTotal,
    dailyLimit,
    nextStatus,
    lastError,
    keyId
  );
}

export function recordKeyFailure(
  keyId: string,
  statusCode: number,
  errorMessage: string,
  retryAfterSec?: number
): ApiKeyStatus {
  const db = getDb();
  const row = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(keyId) as
    | InternalApiKeyRow
    | undefined;
  if (!row) return 'active';

  const msg = errorMessage || `HTTP ${statusCode}`;
  let nextStatus: ApiKeyStatus = row.status;
  let cooldownUntil: string | null = null;
  let shortError = msg.slice(0, 200);

  if (
    statusCode === 401 ||
    statusCode === 403 ||
    /api_key_invalid|invalid.*api.*key|incorrect api key|unauthorized|permission_denied/i.test(msg)
  ) {
    nextStatus = 'invalid';
    shortError = `Key invalid/rejected (${statusCode}) — replace this key`;
  } else if (
    statusCode === 429 ||
    /resource_exhausted|quota|rate_limit|rate limit|too many requests|insufficient_quota/i.test(msg)
  ) {
    const isPerMinute =
      Boolean(retryAfterSec && retryAfterSec > 0 && retryAfterSec <= 120) ||
      (/per[\s_-]?minute|rpm|tpm|retry in \d+(\.\d+)?s/i.test(msg) &&
        !/per[\s_-]?day|daily|rpd|tpd/i.test(msg));

    if (isPerMinute) {
      const waitSec = Math.max(25, Math.min(120, retryAfterSec || 45));
      nextStatus = 'rate_limited';
      cooldownUntil = new Date(Date.now() + waitSec * 1000)
        .toISOString()
        .replace('T', ' ')
        .slice(0, 19);
      shortError = `Minute limit (429) — cooling ${waitSec}s while next key takes over`;
    } else {
      nextStatus = 'quota_exhausted';
      shortError = `Daily quota full (429) — rotated to next key (swap when ready)`;
    }
  }

  db.prepare(`
    UPDATE api_keys
    SET status = ?,
        cooldown_until = ?,
        last_error = ?,
        last_used_at = datetime('now'),
        updated_at = datetime('now')
    WHERE id = ?
  `).run(nextStatus, cooldownUntil, shortError, keyId);

  return nextStatus;
}

export function addApiKeysToPool(params: {
  provider: LlmProvider;
  apiKeysText: string;
  label?: string;
  dailyLimitEst?: number;
  modelOverride?: string | null;
}): ApiKeySummary[] {
  syncLegacyKeysIntoPool();
  const db = getDb();
  const today = getTodayUtcDate();

  const rawKeys = params.apiKeysText
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);

  if (rawKeys.length === 0) {
    throw new Error('Please paste at least one valid API key.');
  }

  const created: ApiKeySummary[] = [];
  const countRow = db
    .prepare('SELECT COUNT(*) as c FROM api_keys WHERE provider = ?')
    .get(params.provider) as { c: number };
  let nextIdx = countRow.c + 1;

  for (let i = 0; i < rawKeys.length; i++) {
    const token = rawKeys[i];
    const existing = db
      .prepare('SELECT * FROM api_keys WHERE provider = ? AND api_key = ?')
      .get(params.provider, token) as InternalApiKeyRow | undefined;

    if (existing) {
      db.prepare(`
        UPDATE api_keys
        SET status = 'active',
            cooldown_until = NULL,
            last_error = NULL,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(existing.id);
      const refreshed = db
        .prepare('SELECT * FROM api_keys WHERE id = ?')
        .get(existing.id) as InternalApiKeyRow;
      created.push(toSummary(refreshed));
      continue;
    }

    const baseLabel =
      params.label?.trim() ||
      `${params.provider.charAt(0).toUpperCase() + params.provider.slice(1)} Key`;
    const finalLabel =
      rawKeys.length > 1
        ? `${baseLabel} #${nextIdx}`
        : params.label?.trim() || `${baseLabel} #${nextIdx}`;
    nextIdx++;

    const id = crypto.randomUUID();
    const limit =
      params.dailyLimitEst && params.dailyLimitEst > 0
        ? Math.round(params.dailyLimitEst)
        : getDefaultLimitForProvider(params.provider, params.modelOverride);

    db.prepare(`
      INSERT INTO api_keys (
        id, provider, label, api_key, key_masked, model_override,
        daily_limit_est, usage_date, priority, source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pool')
    `).run(
      id,
      params.provider,
      finalLabel,
      token,
      maskApiKey(token),
      params.modelOverride?.trim() || null,
      limit,
      today,
      nextIdx
    );

    const row = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(id) as InternalApiKeyRow;
    created.push(toSummary(row));
  }

  return created;
}

export function updateApiKeyInPool(
  id: string,
  updates: {
    apiKey?: string;
    label?: string;
    dailyLimitEst?: number;
    modelOverride?: string | null;
    resetQuota?: boolean;
  }
): ApiKeySummary {
  const db = getDb();
  const row = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(id) as
    | InternalApiKeyRow
    | undefined;
  if (!row) {
    throw new Error('API key slot not found.');
  }

  const nextKey = updates.apiKey?.trim() ? updates.apiKey.trim() : row.api_key;
  const keyChanged = Boolean(updates.apiKey?.trim() && updates.apiKey.trim() !== row.api_key);
  const nextMask = maskApiKey(nextKey);
  const nextLabel = updates.label?.trim() || row.label;
  const nextLimit =
    typeof updates.dailyLimitEst === 'number' && updates.dailyLimitEst > 0
      ? Math.round(updates.dailyLimitEst)
      : row.daily_limit_est;
  const nextModelOverride =
    updates.modelOverride !== undefined
      ? updates.modelOverride?.trim() || null
      : row.model_override;
  const shouldReset = Boolean(updates.resetQuota || keyChanged);

  db.prepare(`
    UPDATE api_keys
    SET api_key = ?,
        key_masked = ?,
        label = ?,
        daily_limit_est = ?,
        model_override = ?,
        requests_today = ?,
        tokens_today = ?,
        status = ?,
        cooldown_until = NULL,
        last_error = NULL,
        usage_date = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(
    nextKey,
    nextMask,
    nextLabel,
    nextLimit,
    nextModelOverride,
    shouldReset ? 0 : row.requests_today,
    shouldReset ? 0 : row.tokens_today,
    shouldReset ? 'active' : row.status,
    getTodayUtcDate(),
    id
  );

  const updated = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(id) as InternalApiKeyRow;
  return toSummary(updated);
}

export function deleteApiKeyFromPool(id: string): void {
  const db = getDb();
  db.prepare('DELETE FROM api_keys WHERE id = ?').run(id);
}

export function getInternalApiKeyById(id: string): InternalApiKeyRow | undefined {
  const db = getDb();
  return db.prepare('SELECT * FROM api_keys WHERE id = ?').get(id) as
    | InternalApiKeyRow
    | undefined;
}

export function getAiQuotaOverview(primaryProvider: LlmProvider): AiQuotaOverview {
  const keys = listApiKeys();
  const candidates = getCandidateKeysForCall(primaryProvider);
  const best = candidates[0] ? toSummary(candidates[0]) : null;

  const activeKeys = keys.filter((k) => k.status === 'active').length;
  const warningKeys = keys.filter((k) => k.status === 'warning').length;
  const rateLimitedKeys = keys.filter((k) => k.status === 'rate_limited').length;
  const exhaustedKeys = keys.filter((k) => k.status === 'quota_exhausted').length;
  const invalidKeys = keys.filter((k) => k.status === 'invalid').length;

  const requestsToday = keys.reduce((sum, k) => sum + k.requests_today, 0);
  const tokensToday = keys.reduce((sum, k) => sum + k.tokens_today, 0);
  const totalRemainingRequests = keys.reduce((sum, k) => sum + k.remaining_requests, 0);
  const totalEpisodesRemainingEst = Math.floor(totalRemainingRequests / 3);

  let needsAttention = false;
  let attentionReason: string | null = null;

  if (keys.length === 0) {
    needsAttention = true;
    attentionReason = 'No AI API key configured — add a free Gemini/Groq/Cerebras key';
  } else if (activeKeys + warningKeys === 0) {
    needsAttention = true;
    attentionReason =
      rateLimitedKeys > 0
        ? 'All keys in short cooldown or full — add backup key for zero wait'
        : 'All AI keys quota full/invalid — swap a fresh key now';
  } else if (best && best.usage_pct >= 80) {
    needsAttention = true;
    attentionReason = `${best.label} at ${best.usage_pct}% — keep next key ready`;
  } else if (exhaustedKeys > 0 && activeKeys <= 1) {
    needsAttention = true;
    attentionReason = `${exhaustedKeys} key(s) full — swap exhausted key anytime`;
  }

  return {
    totalKeys: keys.length,
    activeKeys,
    warningKeys,
    rateLimitedKeys,
    exhaustedKeys,
    invalidKeys,
    requestsToday,
    tokensToday,
    totalRemainingRequests,
    totalEpisodesRemainingEst,
    activeKeyId: best?.id ?? null,
    activeProvider: best?.provider ?? null,
    activeKeyLabel: best?.label ?? null,
    activeKeyPct: best?.usage_pct ?? 100,
    needsAttention,
    attentionReason,
  };
}

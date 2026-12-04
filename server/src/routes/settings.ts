import type { LlmProvider } from '@stickman/shared';
import { Router } from 'express';
import {
  ALL_LLM_PROVIDERS,
  addApiKeysToPool,
  deleteApiKeyFromPool,
  getAiQuotaOverview,
  getInternalApiKeyById,
  listApiKeys,
  updateApiKeyInPool,
} from '../services/apiKeyPoolService.js';
import { testApiKeyInPool } from '../services/llmClient.js';
import { logger } from '../services/logger.js';
import { getStudioSettings, setSettingValue } from '../services/settingsStore.js';
import { telegramBot } from '../services/telegramBot.js';
import { getRequestOrigin, invalidateYouTubeStatusCache } from '../services/youtubeAuth.js';

export const settingsRouter = Router();

settingsRouter.get('/', (req, res) => {
  const settings = getStudioSettings(getRequestOrigin(req));
  res.json({
    settings,
    aiQuota: getAiQuotaOverview(settings.primary_llm),
  });
});

settingsRouter.put('/', async (req, res) => {
  const body = req.body as Record<string, string | undefined>;
  const allowedKeys = [
    'primary_llm',
    'gemini_model',
    'groq_model',
    'mistral_model',
    'openrouter_model',
    'tts_provider',
    'kokoro_endpoint',
    'gemini_api_key',
    'groq_api_key',
    'mistral_api_key',
    'openrouter_api_key',
    'youtube_client_id',
    'youtube_client_secret',
    'youtube_redirect_uri',
    'youtube_peak_hours_est',
    'analytics_hit_views',
    'analytics_hit_retention_pct',
    'analytics_flop_views',
    'analytics_flop_retention_pct',
    'analytics_min_age_hours',
    'telegram_bot_token',
    'telegram_chat_id',
    'elevenlabs_api_key',
  ];

  const keyProviderMap: Record<string, LlmProvider> = {
    gemini_api_key: 'gemini',
    groq_api_key: 'groq',
    mistral_api_key: 'mistral',
    openrouter_api_key: 'openrouter',
  };

  for (const key of allowedKeys) {
    const val = body[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      setSettingValue(key, val.trim());
      if (keyProviderMap[key]) {
        try {
          addApiKeysToPool({
            provider: keyProviderMap[key],
            apiKeysText: val.trim(),
          });
        } catch {
          // ignore too-short strings
        }
      }
    }
  }

  invalidateYouTubeStatusCache();
  await telegramBot.startOrReloadPolling();

  const settings = getStudioSettings(getRequestOrigin(req));
  logger.log('system', 'Updated local studio settings in SQLite.', 'info', null, null, {
    refresh: true,
  });
  res.json({
    settings,
    aiQuota: getAiQuotaOverview(settings.primary_llm),
  });
});

settingsRouter.get('/keys', (req, res) => {
  const settings = getStudioSettings(getRequestOrigin(req));
  res.json({
    keys: listApiKeys(),
    overview: getAiQuotaOverview(settings.primary_llm),
  });
});

settingsRouter.post('/keys', (req, res) => {
  try {
    const body = req.body as {
      provider?: LlmProvider;
      apiKeysText?: string;
      label?: string;
      dailyLimitEst?: number;
      modelOverride?: string | null;
    };
    if (!body.provider || !ALL_LLM_PROVIDERS.includes(body.provider)) {
      res.status(400).json({ error: 'Valid AI provider is required.' });
      return;
    }
    if (!body.apiKeysText || body.apiKeysText.trim().length < 8) {
      res.status(400).json({ error: 'Paste at least one valid API key.' });
      return;
    }

    const added = addApiKeysToPool({
      provider: body.provider,
      apiKeysText: body.apiKeysText,
      label: body.label,
      dailyLimitEst: body.dailyLimitEst,
      modelOverride: body.modelOverride,
    });

    const settings = getStudioSettings(getRequestOrigin(req));
    logger.log(
      'system',
      `Added ${added.length} ${body.provider.toUpperCase()} key(s) to AI pool.`,
      'success',
      null,
      null,
      { refresh: true }
    );
    res.json({
      added,
      keys: listApiKeys(),
      overview: getAiQuotaOverview(settings.primary_llm),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

settingsRouter.put('/keys/:id', (req, res) => {
  try {
    const body = req.body as {
      apiKey?: string;
      label?: string;
      dailyLimitEst?: number;
      modelOverride?: string | null;
      resetQuota?: boolean;
    };
    const updated = updateApiKeyInPool(req.params.id, body);
    const settings = getStudioSettings(getRequestOrigin(req));
    logger.log(
      'system',
      `Updated AI key "${updated.label}" (${updated.provider.toUpperCase()}).`,
      'info',
      null,
      null,
      { refresh: true }
    );
    res.json({
      key: updated,
      keys: listApiKeys(),
      overview: getAiQuotaOverview(settings.primary_llm),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

settingsRouter.post('/keys/:id/test', async (req, res) => {
  try {
    const result = await testApiKeyInPool(req.params.id);
    const settings = getStudioSettings(getRequestOrigin(req));
    res.json({
      result,
      keys: listApiKeys(),
      overview: getAiQuotaOverview(settings.primary_llm),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

settingsRouter.post('/keys/export', (_req, res) => {
  const summaries = listApiKeys();
  const exported = summaries
    .map((s) => {
      const full = getInternalApiKeyById(s.id);
      return full
        ? { id: full.id, provider: full.provider, label: full.label, apiKey: full.api_key }
        : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  res.json({ keys: exported });
});

settingsRouter.post('/keys/:id/reveal', (req, res) => {
  const row = getInternalApiKeyById(req.params.id);
  if (!row) {
    res.status(404).json({ error: 'API key slot not found.' });
    return;
  }
  res.json({
    id: row.id,
    provider: row.provider,
    label: row.label,
    apiKey: row.api_key,
  });
});

settingsRouter.delete('/keys/:id', (req, res) => {
  deleteApiKeyFromPool(req.params.id);
  const settings = getStudioSettings(getRequestOrigin(req));
  res.json({
    ok: true,
    keys: listApiKeys(),
    overview: getAiQuotaOverview(settings.primary_llm),
  });
});

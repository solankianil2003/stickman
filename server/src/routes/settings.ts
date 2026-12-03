import { Router } from 'express';
import { getStudioSettings, setSettingValue } from '../services/settingsStore.js';
import { logger } from '../services/logger.js';
import { invalidateYouTubeStatusCache } from '../services/youtubeAuth.js';
import { telegramBot } from '../services/telegramBot.js';

export const settingsRouter = Router();

settingsRouter.get('/', (_req, res) => {
  res.json({ settings: getStudioSettings() });
});

settingsRouter.put('/', async (req, res) => {
  const body = req.body as Record<string, string | undefined>;
  const allowedKeys = [
    'primary_llm',
    'gemini_model',
    'groq_model',
    'tts_provider',
    'kokoro_endpoint',
    'gemini_api_key',
    'groq_api_key',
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

  for (const key of allowedKeys) {
    const val = body[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      setSettingValue(key, val.trim());
    }
  }

  invalidateYouTubeStatusCache();
  await telegramBot.startOrReloadPolling();

  logger.log('system', 'Updated local studio settings in SQLite.', 'info', null, null, {
    refresh: true,
  });
  res.json({ settings: getStudioSettings() });
});

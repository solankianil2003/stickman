import type { IntegrationBadge, LlmProvider, StudioSettings } from '@stickman/shared';
import { config } from '../config.js';
import { getDb } from '../db/index.js';
import { hasAnyKeyForProvider } from './apiKeyPoolService.js';

function getSettingValue(key: string): string | undefined {
  const db = getDb();
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row?.value;
}

export function setSettingValue(key: string, value: string): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `).run(key, value);
}

export function getEffectiveSecret(key: string, envFallback: string): string {
  const stored = getSettingValue(key);
  return stored && stored.trim().length > 0 ? stored.trim() : envFallback;
}

const VALID_PROVIDERS: LlmProvider[] = ['gemini', 'groq', 'openrouter', 'mistral'];

export function getStudioSettings(requestOrigin?: string): StudioSettings {
  const rawPrimary = (getSettingValue('primary_llm') || config.primaryLlm) as LlmProvider;
  const primaryLlm: LlmProvider = VALID_PROVIDERS.includes(rawPrimary) ? rawPrimary : 'gemini';
  const ttsProvider = getSettingValue('tts_provider') || config.ttsProvider;
  const rawRedirect = getEffectiveSecret('youtube_redirect_uri', config.youtubeRedirectUri);
  const isLocalDefault = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/auth\/youtube\/callback$/i.test(
    rawRedirect.trim()
  );
  const isPublicOrigin = Boolean(
    requestOrigin && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(requestOrigin)
  );
  const resolvedRedirect =
    isLocalDefault && isPublicOrigin ? `${requestOrigin}/auth/youtube/callback` : rawRedirect;

  return {
    primary_llm: primaryLlm,
    gemini_model: getSettingValue('gemini_model') || config.geminiModel,
    groq_model: getSettingValue('groq_model') || config.groqModel,
    mistral_model: getSettingValue('mistral_model') || config.mistralModel,
    openrouter_model: getSettingValue('openrouter_model') || config.openrouterModel,
    tts_provider:
      ttsProvider === 'elevenlabs' || ttsProvider === 'kokoro' ? ttsProvider : 'edge-tts',
    kokoro_endpoint: getSettingValue('kokoro_endpoint') || config.kokoroEndpoint,
    has_gemini_key: hasAnyKeyForProvider('gemini'),
    has_groq_key: hasAnyKeyForProvider('groq'),
    has_mistral_key: hasAnyKeyForProvider('mistral'),
    has_openrouter_key: hasAnyKeyForProvider('openrouter'),
    has_youtube_client:
      getEffectiveSecret('youtube_client_id', config.youtubeClientId).length > 0 &&
      getEffectiveSecret('youtube_client_secret', config.youtubeClientSecret).length > 0,
    youtube_redirect_uri: resolvedRedirect,
    youtube_peak_hours_est: getSettingValue('youtube_peak_hours_est') || '11:30,15:30,18:30,20:30',
    analytics_hit_views: Number(getSettingValue('analytics_hit_views') || 10000),
    analytics_hit_retention_pct: Number(getSettingValue('analytics_hit_retention_pct') || 70),
    analytics_flop_views: Number(getSettingValue('analytics_flop_views') || 1000),
    analytics_flop_retention_pct: Number(getSettingValue('analytics_flop_retention_pct') || 45),
    analytics_min_age_hours: Number(getSettingValue('analytics_min_age_hours') || 48),
    has_telegram_token: getEffectiveSecret('telegram_bot_token', config.telegramBotToken).length > 0,
    telegram_chat_id: getEffectiveSecret('telegram_chat_id', config.telegramChatId),
    has_elevenlabs_key: getEffectiveSecret('elevenlabs_api_key', config.elevenlabsApiKey).length > 0,
  };
}

export function getIntegrationBadges(
  pollingActive: boolean,
  ytAuth?: {
    configured: boolean;
    connected: boolean;
    valid: boolean;
    state: IntegrationBadge['state'];
    channelTitle: string | null;
    accountEmail: string | null;
    redirectUri?: string;
    error: string | null;
  }
): IntegrationBadge[] {
  const db = getDb();
  const s = getStudioSettings();
  const ytOAuth = db
    .prepare('SELECT refresh_token, channel_title, account_email FROM oauth_tokens WHERE provider = ?')
    .get('youtube') as
    | { refresh_token: string | null; channel_title: string | null; account_email: string | null }
    | undefined;

  const ytLoginState: IntegrationBadge['state'] = ytAuth
    ? ytAuth.state
    : ytOAuth?.refresh_token
      ? 'connected'
      : 'disconnected';

  const ytLoginDetail = ytAuth
    ? ytAuth.valid
      ? `Signed in${ytAuth.channelTitle ? ` as ${ytAuth.channelTitle}` : ''}${ytAuth.accountEmail ? ` (${ytAuth.accountEmail})` : ''} — token valid`
      : ytAuth.error
        ? `OAuth error: ${ytAuth.error}`
        : ytAuth.configured
          ? 'Click to sign in with Google OAuth2'
          : 'Configure YT API Client ID & Secret first'
    : ytOAuth?.refresh_token
      ? `Signed in${ytOAuth.channel_title ? ` as ${ytOAuth.channel_title}` : ''}`
      : 'Click to sign in with Google OAuth2';

  return [
    {
      key: 'yt_api',
      label: 'YT API',
      state: s.has_youtube_client ? 'configured' : 'disconnected',
      detail: s.has_youtube_client
        ? `OAuth Client configured (Redirect: ${ytAuth?.redirectUri || s.youtube_redirect_uri})`
        : 'Add YOUTUBE_CLIENT_ID & SECRET in .env or Settings',
    },
    {
      key: 'yt_login',
      label: 'YT Login',
      state: ytLoginState,
      detail: ytLoginDetail,
    },
    {
      key: 'telegram',
      label: 'Telegram',
      state: s.has_telegram_token ? (pollingActive ? 'polling' : 'configured') : 'disconnected',
      detail: s.has_telegram_token
        ? pollingActive
          ? 'Long-polling active'
          : 'Bot token configured (polling idle)'
        : 'Add TELEGRAM_BOT_TOKEN in .env or Settings',
    },
    {
      key: 'groq',
      label: 'Groq',
      state: s.has_groq_key ? 'connected' : 'disconnected',
      detail: s.has_groq_key ? `Model: ${s.groq_model}` : 'No GROQ_API_KEY configured',
    },
    {
      key: 'gemini',
      label: 'Gemini',
      state: s.has_gemini_key ? 'connected' : 'disconnected',
      detail: s.has_gemini_key ? `Model: ${s.gemini_model}` : 'No GEMINI_API_KEY configured',
    },
  ];
}

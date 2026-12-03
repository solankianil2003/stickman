import crypto from 'node:crypto';
import type { YouTubeAuthStatus } from '@stickman/shared';
import { config } from '../config.js';
import { getDb } from '../db/index.js';
import { logger } from './logger.js';
import { getEffectiveSecret } from './settingsStore.js';
import { syncYouTubeChannelVideos } from './youtubeChannelHistoryService.js';

export function getRequestOrigin(req: {
  headers: Record<string, string | string[] | undefined>;
  protocol?: string;
  get?(name: string): string | undefined;
}): string | undefined {
  const xfHost = req.headers['x-forwarded-host'];
  const rawHost =
    (Array.isArray(xfHost) ? xfHost[0] : xfHost)?.split(',')[0]?.trim() ||
    req.get?.('host') ||
    (typeof req.headers.host === 'string' ? req.headers.host : undefined);
  if (!rawHost) return undefined;

  const xfProto = req.headers['x-forwarded-proto'];
  let proto =
    (Array.isArray(xfProto) ? xfProto[0] : xfProto)?.split(',')[0]?.trim() ||
    req.protocol ||
    'http';

  if (!/^localhost(:|$)|^127\.0\.0\.1(:|$)/i.test(rawHost) && proto === 'http') {
    proto = 'https';
  }
  return `${proto}://${rawHost}`;
}

export function resolveYouTubeRedirectUri(rawRedirect: string, requestOrigin?: string): string {
  const isLocalDefault = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/auth\/youtube\/callback$/i.test(
    rawRedirect.trim()
  );
  const isPublicOrigin = Boolean(
    requestOrigin && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(requestOrigin)
  );
  if (isLocalDefault && isPublicOrigin) {
    return `${requestOrigin}/auth/youtube/callback`;
  }
  return rawRedirect;
}

let googleApisPromise: Promise<typeof import('googleapis')['google']> | null = null;

export async function getGoogle() {
  if (!googleApisPromise) {
    googleApisPromise = import('googleapis').then((m) => m.google);
  }
  return googleApisPromise;
}

const YOUTUBE_SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
];

interface OAuthTokenRow {
  provider: string;
  access_token: string | null;
  refresh_token: string | null;
  expiry_date: number | null;
  scope: string | null;
  account_email: string | null;
  channel_title: string | null;
  updated_at: string;
}

const pendingStates = new Map<string, { expiresAt: number; redirectUri: string }>();
let cachedValidation: { checkedAt: number; status: YouTubeAuthStatus } | null = null;
const CACHE_TTL_MS = 60_000;

export function invalidateYouTubeStatusCache(): void {
  cachedValidation = null;
}

export function getYouTubeOAuthConfig(requestOrigin?: string) {
  const clientId = getEffectiveSecret('youtube_client_id', config.youtubeClientId);
  const clientSecret = getEffectiveSecret('youtube_client_secret', config.youtubeClientSecret);
  const rawRedirect = getEffectiveSecret('youtube_redirect_uri', config.youtubeRedirectUri);
  const redirectUri = resolveYouTubeRedirectUri(rawRedirect, requestOrigin);
  return {
    clientId,
    clientSecret,
    redirectUri,
    configured: clientId.length > 0 && clientSecret.length > 0,
  };
}

export async function createOAuth2Client(overrideRedirectUri?: string, requestOrigin?: string) {
  const { clientId, clientSecret, redirectUri, configured } = getYouTubeOAuthConfig(requestOrigin);
  if (!configured) {
    throw new Error('YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET must be configured.');
  }
  const google = await getGoogle();
  return new google.auth.OAuth2(clientId, clientSecret, overrideRedirectUri || redirectUri);
}

function pruneExpiredStates(): void {
  const now = Date.now();
  for (const [state, entry] of pendingStates.entries()) {
    if (entry.expiresAt < now) {
      pendingStates.delete(state);
    }
  }
}

export async function generateYouTubeAuthUrl(
  requestOrigin?: string
): Promise<{ url: string; state: string; redirectUri: string }> {
  pruneExpiredStates();
  const { redirectUri } = getYouTubeOAuthConfig(requestOrigin);
  const oauth2Client = await createOAuth2Client(redirectUri, requestOrigin);
  const state = crypto.randomBytes(16).toString('hex');
  pendingStates.set(state, { expiresAt: Date.now() + 10 * 60_000, redirectUri });

  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: true,
    scope: YOUTUBE_SCOPES,
    state,
  });

  logger.log('youtube_post', `Generated Google Cloud YouTube OAuth2 consent URL (redirect: ${redirectUri}).`, 'info');
  return { url, state, redirectUri };
}

function saveTokensToDb(tokens: {
  access_token?: string | null;
  refresh_token?: string | null;
  expiry_date?: number | null;
  scope?: string | null;
  account_email?: string | null;
  channel_title?: string | null;
}): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO oauth_tokens (
      provider, access_token, refresh_token, expiry_date, scope, account_email, channel_title, updated_at
    ) VALUES ('youtube', ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(provider) DO UPDATE SET
      access_token = COALESCE(excluded.access_token, oauth_tokens.access_token),
      refresh_token = COALESCE(excluded.refresh_token, oauth_tokens.refresh_token),
      expiry_date = COALESCE(excluded.expiry_date, oauth_tokens.expiry_date),
      scope = COALESCE(excluded.scope, oauth_tokens.scope),
      account_email = COALESCE(excluded.account_email, oauth_tokens.account_email),
      channel_title = COALESCE(excluded.channel_title, oauth_tokens.channel_title),
      updated_at = datetime('now')
  `).run(
    tokens.access_token ?? null,
    tokens.refresh_token ?? null,
    tokens.expiry_date ?? null,
    tokens.scope ?? null,
    tokens.account_email ?? null,
    tokens.channel_title ?? null
  );
  invalidateYouTubeStatusCache();
}

export async function handleYouTubeOAuthCallback(
  code: string,
  state?: string,
  requestOrigin?: string
): Promise<{
  channelTitle: string | null;
  accountEmail: string | null;
  expiryDate: number | null;
  scope: string | null;
}> {
  pruneExpiredStates();
  let stateRedirectUri: string | undefined;
  if (state) {
    const saved = pendingStates.get(state);
    if (!saved) {
      throw new Error('Invalid or expired OAuth2 state token. Please start login again.');
    }
    stateRedirectUri = saved.redirectUri;
    pendingStates.delete(state);
  }

  const oauth2Client = await createOAuth2Client(stateRedirectUri, requestOrigin);
  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);

  let channelTitle: string | null = null;
  let accountEmail: string | null = null;
  const google = await getGoogle();

  try {
    const yt = google.youtube({ version: 'v3', auth: oauth2Client });
    const channelRes = await yt.channels.list({ part: ['snippet'], mine: true });
    channelTitle = channelRes.data.items?.[0]?.snippet?.title ?? null;
  } catch (err) {
    logger.log(
      'youtube_post',
      `OAuth connected, but could not fetch channel title: ${(err as Error).message}`,
      'warn'
    );
  }

  try {
    const oauth2Api = google.oauth2({ version: 'v2', auth: oauth2Client });
    const userRes = await oauth2Api.userinfo.get();
    accountEmail = userRes.data.email ?? null;
  } catch {
    // userinfo scope may be omitted by user; non-fatal
  }

  saveTokensToDb({
    access_token: tokens.access_token ?? null,
    refresh_token: tokens.refresh_token ?? null,
    expiry_date: tokens.expiry_date ?? null,
    scope: tokens.scope ?? null,
    account_email: accountEmail,
    channel_title: channelTitle,
  });

  logger.log(
    'youtube_post',
    `YouTube OAuth2 connected${channelTitle ? ` (Channel: ${channelTitle})` : ''}${tokens.refresh_token ? ' with offline refresh token saved.' : '.'}`,
    'success',
    null,
    null,
    { refresh: true, channelTitle, accountEmail }
  );

  void syncYouTubeChannelVideos(true).catch(() => {});

  return {
    channelTitle,
    accountEmail,
    expiryDate: tokens.expiry_date ?? null,
    scope: tokens.scope ?? null,
  };
}

export async function getAuthenticatedYouTubeClient() {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM oauth_tokens WHERE provider = ?')
    .get('youtube') as OAuthTokenRow | undefined;

  if (!row || (!row.refresh_token && !row.access_token)) {
    throw new Error('YouTube account is not connected. Complete OAuth2 login first.');
  }

  const oauth2Client = await createOAuth2Client();
  oauth2Client.setCredentials({
    access_token: row.access_token ?? undefined,
    refresh_token: row.refresh_token ?? undefined,
    expiry_date: row.expiry_date ?? undefined,
    scope: row.scope ?? undefined,
  });

  oauth2Client.on('tokens', (newTokens) => {
    saveTokensToDb({
      access_token: newTokens.access_token ?? null,
      refresh_token: newTokens.refresh_token ?? null,
      expiry_date: newTokens.expiry_date ?? null,
      scope: newTokens.scope ?? null,
    });
  });

  return { oauth2Client, tokenRow: row };
}

export async function getYouTubeAuthStatus(
  forceVerify = false,
  requestOrigin?: string
): Promise<YouTubeAuthStatus> {
  const { configured, redirectUri } = getYouTubeOAuthConfig(requestOrigin);
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM oauth_tokens WHERE provider = ?')
    .get('youtube') as OAuthTokenRow | undefined;

  if (!configured) {
    return {
      configured: false,
      connected: false,
      valid: false,
      state: 'disconnected',
      channelTitle: null,
      accountEmail: null,
      expiryDate: null,
      scope: null,
      redirectUri,
      lastCheckedAt: new Date().toISOString(),
      error: null,
    };
  }

  if (!row || (!row.refresh_token && !row.access_token)) {
    return {
      configured: true,
      connected: false,
      valid: false,
      state: 'disconnected',
      channelTitle: null,
      accountEmail: null,
      expiryDate: null,
      scope: null,
      redirectUri,
      lastCheckedAt: new Date().toISOString(),
      error: null,
    };
  }

  if (
    !forceVerify &&
    cachedValidation &&
    Date.now() - cachedValidation.checkedAt < CACHE_TTL_MS
  ) {
    return cachedValidation.status;
  }

  const now = Date.now();
  const isExpiredOrExpiringSoon = !row.expiry_date || row.expiry_date <= now + 60_000;

  try {
    const { oauth2Client } = await getAuthenticatedYouTubeClient();

    if (forceVerify || !row.access_token || isExpiredOrExpiringSoon) {
      const accessRes = await oauth2Client.getAccessToken();
      if (!accessRes?.token) {
        throw new Error('Could not obtain a valid YouTube access token.');
      }
      if (forceVerify) {
        await oauth2Client.getTokenInfo(accessRes.token);
      }
    }

    const updatedRow = db
      .prepare('SELECT * FROM oauth_tokens WHERE provider = ?')
      .get('youtube') as OAuthTokenRow | undefined;

    const status: YouTubeAuthStatus = {
      configured: true,
      connected: true,
      valid: true,
      state: 'connected',
      channelTitle: updatedRow?.channel_title ?? row.channel_title,
      accountEmail: updatedRow?.account_email ?? row.account_email,
      expiryDate: updatedRow?.expiry_date ?? row.expiry_date,
      scope: updatedRow?.scope ?? row.scope,
      redirectUri,
      lastCheckedAt: new Date().toISOString(),
      error: null,
    };
    cachedValidation = { checkedAt: Date.now(), status };
    return status;
  } catch (err) {
    const message = (err as Error).message || 'Token validation failed';
    const status: YouTubeAuthStatus = {
      configured: true,
      connected: true,
      valid: false,
      state: 'error',
      channelTitle: row.channel_title,
      accountEmail: row.account_email,
      expiryDate: row.expiry_date,
      scope: row.scope,
      redirectUri,
      lastCheckedAt: new Date().toISOString(),
      error: message,
    };
    cachedValidation = { checkedAt: Date.now(), status };
    logger.log('youtube_post', `YouTube OAuth token validation failed: ${message}`, 'warn');
    return status;
  }
}

export async function disconnectYouTube(): Promise<void> {
  const db = getDb();
  const row = db
    .prepare('SELECT access_token, refresh_token FROM oauth_tokens WHERE provider = ?')
    .get('youtube') as { access_token: string | null; refresh_token: string | null } | undefined;

  if (row && (row.access_token || row.refresh_token)) {
    try {
      const oauth2Client = await createOAuth2Client();
      const tokenToRevoke = row.refresh_token || row.access_token;
      if (tokenToRevoke) {
        await oauth2Client.revokeToken(tokenToRevoke);
      }
    } catch {
      // ignore remote revocation errors; always clear local tokens
    }
  }

  db.prepare('DELETE FROM oauth_tokens WHERE provider = ?').run('youtube');
  invalidateYouTubeStatusCache();
  logger.log('youtube_post', 'Disconnected YouTube OAuth2 account and cleared local tokens.', 'info', null, null, {
    refresh: true,
  });
}

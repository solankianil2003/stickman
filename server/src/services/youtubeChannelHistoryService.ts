import type { YouTubeChannelVideo } from '@stickman/shared';
import { getDb } from '../db/index.js';
import { logger } from './logger.js';
import { getAuthenticatedYouTubeClient, getGoogle } from './youtubeAuth.js';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'your',
  'when',
  'what',
  'where',
  'which',
  'their',
  'they',
  'them',
  'then',
  'than',
  'into',
  'over',
  'about',
  'until',
  'just',
  'have',
  'been',
  'were',
  'here',
  'part',
  'shorts',
  'short',
  'stickman',
  'story',
  'stories',
  'storytime',
  'drama',
  'episode',
  'trap',
  'viral',
  'true',
  'pov',
  'you',
  'his',
  'her',
  'she',
  'him',
  'did',
  'not',
  'but',
  'all',
  'one',
  'two',
  'three',
  'four',
]);

let lastSyncAttemptMs = 0;
let inFlightSync: Promise<YouTubeChannelVideo[]> | null = null;
const SYNC_COOLDOWN_MS = 3 * 60_000;

export function getCachedYouTubeChannelVideos(): YouTubeChannelVideo[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT video_id, title, description, published_at, privacy_status, synced_at
       FROM youtube_channel_videos
       ORDER BY COALESCE(published_at, synced_at) DESC
       LIMIT 100`
    )
    .all() as unknown as YouTubeChannelVideo[];
}

function extractNumbersAndAmounts(text: string): string[] {
  const matches = text.match(/\$?\d[\d,]*(?:\.\d+)?/g) ?? [];
  const normalized = new Set<string>();
  for (const m of matches) {
    const digits = m.replace(/[^0-9]/g, '');
    if (digits.length >= 3) {
      normalized.add(digits);
    }
  }
  return Array.from(normalized);
}

function extractTopicKeywords(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/#shorts\b/gi, ' ')
    .replace(/\bpart\s*\d+\b/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ');
  const tokens = cleaned
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 4 && !STOP_WORDS.has(t) && !/^\d+$/.test(t));
  return Array.from(new Set(tokens));
}

function normalizeTitleSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/#shorts\b/gi, '')
    .replace(/\bpart\s*\d+\s*[:-]?/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface StoryOverlapMatch {
  matched: boolean;
  matchedVideoId: string | null;
  matchedVideoTitle: string | null;
  reason: string | null;
}

export function findYouTubeStoryOverlap(candidate: {
  title: string;
  premise?: string;
  hook?: string;
  excludeSeriesId?: string;
}): StoryOverlapMatch {
  const db = getDb();
  const ytVideos = getCachedYouTubeChannelVideos();

  const excludedVideoIds = new Set<string>();
  if (candidate.excludeSeriesId) {
    const ownRows = db
      .prepare(
        `SELECT youtube_video_id FROM episodes WHERE series_id = ? AND youtube_video_id IS NOT NULL`
      )
      .all(candidate.excludeSeriesId) as Array<{ youtube_video_id: string }>;
    for (const r of ownRows) {
      excludedVideoIds.add(r.youtube_video_id);
    }
  }

  // Also include local episodes already pushed to YouTube (excluding the same series)
  const localUploaded = db
    .prepare(
      `SELECT e.youtube_video_id as video_id, e.title as ep_title, e.hook, s.title as series_title, s.premise
       FROM episodes e
       JOIN series s ON s.id = e.series_id
       WHERE e.youtube_video_id IS NOT NULL
         AND (? IS NULL OR e.series_id != ?)`
    )
    .all(candidate.excludeSeriesId ?? null, candidate.excludeSeriesId ?? null) as Array<{
    video_id: string;
    ep_title: string;
    hook: string;
    series_title: string;
    premise: string;
  }>;

  const pool: Array<{ video_id: string; title: string; fullText: string }> = [
    ...ytVideos
      .filter((v) => !excludedVideoIds.has(v.video_id))
      .map((v) => ({
        video_id: v.video_id,
        title: v.title,
        fullText: `${v.title} ${v.description}`,
      })),
    ...localUploaded.map((u) => ({
      video_id: u.video_id,
      title: `${u.series_title} — ${u.ep_title}`,
      fullText: `${u.series_title} ${u.ep_title} ${u.premise} ${u.hook}`,
    })),
  ];

  if (pool.length === 0) {
    return { matched: false, matchedVideoId: null, matchedVideoTitle: null, reason: null };
  }

  const candTitleSlug = normalizeTitleSlug(candidate.title);
  const candText = `${candidate.title} ${candidate.premise ?? ''} ${candidate.hook ?? ''}`;
  const candAmounts = extractNumbersAndAmounts(candText);
  const candKeywords = extractTopicKeywords(candText);
  const candTitleWords = extractTopicKeywords(candidate.title);

  for (const item of pool) {
    const itemSlug = normalizeTitleSlug(item.title);
    if (
      candTitleSlug.length >= 8 &&
      itemSlug.length >= 8 &&
      (candTitleSlug.includes(itemSlug) || itemSlug.includes(candTitleSlug))
    ) {
      return {
        matched: true,
        matchedVideoId: item.video_id,
        matchedVideoTitle: item.title,
        reason: `Title matches uploaded YouTube video "${item.title}"`,
      };
    }

    const itemAmounts = extractNumbersAndAmounts(item.fullText);
    const sharedAmounts = candAmounts.filter((a) => itemAmounts.includes(a));
    if (sharedAmounts.length > 0) {
      const itemKeywords = extractTopicKeywords(item.fullText);
      const sharedKw = candKeywords.filter((k) => itemKeywords.includes(k));
      if (sharedKw.length >= 1 || Number(sharedAmounts[0]) >= 500) {
        return {
          matched: true,
          matchedVideoId: item.video_id,
          matchedVideoTitle: item.title,
          reason: `Same $${Number(sharedAmounts[0]).toLocaleString('en-US')} story already on YouTube ("${item.title}")`,
        };
      }
    }

    const itemTitleWords = extractTopicKeywords(item.title);
    const sharedTitleWords = candTitleWords.filter((w) => itemTitleWords.includes(w));
    if (
      candTitleWords.length >= 2 &&
      (sharedTitleWords.length >= 3 ||
        sharedTitleWords.length / Math.max(2, candTitleWords.length) >= 0.5)
    ) {
      return {
        matched: true,
        matchedVideoId: item.video_id,
        matchedVideoTitle: item.title,
        reason: `Topic (${sharedTitleWords.join(', ')}) already uploaded on YouTube ("${item.title}")`,
      };
    }
  }

  return { matched: false, matchedVideoId: null, matchedVideoTitle: null, reason: null };
}

export function deduplicateAlreadyUploadedSeries(): {
  skippedSeriesIds: string[];
  channelVideoCount: number;
} {
  const db = getDb();
  const cachedVideos = getCachedYouTubeChannelVideos();
  if (cachedVideos.length === 0) {
    return { skippedSeriesIds: [], channelVideoCount: 0 };
  }

  const activeSeriesList = db
    .prepare(`SELECT id, title, premise, status FROM series WHERE status = 'active'`)
    .all() as Array<{ id: string; title: string; premise: string; status: string }>;

  const skippedSeriesIds: string[] = [];

  for (const s of activeSeriesList) {
    // Do not auto-skip a series the operator already started auto-generating right now if premise is placeholder
    if (s.premise === 'AUTO_GENERATE_NEXT_US_DRAMA') continue;

    // Check whether ANY part of this local series has already been uploaded or is past Part 1 / revising
    const uploadedSiblingCount = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM episodes WHERE series_id = ? AND youtube_video_id IS NOT NULL`
      )
      .get(s.id) as { cnt: number };
    if (uploadedSiblingCount.cnt > 0) continue;

    const latestEp = db
      .prepare(
        `SELECT id, part_number, title, hook, status, approval_status, youtube_video_id FROM episodes WHERE series_id = ? ORDER BY part_number DESC LIMIT 1`
      )
      .get(s.id) as
      | {
          id: string;
          part_number: number;
          title: string;
          hook: string;
          status: string;
          approval_status: string;
          youtube_video_id: string | null;
        }
      | undefined;

    if (
      latestEp &&
      (latestEp.youtube_video_id ||
        latestEp.part_number > 1 ||
        latestEp.approval_status === 'denied_retry')
    ) {
      continue;
    }

    const overlap = findYouTubeStoryOverlap({
      title: s.title,
      premise: s.premise,
      hook: latestEp?.hook,
      excludeSeriesId: s.id,
    });

    if (overlap.matched) {
      db.prepare(`UPDATE series SET status = 'completed', updated_at = datetime('now') WHERE id = ?`).run(
        s.id
      );
      skippedSeriesIds.push(s.id);
      logger.log(
        'research_idea',
        `YouTube History Guard: Skipped "${s.title}" — ${overlap.reason}.`,
        'warn',
        latestEp?.id ?? null,
        null,
        { refresh: true, matchedVideoId: overlap.matchedVideoId }
      );
    }
  }

  return { skippedSeriesIds, channelVideoCount: cachedVideos.length };
}

export async function syncYouTubeChannelVideos(force = false): Promise<{
  videos: YouTubeChannelVideo[];
  skippedSeriesIds: string[];
  syncedFromApi: boolean;
}> {
  const now = Date.now();
  if (!force && now - lastSyncAttemptMs < SYNC_COOLDOWN_MS) {
    return {
      videos: getCachedYouTubeChannelVideos(),
      skippedSeriesIds: [],
      syncedFromApi: false,
    };
  }

  if (inFlightSync) {
    const videos = await inFlightSync;
    return { videos, skippedSeriesIds: [], syncedFromApi: true };
  }

  const db = getDb();
  const tokenRow = db
    .prepare(`SELECT access_token, refresh_token FROM oauth_tokens WHERE provider = 'youtube'`)
    .get() as { access_token: string | null; refresh_token: string | null } | undefined;

  if (!tokenRow || (!tokenRow.access_token && !tokenRow.refresh_token)) {
    return {
      videos: getCachedYouTubeChannelVideos(),
      skippedSeriesIds: [],
      syncedFromApi: false,
    };
  }

  lastSyncAttemptMs = now;

  inFlightSync = (async () => {
    const { oauth2Client } = await getAuthenticatedYouTubeClient();
    const google = await getGoogle();
    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

    const channelRes = await youtube.channels.list({
      part: ['contentDetails', 'snippet'],
      mine: true,
    });

    const channel = channelRes.data.items?.[0];
    const channelId = channel?.id ?? null;
    const uploadsPlaylistId = channel?.contentDetails?.relatedPlaylists?.uploads;

    if (!uploadsPlaylistId) {
      return getCachedYouTubeChannelVideos();
    }

    const collectedIds: string[] = [];
    let pageToken: string | undefined = undefined;
    for (let page = 0; page < 2; page++) {
      const playlistRes: {
        data: {
          items?: Array<{
            contentDetails?: { videoId?: string | null };
            snippet?: { resourceId?: { videoId?: string | null } };
          }>;
          nextPageToken?: string | null;
        };
      } = await youtube.playlistItems.list({
        part: ['contentDetails', 'snippet'],
        playlistId: uploadsPlaylistId,
        maxResults: 50,
        pageToken,
      });
      for (const item of playlistRes.data.items ?? []) {
        const vid = item.contentDetails?.videoId || item.snippet?.resourceId?.videoId;
        if (vid && !collectedIds.includes(vid)) {
          collectedIds.push(vid);
        }
      }
      pageToken = playlistRes.data.nextPageToken ?? undefined;
      if (!pageToken) break;
    }

    if (collectedIds.length === 0) {
      return [];
    }

    const fetchedVideos: Array<{
      video_id: string;
      channel_id: string | null;
      title: string;
      description: string;
      tags_json: string;
      published_at: string | null;
      privacy_status: string | null;
    }> = [];

    for (let i = 0; i < collectedIds.length; i += 50) {
      const batch = collectedIds.slice(i, i + 50);
      const vidRes = await youtube.videos.list({
        part: ['snippet', 'status'],
        id: batch,
      });
      for (const item of vidRes.data.items ?? []) {
        if (!item.id) continue;
        fetchedVideos.push({
          video_id: item.id,
          channel_id: channelId,
          title: item.snippet?.title ?? 'Untitled Video',
          description: item.snippet?.description ?? '',
          tags_json: JSON.stringify(item.snippet?.tags ?? []),
          published_at: item.snippet?.publishedAt ?? null,
          privacy_status: item.status?.privacyStatus ?? null,
        });
      }
    }

    const upsertStmt = db.prepare(`
      INSERT INTO youtube_channel_videos (
        video_id, channel_id, title, description, tags_json, published_at, privacy_status, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(video_id) DO UPDATE SET
        channel_id = excluded.channel_id,
        title = excluded.title,
        description = excluded.description,
        tags_json = excluded.tags_json,
        published_at = excluded.published_at,
        privacy_status = excluded.privacy_status,
        synced_at = datetime('now')
    `);

    db.transaction(() => {
      for (const v of fetchedVideos) {
        upsertStmt.run(
          v.video_id,
          v.channel_id,
          v.title,
          v.description,
          v.tags_json,
          v.published_at,
          v.privacy_status
        );
      }
    })();

    return getCachedYouTubeChannelVideos();
  })();

  try {
    const videos = await inFlightSync;
    const { skippedSeriesIds } = deduplicateAlreadyUploadedSeries();
    if (force || skippedSeriesIds.length > 0) {
      logger.log(
        'research_idea',
        `Synced ${videos.length} uploaded/live video(s) from your YouTube channel for duplicate protection.`,
        'info',
        null,
        null,
        { refresh: true }
      );
    }
    return { videos, skippedSeriesIds, syncedFromApi: true };
  } catch (err) {
    logger.log(
      'youtube_post',
      `Could not sync YouTube channel videos yet: ${(err as Error).message}`,
      'warn'
    );
    return {
      videos: getCachedYouTubeChannelVideos(),
      skippedSeriesIds: [],
      syncedFromApi: false,
    };
  } finally {
    inFlightSync = null;
  }
}

export function getYouTubeDuplicateGuardPromptContext(): {
  uploadedVideoTitles: string[];
  blockedDollarAmounts: string[];
  blockedTopicKeywords: string[];
} {
  const videos = getCachedYouTubeChannelVideos();
  const db = getDb();
  const localSeries = db
    .prepare(`SELECT title FROM series ORDER BY created_at DESC LIMIT 25`)
    .all() as Array<{ title: string }>;

  const allTitles = Array.from(
    new Set([...videos.map((v) => v.title), ...localSeries.map((s) => s.title)])
  );
  const combinedText = [
    ...videos.map((v) => `${v.title} ${v.description}`),
    ...localSeries.map((s) => s.title),
  ].join(' ');

  const blockedDollarAmounts = extractNumbersAndAmounts(combinedText).map(
    (d) => `$${Number(d).toLocaleString('en-US')}`
  );
  const blockedTopicKeywords = extractTopicKeywords(videos.map((v) => v.title).join(' ')).slice(
    0,
    40
  );

  return {
    uploadedVideoTitles: allTitles.slice(0, 40),
    blockedDollarAmounts: Array.from(new Set(blockedDollarAmounts)).slice(0, 20),
    blockedTopicKeywords,
  };
}

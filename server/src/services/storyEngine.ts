import type {
  BackgroundId,
  CameraShot,
  CharacterAction,
  CharacterAppearance,
  CharacterEmotion,
  DirectorScene,
  EpisodeMetadata,
  PropId,
  SceneCallout,
  SceneCalloutType,
  SfxId,
} from '@stickman/shared';
import { getDb } from '../db/index.js';
import { callJsonLlm } from './llmClient.js';
import { logger } from './logger.js';
import {
  findYouTubeStoryOverlap,
  getYouTubeDuplicateGuardPromptContext,
  syncYouTubeChannelVideos,
} from './youtubeChannelHistoryService.js';
import { optimizeShortsMetadata } from './seoScorer.js';

const VALID_BACKGROUNDS: BackgroundId[] = [
  'office_desk',
  'living_room_sofa',
  'reception_counter',
  'office_conference',
  'hallway',
  'coffee_shop',
  'suburban_porch',
  'courtroom_desk',
  'apartment_kitchen',
  'retail_counter',
];
const VALID_CAMERAS: CameraShot[] = [
  'wide',
  'medium',
  'closeup_speaker',
  'closeup_listener',
  'phone_split_cut',
];
const VALID_EMOTIONS: CharacterEmotion[] = [
  'neutral',
  'annoyed',
  'skeptical',
  'shocked',
  'smug',
  'worried',
  'angry',
];
const VALID_ACTIONS: CharacterAction[] = [
  'idle',
  'talk_on_phone',
  'phone_ring',
  'check_phone',
  'typing',
  'hand_on_chin',
  'arms_crossed',
  'lean_in',
  'facepalm',
  'step_back',
  'show_evidence',
  'hold_receipt',
  'point',
  'shrug',
  'walk_in',
  'nod',
];
const VALID_PROPS: PropId[] = [
  'none',
  'phone',
  'check_receipt',
  'coffee',
  'folder',
  'laptop',
  'clipboard',
  'keys',
  'credit_card',
  'camera_tablet',
  'envelope',
  'package_box',
  'bag',
  'id_card',
];
const VALID_SFX: SfxId[] = [
  'none',
  'phone_ring',
  'keyboard_typing',
  'paper_rustle',
  'door_knock',
  'notification_ping',
  'door_slam',
  'camera_shutter',
  'cash_register',
  'pop',
  'vine_boom',
  'whoosh',
];
const VALID_CALLOUT_TYPES: SceneCalloutType[] = [
  'text_message',
  'bank_alert',
  'security_cam',
  'document_stamp',
  'calendar_badge',
];

const CORE_CHARACTER_PRESETS: Array<Omit<CharacterAppearance, 'glasses_style'>> = [
  {
    id: 'char_maya',
    name: 'Maya',
    role: 'Leasing Agent / Protagonist (Blonde in Light-Blue Dress)',
    voice_id: 'en-US-AvaMultilingualNeural',
    hair_style: 'bob_cut',
    hair_color: '#F2DE7E',
    skin_tone: '#FAF5E6',
    shirt_color: '#93C5FD',
    shirt_style: 'dress',
    pants_color: '#111827',
    glasses: false,
    accessory: 'name_badge',
    personality: 'Sharp, prepared, calm until she catches management lying',
  },
  {
    id: 'char_evelyn',
    name: 'Evelyn',
    role: 'Neighbor / Witness (Silver-Haired Woman with Round Glasses)',
    voice_id: 'en-US-JennyNeural',
    hair_style: 'bob_cut',
    hair_color: '#CBD5E1',
    skin_tone: '#FAF5E6',
    shirt_color: '#A7F3D0',
    shirt_style: 'dress',
    pants_color: '#111827',
    glasses: true,
    accessory: 'none',
    personality: 'Observant, warm, secretly keeps every receipt and proof',
  },
  {
    id: 'char_greg',
    name: 'Greg',
    role: 'Property Manager / Boss (Suit & Tie with Glasses)',
    voice_id: 'en-US-AndrewMultilingualNeural',
    hair_style: 'slick_part',
    hair_color: '#475569',
    skin_tone: '#FAF5E6',
    shirt_color: '#93C5FD',
    shirt_style: 'suit_tie',
    pants_color: '#111827',
    glasses: true,
    accessory: 'name_badge',
    personality: 'Smug corporate manager who hides behind fine print',
  },
  {
    id: 'char_claire',
    name: 'Claire',
    role: 'Regional Manager / Friend (Brunette in Rose Dress)',
    voice_id: 'en-US-AriaNeural',
    hair_style: 'wavy_long',
    hair_color: '#6B3E26',
    skin_tone: '#FAF5E6',
    shirt_color: '#F4A6C1',
    shirt_style: 'dress',
    pants_color: '#111827',
    glasses: false,
    accessory: 'none',
    personality: 'Direct, logical, pulls security footage immediately',
  },
  {
    id: 'char_devon',
    name: 'Devon',
    role: 'Roommate / Tech Friend (Relatable Casual Hoodie)',
    voice_id: 'en-US-BrianMultilingualNeural',
    hair_style: 'curly_fade',
    hair_color: '#27272A',
    skin_tone: '#E6B89C',
    shirt_color: '#34D399',
    shirt_style: 'hoodie',
    pants_color: '#111827',
    glasses: false,
    accessory: 'cap',
    personality: 'Loyal, quick-witted, always has timestamped video proof',
  },
];

export function ensureRegistryCharacters(seriesId: string): CharacterAppearance[] {
  const db = getDb();
  const existingRows = db
    .prepare(`SELECT * FROM characters WHERE series_id = ? ORDER BY created_at ASC`)
    .all(seriesId) as Array<Omit<CharacterAppearance, 'glasses'> & { glasses: number }>;

  if (existingRows.length > 0) {
    return existingRows.map((r) => ({ ...r, glasses: Boolean(r.glasses) }));
  }

  // Only fall back to default preset cast if no series-specific cast exists yet,
  // scoping IDs by seriesId when needed so primary keys never collide across series.
  const insert = db.prepare(`
    INSERT OR IGNORE INTO characters (
      id, series_id, name, role, voice_id, hair_style, hair_color,
      skin_tone, shirt_color, pants_color, glasses, accessory, personality
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const ch of CORE_CHARACTER_PRESETS) {
    const idExists = db
      .prepare(`SELECT series_id FROM characters WHERE id = ?`)
      .get(ch.id) as { series_id: string | null } | undefined;
    const scopedId = idExists && idExists.series_id !== seriesId ? `${seriesId}_${ch.id}` : ch.id;
    insert.run(
      scopedId,
      seriesId,
      ch.name,
      ch.role,
      ch.voice_id,
      ch.hair_style,
      ch.hair_color,
      ch.skin_tone,
      ch.shirt_color,
      ch.pants_color,
      ch.glasses ? 1 : 0,
      ch.accessory,
      ch.personality ?? ''
    );
  }

  const rows = db
    .prepare(`SELECT * FROM characters WHERE series_id = ? ORDER BY created_at ASC`)
    .all(seriesId) as Array<Omit<CharacterAppearance, 'glasses'> & { glasses: number }>;

  return rows.map((r) => ({ ...r, glasses: Boolean(r.glasses) }));
}

function getSeriesContext(episodeId: string, seedCharactersIfMissing = true) {
  const db = getDb();
  const episode = db.prepare(`SELECT * FROM episodes WHERE id = ?`).get(episodeId) as
    | {
        id: string;
        series_id: string;
        part_number: number;
        title: string;
        hook: string;
        pov_header: string;
        cliffhanger: string;
        prior_summary: string;
        is_final_part: number;
        script_json: string | null;
        metadata_json: string | null;
        revision_count: number;
      }
    | undefined;

  if (!episode) {
    throw new Error(`Episode "${episodeId}" not found.`);
  }

  const series = db.prepare(`SELECT * FROM series WHERE id = ?`).get(episode.series_id) as {
    id: string;
    title: string;
    premise: string;
    genre: string;
    target_audience: string;
    story_scope?: 'short_twist' | 'medium_drama' | 'epic_saga' | null;
    estimated_parts?: number | null;
  };

  const priorEpisodes = db
    .prepare(
      `SELECT part_number, title, hook, cliffhanger, prior_summary FROM episodes WHERE series_id = ? AND part_number < ? ORDER BY part_number ASC`
    )
    .all(episode.series_id, episode.part_number) as Array<{
    part_number: number;
    title: string;
    hook: string;
    cliffhanger: string;
    prior_summary: string;
  }>;

  let characters: CharacterAppearance[];
  if (seedCharactersIfMissing) {
    characters = ensureRegistryCharacters(episode.series_id);
  } else {
    const existingRows = db
      .prepare(`SELECT * FROM characters WHERE series_id = ? ORDER BY created_at ASC`)
      .all(episode.series_id) as Array<Omit<CharacterAppearance, 'glasses'> & { glasses: number }>;
    characters = existingRows.map((r) => ({ ...r, glasses: Boolean(r.glasses) }));
  }

  const lessons = db
    .prepare(
      `SELECT source, category, pattern_type, feedback_note, rule_summary FROM lessons WHERE series_id = ? OR series_id IS NULL ORDER BY created_at DESC LIMIT 10`
    )
    .all(episode.series_id) as Array<{
    source: string;
    category: string;
    pattern_type: string;
    feedback_note: string;
    rule_summary: string;
  }>;

  const directingJob = db
    .prepare(
      `SELECT id, attempt, payload_json FROM jobs WHERE episode_id = ? AND node_id = 'script_directing' ORDER BY attempt DESC LIMIT 1`
    )
    .get(episodeId) as { id: string; attempt: number; payload_json: string | null } | undefined;

  return { episode, series, priorEpisodes, characters, lessons, directingJob };
}

function pickEnum<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  if (typeof val === 'string') {
    const match = allowed.find((item) => item === val.trim());
    if (match) return match;
  }
  return fallback;
}

function normalizeCharacterName(raw: string, characters: CharacterAppearance[]): string {
  const needle = raw.trim().toLowerCase();
  const found = characters.find(
    (c) => c.name.toLowerCase() === needle || c.id.toLowerCase() === needle
  );
  return found ? found.name : characters[0]?.name || 'Maya';
}

function normalizeDirectorScenes(
  rawScenes: unknown,
  characters: CharacterAppearance[]
): DirectorScene[] {
  if (!Array.isArray(rawScenes) || rawScenes.length === 0) {
    throw new Error('LLM output contained no scenes array.');
  }

  return rawScenes.slice(0, 16).map((item, idx) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const speaker = normalizeCharacterName(
      typeof obj.active_speaker === 'string' ? obj.active_speaker : 'Maya',
      characters
    );

    const rawPresent = Array.isArray(obj.characters_present)
      ? obj.characters_present.filter((x): x is string => typeof x === 'string')
      : [speaker];
    const presentSet = new Set<string>(
      rawPresent.map((n) => normalizeCharacterName(n, characters))
    );
    presentSet.add(speaker);
    if (presentSet.size === 1 && characters.length > 1) {
      const second = characters.find((c) => c.name !== speaker);
      if (second) presentSet.add(second.name);
    }

    const isReactionBeat = Boolean(obj.is_reaction_beat);
    const rawDialogue = typeof obj.dialogue === 'string' ? obj.dialogue.trim() : '';
    const dialogue = isReactionBeat
      ? ''
      : rawDialogue.length > 0
        ? rawDialogue
        : 'Wait until you see what is actually on this paper.';

    const durationMs =
      typeof obj.duration_ms === 'number' && Number.isFinite(obj.duration_ms)
        ? Math.max(650, Math.min(2200, Math.round(obj.duration_ms)))
        : undefined;

    let normalizedCallout: SceneCallout | undefined;
    if (obj.callout && typeof obj.callout === 'object') {
      const c = obj.callout as Record<string, unknown>;
      const cTitle = typeof c.title === 'string' ? c.title.trim().slice(0, 32) : '';
      const cBody = typeof c.body === 'string' ? c.body.trim().slice(0, 72) : '';
      if (cTitle && cBody) {
        normalizedCallout = {
          type: pickEnum(c.type, VALID_CALLOUT_TYPES, 'text_message'),
          title: cTitle,
          body: cBody,
          badge: typeof c.badge === 'string' && c.badge.trim() ? c.badge.trim().slice(0, 14) : undefined,
        };
      }
    }

    const background = pickEnum(obj.background, VALID_BACKGROUNDS, 'reception_counter');
    const charactersPresent = Array.from(presentSet).slice(0, 4);
    let cameraShot = pickEnum(
      obj.camera_shot,
      VALID_CAMERAS,
      idx === 0 ? 'wide' : 'closeup_speaker'
    );
    if (cameraShot === 'closeup_listener' && charactersPresent.length < 2) {
      cameraShot = 'closeup_speaker';
    }

    const action = pickEnum(obj.action, VALID_ACTIONS, 'idle');
    let prop = pickEnum(obj.prop, VALID_PROPS, 'none');

    // Spatial alignment guardrails: never leave typing hands floating in empty air or phone actions without phone
    const isDeskBackground =
      background === 'office_desk' ||
      background === 'reception_counter' ||
      background === 'retail_counter' ||
      background === 'courtroom_desk' ||
      background === 'coffee_shop' ||
      background === 'apartment_kitchen';

    if (action === 'typing') {
      if (isDeskBackground) {
        prop = prop === 'laptop' ? 'laptop' : 'none';
      } else if (prop === 'none') {
        prop = 'laptop';
      }
    } else if (action === 'talk_on_phone' || action === 'phone_ring' || action === 'check_phone') {
      prop = 'phone';
    } else if (action === 'hold_receipt' && prop === 'none') {
      prop = 'check_receipt';
    } else if (action === 'show_evidence' && prop === 'none') {
      prop = 'camera_tablet';
    }

    return {
      scene_id: `sc_${String(idx + 1).padStart(2, '0')}`,
      background,
      characters_present: charactersPresent,
      active_speaker: speaker,
      camera_shot: cameraShot,
      dialogue,
      emotion: pickEnum(obj.emotion, VALID_EMOTIONS, 'skeptical'),
      action,
      prop,
      prop_label: typeof obj.prop_label === 'string' ? obj.prop_label.trim().slice(0, 10) : undefined,
      callout: normalizedCallout,
      pacing_notes:
        typeof obj.pacing_notes === 'string' && obj.pacing_notes.trim().length > 0
          ? obj.pacing_notes.trim()
          : 'Snappy 0.2s shot-reverse-shot cut',
      sfx: pickEnum(obj.sfx, VALID_SFX, 'none'),
      is_reaction_beat: isReactionBeat || undefined,
      duration_ms: durationMs,
    };
  });
}

export async function runResearchAndIdea(episodeId: string): Promise<{
  title: string;
  hook: string;
  povHeader: string;
  cliffhanger: string;
  isFinalPart: boolean;
  summary: string;
}> {
  const db = getDb();
  const initialEpisodeRow = db
    .prepare(`SELECT series_id, part_number FROM episodes WHERE id = ?`)
    .get(episodeId) as { series_id: string; part_number: number } | undefined;
  const shouldSeedDefaultCast =
    !initialEpisodeRow ||
    initialEpisodeRow.series_id === 'series_landlord_deposit' ||
    initialEpisodeRow.part_number > 1;
  const { episode, series, priorEpisodes, characters, lessons } = getSeriesContext(
    episodeId,
    shouldSeedDefaultCast
  );

  logger.log(
    'research_idea',
    `Generating USA story continuity & Part ${episode.part_number} concept for "${series.title}"...`,
    'info',
    episodeId
  );

  await syncYouTubeChannelVideos(false).catch(() => {});
  const ytGuardContext = getYouTubeDuplicateGuardPromptContext();

  const isAutoSeriesSeed = series.premise === 'AUTO_GENERATE_NEXT_US_DRAMA';
  const existingSeriesTitles = isAutoSeriesSeed
    ? (
        db
          .prepare(`SELECT title FROM series WHERE id != ? ORDER BY created_at DESC LIMIT 20`)
          .all(series.id) as Array<{ title: string }>
      ).map((r) => r.title)
    : [];

  const systemPrompt = `You are an elite viral USA YouTube Shorts & Reels story producer crafting ultra-addictive multi-part 2D drama series.
Your #1 job: make Part 1's opening 2 SECONDS impossible to scroll past, scale the number of parts naturally to the story's depth (NO fixed part count!), and make the ENDING of every non-final part leave viewers DESPERATE to watch the next part!

WHAT MAKES A STORY ADDICTIVE & BINGE-WORTHY:
1. ZERO DUPLICATES WITH YOUTUBE CHANNEL: Inspect already_uploaded_on_youtube carefully! NEVER reuse ANY story, plot, or dollar figure already uploaded on the channel or in previous_series_titles.
2. DYNAMIC STORY-DRIVEN PART COUNT (NO FIXED LIMIT):
   - Let the plot dictate the episode count organically:
     * "short_twist" (2-3 parts): tight, fast-paced confrontation or neighbor/service scam where proof hits quickly.
     * "medium_drama" (4-5 parts): layered betrayal with double-crosses, allies, and escalating receipts.
     * "epic_saga" (6-9+ parts): deep workplace/HOA/courtroom/family conspiracy with multiple suspects, witnesses, and surprise turns.
   - If a story naturally resolves right now, set is_final_part: true (never pad filler!). If big unanswered twists or suspects remain, set is_final_part: false and keep escalating (even Part 4, 5, 6, 7+ is welcome when earned!).
3. EXPLOSIVE 2-SECOND HOOK: Never start with greeting fluff ("Hi", "Hey guys", "So last week..."). Drop straight into mid-shock betrayal, an outrageous accusation, a live caught-on-camera moment, a sudden lock-out/tow/chargeback, or a shocking confession in the VERY FIRST sentence!
4. RELATABLE HIGH-STAKES USA CONFLICT: Pick juicy stories with clear villains, secret evidence, and real consequences (wrongful $1,850 HOA tow trap, wedding dress refund scam, boss stealing a $12,000 bonus, roommate swapping luxury packages, dealership hidden GPS tracker, stolen inheritance safe, coffee-shop VIP chargeback fraud, neighbor cutting down a $9,000 fence).
5. DYNAMIC CAST SIZE (UP TO 10 CHARACTERS): Create as many distinct characters as this story genuinely needs (from 3 up to 10 characters — e.g. protagonist, antagonist, witnesses, boss, attorney, officer, clerk, neighbor, delivery driver, family member). Give each unique US names, roles, distinct hair/clothing, and personalities! Also on Part 2+, if new characters enter the story, you may return "new_characters" to add them!
6. ADDICTIVE CLIFFHANGER ENGINE ("WAIT FOR PART N+1" URGENCY):
   - Every non-final part MUST end at the exact second a bombshell drops (e.g. Ring doorbell plays the villain's voice, bank trace reveals whose account got the transfer, judge enters with the unsealed envelope, hidden mic starts playing live over the PA speaker) — NOT a polite wrap-up!
7. PART & FINAL PART NAMING: Title MUST clearly start with "Part ${episode.part_number}: ...". When is_final_part is true, end the title with "(Final Part)"!

Return ONLY valid JSON with keys:
${isAutoSeriesSeed ? '- series_title (string, punchy 4-8 word USA drama title completely unique vs previous_series_titles AND already_uploaded_on_youtube)\n- series_premise (string, 2-sentence high-stakes conflict premise)\n' : ''}- story_scope ("short_twist" | "medium_drama" | "epic_saga")
- estimated_parts (integer 2 to 10 matching how many parts this specific plot genuinely needs — adjust up or down naturally on Part 2+ if twists expand or wrap up)
${episode.part_number === 1 && series.id !== 'series_landlord_deposit' ? `- cast (array of 4 to 10 story-fitted characters tailored to this exact plot: { name, role, gender: "female"|"male", hair_style: "bob_cut"|"ponytail"|"bun"|"wavy_long"|"slick_part"|"curly_fade", hair_color: hex, skin_tone: hex, shirt_color: hex, shirt_style: "dress"|"blazer"|"cardigan"|"suit_tie"|"hoodie"|"casual", glasses: boolean, accessory: "name_badge"|"coffee_cup"|"cap"|"none", personality: string })\n` : '- new_characters (optional array of 0 to 4 newly introduced characters if Part 2+ needs extra faces, same object schema)\n'}- title (string, "Part ${episode.part_number}: <5-9 word high-curiosity title>" + " (Final Part)" if is_final_part is true)
- hook (string, explosive 0-2s opening line under 18 words with immediate shock/stakes)
- pov_header (string, crisp relatable US "POV: ..." banner under 68 chars)
- cliffhanger (string, jaw-dropping unanswered twist/bombshell if is_final_part is false, or satisfying karma justice payoff if true)
- prior_summary (string, crisp 1-sentence recap of earlier parts or "" for Part 1)
- is_final_part (boolean)`;

  const userPromptPayload = {
    series,
    previous_series_titles: existingSeriesTitles,
    already_uploaded_on_youtube: ytGuardContext,
    part_number: episode.part_number,
    existing_title: episode.title,
    prior_episodes: priorEpisodes,
    previous_cliffhanger:
      priorEpisodes.length > 0 ? priorEpisodes[priorEpisodes.length - 1].cliffhanger : null,
    recurring_characters: characters.map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      personality: c.personality,
    })),
    lessons_learned: lessons.map((l) => l.rule_summary),
  };

  type RawCastMember = {
    name?: string;
    role?: string;
    gender?: string;
    hair_style?: string;
    hair_color?: string;
    skin_tone?: string;
    shirt_color?: string;
    shirt_style?: string;
    glasses?: boolean;
    accessory?: string;
    personality?: string;
  };

  type ResearchLlmResponse = {
    series_title?: string;
    series_premise?: string;
    story_scope?: 'short_twist' | 'medium_drama' | 'epic_saga';
    estimated_parts?: number;
    cast?: RawCastMember[];
    new_characters?: RawCastMember[];
    title?: string;
    hook?: string;
    pov_header?: string;
    cliffhanger?: string;
    prior_summary?: string;
    is_final_part?: boolean;
  };

  let { data, provider, model } = await callJsonLlm<ResearchLlmResponse>({
    systemPrompt,
    userPrompt: JSON.stringify(userPromptPayload),
    temperature: 0.82,
    nodeId: 'research_idea',
    episodeId,
  });

  if (isAutoSeriesSeed && data.series_title) {
    const overlap = findYouTubeStoryOverlap({
      title: data.series_title,
      premise: data.series_premise,
      hook: data.hook,
    });
    if (overlap.matched) {
      logger.log(
        'research_idea',
        `Rejected duplicate story "${data.series_title}" (${overlap.reason}) — requesting a fresh story...`,
        'warn',
        episodeId
      );
      const retry = await callJsonLlm<ResearchLlmResponse>({
        systemPrompt,
        userPrompt: JSON.stringify({
          ...userPromptPayload,
          REJECTED_CANDIDATE: data.series_title,
          REJECTION_REASON: `${overlap.reason}. You MUST invent a completely different US conflict, setting, and dollar amount that is NOT on YouTube!`,
        }),
        temperature: 0.92,
        nodeId: 'research_idea',
        episodeId,
      });
      data = retry.data;
      provider = retry.provider;
      model = retry.model;
    }
  }

  const validScopes = ['short_twist', 'medium_drama', 'epic_saga'] as const;
  const resolvedScope = validScopes.includes(data.story_scope as (typeof validScopes)[number])
    ? (data.story_scope as (typeof validScopes)[number])
    : series.story_scope || 'medium_drama';
  const rawEstimated =
    typeof data.estimated_parts === 'number' && Number.isFinite(data.estimated_parts)
      ? Math.max(episode.part_number, Math.min(12, Math.round(data.estimated_parts)))
      : series.estimated_parts || (resolvedScope === 'short_twist' ? 2 : resolvedScope === 'epic_saga' ? 6 : 4);

  if (isAutoSeriesSeed) {
    const newSeriesTitle =
      data.series_title?.trim() || 'The HOA Driveway Tow Trap';
    const newSeriesPremise =
      data.series_premise?.trim() ||
      'A petty HOA president tows a nurse’s car from her own driveway overnight until her Ring doorbell catches the kickback scheme.';
    db.prepare(
      `UPDATE series SET title = ?, premise = ?, story_scope = ?, estimated_parts = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(newSeriesTitle, newSeriesPremise, resolvedScope, rawEstimated, series.id);
  } else {
    db.prepare(
      `UPDATE series SET story_scope = COALESCE(?, story_scope), estimated_parts = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(resolvedScope, rawEstimated, series.id);
  }

  const insertCastMembers = (castItems: RawCastMember[], replaceExisting: boolean) => {
    const femaleVoices = [
      'en-US-AvaMultilingualNeural',
      'en-US-JennyNeural',
      'en-US-AriaNeural',
      'en-US-EmmaMultilingualNeural',
      'en-US-MichelleNeural',
    ];
    const maleVoices = [
      'en-US-AndrewMultilingualNeural',
      'en-US-GuyNeural',
      'en-US-BrianMultilingualNeural',
      'en-US-SteffanNeural',
      'en-US-EricNeural',
    ];
    const allowedHair = ['bob_cut', 'ponytail', 'bun', 'wavy_long', 'slick_part', 'curly_fade'];
    const allowedShirtStyles = ['dress', 'blazer', 'cardigan', 'suit_tie', 'hoodie', 'casual'];
    let fIdx = characters.length;
    let mIdx = characters.length;

    db.transaction(() => {
      if (replaceExisting) {
        db.prepare(`DELETE FROM characters WHERE series_id = ?`).run(series.id);
        fIdx = 0;
        mIdx = 0;
      }
      const insertChar = db.prepare(`
        INSERT OR IGNORE INTO characters (
          id, series_id, name, role, voice_id, hair_style, hair_color,
          skin_tone, shirt_color, shirt_style, pants_color, glasses, accessory, personality
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const rawChar of castItems.slice(0, 10)) {
        const cleanName = (rawChar.name || '').trim().split(/\s+/)[0] || `Cast${fIdx + mIdx + 1}`;
        const slug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') || `cast${fIdx + mIdx + 1}`;
        const isFemale = (rawChar.gender || '').toLowerCase() === 'female';
        const voiceId = isFemale
          ? femaleVoices[fIdx++ % femaleVoices.length]
          : maleVoices[mIdx++ % maleVoices.length];
        const hairStyle = allowedHair.includes(rawChar.hair_style || '')
          ? rawChar.hair_style!
          : isFemale
            ? 'bob_cut'
            : 'slick_part';
        const shirtStyle = allowedShirtStyles.includes(rawChar.shirt_style || '')
          ? rawChar.shirt_style!
          : isFemale
            ? 'dress'
            : 'casual';
        insertChar.run(
          `${series.id}_${slug}`,
          series.id,
          cleanName,
          (rawChar.role || 'Story Character').trim(),
          voiceId,
          hairStyle,
          /^#[0-9a-fA-F]{6}$/.test(rawChar.hair_color || '')
            ? rawChar.hair_color!
            : isFemale
              ? '#6B3E26'
              : '#374151',
          /^#[0-9a-fA-F]{6}$/.test(rawChar.skin_tone || '') ? rawChar.skin_tone! : '#FAF5E6',
          /^#[0-9a-fA-F]{6}$/.test(rawChar.shirt_color || '') ? rawChar.shirt_color! : '#93C5FD',
          shirtStyle,
          '#111827',
          rawChar.glasses ? 1 : 0,
          rawChar.accessory || 'none',
          (rawChar.personality || '').trim()
        );
      }
    })();
  };

  if (
    episode.part_number === 1 &&
    series.id !== 'series_landlord_deposit' &&
    Array.isArray(data.cast) &&
    data.cast.length >= 2
  ) {
    insertCastMembers(data.cast, true);
  } else if (Array.isArray(data.new_characters) && data.new_characters.length > 0) {
    insertCastMembers(data.new_characters, false);
  }

  // Let story depth dictate the final part organically (multi-part arcs start open in Part 1 unless estimated_parts === 1)
  const isFinalPart =
    episode.part_number === 1 ? rawEstimated === 1 && Boolean(data.is_final_part) : Boolean(data.is_final_part);
  if (isFinalPart) {
    db.prepare(`UPDATE series SET estimated_parts = ? WHERE id = ?`).run(episode.part_number, series.id);
  }
  const rawTitle = data.title?.trim() || episode.title || 'Caught On Camera';
  const strippedTitle = rawTitle
    .replace(/^Part\s*\d+\s*:\s*/i, '')
    .replace(/\((?:Final|Last)\s*Part\)/gi, '')
    .trim() || 'Caught On Camera';
  const title = isFinalPart
    ? `Part ${episode.part_number}: ${strippedTitle} (Final Part)`
    : `Part ${episode.part_number}: ${strippedTitle}`;
  const hook =
    data.hook?.trim() ||
    episode.hook ||
    'Why is there a tow truck hooking my car in my own driveway at 6 a.m.?!';
  const povHeader =
    data.pov_header?.trim() ||
    episode.pov_header ||
    'POV: your HOA booted your car right before you pulled the porch cam';
  const cliffhanger = isFinalPart
    ? data.cliffhanger?.trim() || 'And that is how one timestamped video reversed the entire scheme.'
    : data.cliffhanger?.trim() ||
      'Wait until you hear whose voice was recorded on the 2 a.m. porch camera...';
  const priorSummary =
    typeof data.prior_summary === 'string' && data.prior_summary.trim().length > 0
      ? data.prior_summary.trim()
      : episode.prior_summary;

  db.prepare(`
    UPDATE episodes
    SET title = ?,
        hook = ?,
        pov_header = ?,
        cliffhanger = ?,
        prior_summary = ?,
        is_final_part = ?,
        status = 'scripting',
        updated_at = datetime('now')
    WHERE id = ?
  `).run(title, hook, povHeader, cliffhanger, priorSummary, isFinalPart ? 1 : 0, episodeId);

  const summary = `Concept ready via ${provider} (${model}): "${title}"`;
  db.prepare(`
    UPDATE jobs
    SET status = 'completed',
        started_at = COALESCE(started_at, datetime('now')),
        finished_at = datetime('now'),
        result_json = ?
    WHERE episode_id = ? AND node_id = 'research_idea'
  `).run(JSON.stringify({ summary }), episodeId);

  logger.log('research_idea', summary, 'success', episodeId, null, { refresh: true });

  return { title, hook, povHeader, cliffhanger, isFinalPart, summary };
}

export async function runScriptAndDirecting(episodeId: string): Promise<{
  scenes: DirectorScene[];
  optimizationPass: boolean;
  summary: string;
}> {
  const db = getDb();
  const { episode, series, priorEpisodes, characters, lessons, directingJob } =
    getSeriesContext(episodeId);

  let payload: { optimizationPass?: boolean; preserveScript?: boolean; feedback?: string } = {};
  if (directingJob?.payload_json) {
    try {
      payload = JSON.parse(directingJob.payload_json) as typeof payload;
    } catch {
      payload = {};
    }
  }

  const existingScript = episode.script_json
    ? (JSON.parse(episode.script_json) as DirectorScene[])
    : null;
  const isOptimizationPass = Boolean(
    payload.optimizationPass && payload.preserveScript && existingScript && existingScript.length > 0
  );

  logger.log(
    'script_directing',
    isOptimizationPass
      ? `Running directing & performance optimization pass on existing Part ${episode.part_number} script...`
      : `Generating Scene-by-Scene Director JSON for Part ${episode.part_number}...`,
    'info',
    episodeId
  );

  const systemPrompt = `You are a viral 2D animated YouTube Shorts / Instagram Reels Director crafting ultra-dynamic, binge-worthy US English drama (10 to 14 rapid beats, 28-45 seconds total).

STORY & RETENTION MANDATES:
1. SCROLL-STOPPING 0-2s HOOK: Scene 1 MUST deliver the episode's conflict immediately (no "Hi" or small talk!) with strong emotion, tight framing or dramatic wide confrontation, and instant stakes.
2. ESCALATION + IRRESISTIBLE PART-NEXT CLIFFHANGER: Build tension beat-by-beat using twists and receipts. On non-final parts (is_final_part: false), the LAST 2 scenes MUST drop the episode's cliffhanger bombshell right as someone gets caught or reveals shocking proof, ending with 'vine_boom' or 'notification_ping' so viewers immediately crave the next part! If is_final_part is true, deliver full karma justice.
3. AVOID PROP FATIGUE: Do NOT repeat "folder in hand / phone in hand" across every scene! Use pure-acting poses ('arms_crossed', 'lean_in', 'facepalm', 'step_back', 'hand_on_chin', 'point', 'shrug', 'typing', 'check_phone', 'show_evidence') and pick story-specific props from ${JSON.stringify(VALID_PROPS)}.
4. DYNAMIC CALLOUT GRAPHICS: On 2 to 4 key reveal beats, attach an optional "callout" card ({ type: "text_message"|"bank_alert"|"security_cam"|"document_stamp"|"calendar_badge", title, body, badge? }) so evidence pops onto screen cleanly.
5. MULTI-CHARACTER CASTING: Use as many characters from the provided cast as fit the scene (1-4 characters per scene, and feel free to rotate through all available cast members across scenes!).
6. STORY-MATCHED ENVIRONMENTS & RAPID CUTS: Alternate 'wide', 'closeup_speaker', 'closeup_listener', and 'medium' on EVERY turn across ${JSON.stringify(VALID_BACKGROUNDS)}, plus 1-2 short silent reaction beats ('is_reaction_beat: true', 'dialogue: ""', 'duration_ms: 950') with crisp SFX.

Return ONLY valid JSON: { "scenes": [ ... ] }.
Every scene MUST have ALL of these fields using ONLY allowed enum values:
- scene_id: "sc_01", "sc_02", ...
- background: one of ${JSON.stringify(VALID_BACKGROUNDS)}
- characters_present: array of 1-4 character names from ${JSON.stringify(characters.map((c) => c.name))}
- active_speaker: single character name from characters_present
- camera_shot: one of ${JSON.stringify(['wide', 'medium', 'closeup_speaker', 'closeup_listener'])}
- dialogue: natural spoken US English line (5-15 words), OR "" when is_reaction_beat is true
- emotion: one of ${JSON.stringify(VALID_EMOTIONS)}
- action: one of ${JSON.stringify(VALID_ACTIONS)}
- prop: one of ${JSON.stringify(VALID_PROPS)}
- prop_label: optional short 2-8 char label when prop is shown (e.g. "TOWED", "CAM 02", "PAID")
- callout: optional { "type": "text_message"|"bank_alert"|"security_cam"|"document_stamp"|"calendar_badge", "title": string, "body": string, "badge"?: string }
- is_reaction_beat: optional boolean (true only for 0.8s-1.2s silent foley/reaction beat)
- duration_ms: optional integer 800-1300 (only when is_reaction_beat is true)
- pacing_notes: brief timing/cut note
- sfx: one of ${JSON.stringify(VALID_SFX)}`;

  const userPrompt = isOptimizationPass
    ? JSON.stringify({
        mode: 'OPTIMIZATION_PASS_PRESERVE_STORY',
        instruction:
          'Keep the SAME core script and plot beats, but strengthen the 3-second hook, camera_shot pacing (more dynamic closeup_speaker / phone_split_cut), emotions, actions, and SFX based on human feedback and lessons.',
        revision_version: `v${episode.revision_count + 1}`,
        human_feedback: payload.feedback || null,
        existing_script: existingScript,
        lessons: lessons.map((l) => l.rule_summary),
      })
    : JSON.stringify({
        mode: 'GENERATE_DIRECTOR_SCRIPT',
        series,
        episode: {
          part_number: episode.part_number,
          title: episode.title,
          hook: episode.hook,
          pov_header: episode.pov_header,
          cliffhanger: episode.cliffhanger,
          prior_summary: episode.prior_summary,
          is_final_part: Boolean(episode.is_final_part),
        },
        prior_episodes: priorEpisodes,
        characters: characters.map((c) => ({
          id: c.id,
          name: c.name,
          role: c.role,
          personality: c.personality,
        })),
        lessons: lessons.map((l) => l.rule_summary),
      });

  const { data, provider, model } = await callJsonLlm<{ scenes?: unknown[] }>({
    systemPrompt,
    userPrompt,
    temperature: isOptimizationPass ? 0.45 : 0.7,
    nodeId: 'script_directing',
    episodeId,
  });

  const scenes = normalizeDirectorScenes(data.scenes, characters);

  db.prepare(`
    UPDATE episodes
    SET script_json = ?,
        status = 'voicing',
        updated_at = datetime('now')
    WHERE id = ?
  `).run(JSON.stringify(scenes), episodeId);

  const revVersion = `v${episode.revision_count + 1}`;
  const improvementNote = isOptimizationPass
    ? payload.feedback?.trim() || 'Strengthened 3s hook, camera cuts, emotions, and SFX pacing'
    : null;

  const summary = isOptimizationPass
    ? `Optimized (${revVersion}) ${scenes.length} Director JSON scenes via ${provider} (${model}) — ${improvementNote}`
    : `Generated (${revVersion}) ${scenes.length} Director JSON scenes via ${provider} (${model}).`;
  db.prepare(`
    UPDATE jobs
    SET status = 'completed',
        started_at = COALESCE(started_at, datetime('now')),
        finished_at = datetime('now'),
        result_json = ?
    WHERE id = ?
  `).run(
    JSON.stringify({ summary, revisionVersion: revVersion, improvementNote }),
    directingJob?.id ?? `job_${episodeId}_script_directing_1`
  );

  logger.log('script_directing', summary, 'success', episodeId, null, { refresh: true });

  return { scenes, optimizationPass: isOptimizationPass, summary };
}

export async function runTitleAndDescription(episodeId: string): Promise<{
  metadata: EpisodeMetadata;
  summary: string;
}> {
  const db = getDb();
  const { episode, series, lessons } = getSeriesContext(episodeId);

  logger.log(
    'title_description',
    `Generating viral US Shorts Title, Description & Tags for Part ${episode.part_number}...`,
    'info',
    episodeId
  );

  const scenes = episode.script_json ? (JSON.parse(episode.script_json) as DirectorScene[]) : [];

  const systemPrompt = `You are a YouTube Shorts VidIQ & USA SEO growth strategist.
Target a 100/100 SEO Score across Title, Description, Tags, and Hashtags:
1. title: 45-88 chars, high-curiosity hook with stakes/action words ("Caught", "Exposed", "$", "?", etc.), MUST include "Part ${episode.part_number}"${episode.is_final_part ? ' and "(Final Part)"' : ''}, and end with "#Shorts".
2. description: 220-600 chars — opening hook in the first 120 chars, suspenseful story summary blending primary search keywords, explicit "${episode.is_final_part ? 'Watch the Final Part karma payoff!' : `Follow & subscribe for Part ${episode.part_number + 1}!`}" CTA, and 4-6 hashtags at the bottom.
3. comment_hook: short 1-sentence debate/opinion question for US viewers to spark comments (e.g. "Would you have called the police or waited for the judge?").
4. hashtags: 4-6 clean hashtags starting with #Shorts.
5. tags: 12-16 high-intent multi-word US YouTube Shorts search tags (320-450 total chars, mix of story-specific phrases + broad viral storytime keywords).
Return ONLY valid JSON: { title, description, comment_hook, hashtags, tags }.`;

  const dialoguePreview = scenes.map((s) => `${s.active_speaker}: ${s.dialogue}`);
  const userPrompt = JSON.stringify({
    series_title: series.title,
    part_number: episode.part_number,
    is_final_part: Boolean(episode.is_final_part),
    episode_title: episode.title,
    hook: episode.hook,
    pov_header: episode.pov_header,
    cliffhanger: episode.cliffhanger,
    dialogue_preview: dialoguePreview,
    lessons: lessons.map((l) => l.rule_summary),
  });

  const { data, provider, model } = await callJsonLlm<Partial<EpisodeMetadata>>({
    systemPrompt,
    userPrompt,
    temperature: 0.65,
    nodeId: 'title_description',
    episodeId,
  });

  const metadata = optimizeShortsMetadata(data, {
    seriesTitle: series.title,
    episodeTitle: episode.title,
    partNumber: episode.part_number,
    isFinalPart: Boolean(episode.is_final_part),
    hook: episode.hook,
    povHeader: episode.pov_header,
    cliffhanger: episode.cliffhanger,
    commentHook: data.comment_hook,
    dialoguePreview,
  });

  db.prepare(`
    UPDATE episodes
    SET metadata_json = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(JSON.stringify(metadata), episodeId);

  const seoScore = metadata.seo?.overall ?? 100;
  const summary = `Generated VidIQ ${seoScore}/100 SEO via ${provider} (${model}): "${metadata.title}"`;
  db.prepare(`
    UPDATE jobs
    SET status = 'completed',
        started_at = COALESCE(started_at, datetime('now')),
        finished_at = datetime('now'),
        result_json = ?
    WHERE episode_id = ? AND node_id = 'title_description'
  `).run(JSON.stringify({ summary, seo: metadata.seo }), episodeId);

  logger.log('title_description', summary, 'success', episodeId, null, { refresh: true });

  return { metadata, summary };
}

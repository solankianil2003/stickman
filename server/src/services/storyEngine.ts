import type {
  BackgroundId,
  CameraShot,
  CharacterAction,
  CharacterAppearance,
  CharacterEmotion,
  DirectorScene,
  EpisodeMetadata,
  PropId,
  SfxId,
} from '@stickman/shared';
import { getDb } from '../db/index.js';
import { callJsonLlm } from './llmClient.js';
import { logger } from './logger.js';

const VALID_BACKGROUNDS: BackgroundId[] = [
  'office_desk',
  'living_room_sofa',
  'reception_counter',
  'hallway',
];
const VALID_CAMERAS: CameraShot[] = ['wide', 'medium', 'closeup_speaker', 'phone_split_cut'];
const VALID_EMOTIONS: CharacterEmotion[] = [
  'neutral',
  'annoyed',
  'shocked',
  'smug',
  'worried',
  'angry',
];
const VALID_ACTIONS: CharacterAction[] = [
  'idle',
  'talk_on_phone',
  'hold_receipt',
  'point',
  'shrug',
  'walk_in',
  'nod',
];
const VALID_PROPS: PropId[] = ['none', 'phone', 'check_receipt', 'coffee', 'folder'];
const VALID_SFX: SfxId[] = ['none', 'phone_ring', 'pop', 'vine_boom', 'whoosh'];

const CORE_CHARACTER_PRESETS: Array<Omit<CharacterAppearance, 'shirt_style' | 'glasses_style'>> = [
  {
    id: 'char_maya',
    name: 'Maya',
    role: 'Protagonist (Blonde Woman in Blue Blazer)',
    voice_id: 'en-US-JennyNeural',
    hair_style: 'bob_cut',
    hair_color: '#F3E38B',
    skin_tone: '#FAF6E8',
    shirt_color: '#60A5FA',
    pants_color: '#1E293B',
    glasses: false,
    accessory: 'name_badge',
    personality: 'Sharp, prepared, calm until pushed too far',
  },
  {
    id: 'char_evelyn',
    name: 'Evelyn',
    role: 'Neighbor / Witness (Grey-Haired Woman with Glasses & Cardigan)',
    voice_id: 'en-US-AriaNeural',
    hair_style: 'bob_cut',
    hair_color: '#D1D5DB',
    skin_tone: '#FAF6E8',
    shirt_color: '#A7F3D0',
    pants_color: '#1E293B',
    glasses: true,
    accessory: 'coffee_cup',
    personality: 'Observant, warm, secretly keeps receipts on everyone',
  },
  {
    id: 'char_greg',
    name: 'Greg',
    role: 'Property Manager / Boss (Suit Man with Glasses)',
    voice_id: 'en-US-GuyNeural',
    hair_style: 'slick_part',
    hair_color: '#4B5563',
    skin_tone: '#FAF6E8',
    shirt_color: '#334155',
    pants_color: '#111827',
    glasses: true,
    accessory: 'name_badge',
    personality: 'Smug corporate manager who hides behind fine print',
  },
  {
    id: 'char_devon',
    name: 'Devon',
    role: 'Roommate / Tech Friend (Relatable Casual Character)',
    voice_id: 'en-US-ChristopherNeural',
    hair_style: 'curly_fade',
    hair_color: '#27272A',
    skin_tone: '#E6B89C',
    shirt_color: '#34D399',
    pants_color: '#1E293B',
    glasses: false,
    accessory: 'cap',
    personality: 'Loyal, quick-witted, always has video proof',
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

  return rawScenes.slice(0, 10).map((item, idx) => {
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

    const dialogue =
      typeof obj.dialogue === 'string' && obj.dialogue.trim().length > 0
        ? obj.dialogue.trim()
        : 'Wait until you see what is actually on this paper.';

    return {
      scene_id: `sc_${String(idx + 1).padStart(2, '0')}`,
      background: pickEnum(obj.background, VALID_BACKGROUNDS, 'reception_counter'),
      characters_present: Array.from(presentSet).slice(0, 3),
      active_speaker: speaker,
      camera_shot: pickEnum(
        obj.camera_shot,
        VALID_CAMERAS,
        idx === 0 ? 'closeup_speaker' : 'medium'
      ),
      dialogue,
      emotion: pickEnum(obj.emotion, VALID_EMOTIONS, 'annoyed'),
      action: pickEnum(obj.action, VALID_ACTIONS, 'idle'),
      prop: pickEnum(obj.prop, VALID_PROPS, 'none'),
      pacing_notes:
        typeof obj.pacing_notes === 'string' && obj.pacing_notes.trim().length > 0
          ? obj.pacing_notes.trim()
          : 'Tight 0.3s beat cut',
      sfx: pickEnum(obj.sfx, VALID_SFX, idx === 0 ? 'vine_boom' : 'none'),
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

  const isAutoSeriesSeed = series.premise === 'AUTO_GENERATE_NEXT_US_DRAMA';
  const existingSeriesTitles = isAutoSeriesSeed
    ? (
        db
          .prepare(`SELECT title FROM series WHERE id != ? ORDER BY created_at DESC LIMIT 10`)
          .all(series.id) as Array<{ title: string }>
      ).map((r) => r.title)
    : [];

  const systemPrompt = `You are an elite viral USA YouTube Shorts story producer creating addictive, binge-worthy multi-part 2D stick-figure drama series (1 part posted daily: Part 1 -> Part 2 -> Part 3 -> Part 4+ as needed).
Focus on high-tension, USA-relatable scenarios: landlord/security-deposit traps, petty HOA/neighbor feuds, workplace/HR/boss karma, roommate bill/Venmo scams, wedding/family inheritance twists, small-claims court receipts.

RULES FOR HIGH RETENTION:
1. 3-SECOND HOOK: Never start with slow intros ("Hey guys", "So last week..."). Drop straight into mid-argument conflict, an outrageous bill/accusation, or a caught-red-handed moment with concrete US dollar/legal stakes.
2. POV BANNER: Write a crisp, relatable US-style "POV: ..." banner under 70 chars (e.g. "POV: your landlord didn't know you kept move-in photos").
3. MULTI-PART ESCALATION: Stories naturally span 2, 3, or more parts. Do NOT rush a weak ending in Part 1 or Part 2 if the drama can escalate (hidden witness, leaked email, HR/HOA twist, small-claims receipt). Set is_final_part: false for Part 1 (and for Parts 2+ whenever a sharper escalation makes the series more bingeable), and set is_final_part: true only on the true karma/payoff finale.
4. CLIFFHANGER: Every non-final part MUST end on a concrete, high-curiosity twist (a sudden phone call/text, a hidden signature on a document, security camera proof, or a reveal that flips the blame).
5. CONTINUITY: For Part 2+, carry forward prior_summary cleanly and pick up right at the previous part's cliffhanger.

Return ONLY valid JSON with keys:
${isAutoSeriesSeed ? '- series_title (string, fresh catchy 4-8 word USA drama series title completely different from previous_series_titles)\n- series_premise (string, 1-2 sentence premise about the new US conflict)\n' : ''}${episode.part_number === 1 && series.id !== 'series_landlord_deposit' ? `- cast (array of 3-4 distinct story-specific characters tailored to this exact story: { name, role, gender: "female"|"male", hair_style: "bob_cut"|"ponytail"|"bun"|"wavy_long"|"slick_part"|"curly_fade", hair_color: hex, skin_tone: hex, shirt_color: hex, glasses: boolean, accessory: "name_badge"|"coffee_cup"|"cap"|"none", personality: string })\n` : ''}- title (string, punchy episode title like "Part N: ...")
- hook (string, 1-sentence immediate conflict opening line under 20 words)
- pov_header (string, short "POV: ..." banner under 70 chars)
- cliffhanger (string, sharp unanswered twist/reveal if is_final_part is false, or satisfying karma payoff if true)
- prior_summary (string, crisp 1-sentence recap of earlier parts or "" for Part 1)
- is_final_part (boolean)`;

  const userPrompt = JSON.stringify({
    series,
    previous_series_titles: existingSeriesTitles,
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
  });

  const { data, provider, model } = await callJsonLlm<{
    series_title?: string;
    series_premise?: string;
    cast?: Array<{
      name?: string;
      role?: string;
      gender?: string;
      hair_style?: string;
      hair_color?: string;
      skin_tone?: string;
      shirt_color?: string;
      glasses?: boolean;
      accessory?: string;
      personality?: string;
    }>;
    title?: string;
    hook?: string;
    pov_header?: string;
    cliffhanger?: string;
    prior_summary?: string;
    is_final_part?: boolean;
  }>({
    systemPrompt,
    userPrompt,
    temperature: 0.78,
    nodeId: 'research_idea',
    episodeId,
  });

  if (isAutoSeriesSeed) {
    const newSeriesTitle =
      data.series_title?.trim() || 'The HOA Parking Ticket Trap';
    const newSeriesPremise =
      data.series_premise?.trim() ||
      'A petty HOA president tows cars from private driveways using fake violation logs until residents uncover the towing kickback.';
    db.prepare(`UPDATE series SET title = ?, premise = ? WHERE id = ?`).run(
      newSeriesTitle,
      newSeriesPremise,
      series.id
    );
  }

  if (
    episode.part_number === 1 &&
    series.id !== 'series_landlord_deposit' &&
    Array.isArray(data.cast) &&
    data.cast.length >= 2
  ) {
    const femaleVoices = ['en-US-JennyNeural', 'en-US-AriaNeural', 'en-US-AvaNeural'];
    const maleVoices = ['en-US-GuyNeural', 'en-US-ChristopherNeural', 'en-US-AndrewNeural'];
    const allowedHair = ['bob_cut', 'ponytail', 'bun', 'wavy_long', 'slick_part', 'curly_fade'];
    let fIdx = 0;
    let mIdx = 0;

    db.transaction(() => {
      db.prepare(`DELETE FROM characters WHERE series_id = ?`).run(series.id);
      const insertChar = db.prepare(`
        INSERT INTO characters (
          id, series_id, name, role, voice_id, hair_style, hair_color,
          skin_tone, shirt_color, pants_color, glasses, accessory, personality
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const rawChar of data.cast!.slice(0, 4)) {
        const cleanName = (rawChar.name || '').trim().split(/\s+/)[0] || `Person${fIdx + mIdx + 1}`;
        const slug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'cast';
        const isFemale = (rawChar.gender || '').toLowerCase() === 'female';
        const voiceId = isFemale
          ? femaleVoices[fIdx++ % femaleVoices.length]
          : maleVoices[mIdx++ % maleVoices.length];
        const hairStyle = allowedHair.includes(rawChar.hair_style || '')
          ? rawChar.hair_style!
          : isFemale
            ? 'bob_cut'
            : 'slick_part';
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
          /^#[0-9a-fA-F]{6}$/.test(rawChar.skin_tone || '') ? rawChar.skin_tone! : '#FAF6E8',
          /^#[0-9a-fA-F]{6}$/.test(rawChar.shirt_color || '') ? rawChar.shirt_color! : '#60A5FA',
          '#1E293B',
          rawChar.glasses ? 1 : 0,
          rawChar.accessory || 'none',
          (rawChar.personality || '').trim()
        );
      }
    })();
  }

  const rawTitle = data.title?.trim() || episode.title || 'Unpaid Receipts';
  const strippedTitle = rawTitle.replace(/^Part\s*\d+\s*:\s*/i, '').trim() || 'Unpaid Receipts';
  const title = `Part ${episode.part_number}: ${strippedTitle}`;
  const hook =
    data.hook?.trim() ||
    episode.hook ||
    'Wait—you charged me $2,400 for blinds that were broken before I even got the keys?!';
  const povHeader =
    data.pov_header?.trim() ||
    episode.pov_header ||
    'POV: your landlord forgot you kept the move-in photos';
  // Part 1 should always open a multi-part arc rather than ending in a single episode
  const isFinalPart = episode.part_number === 1 ? false : Boolean(data.is_final_part);
  const cliffhanger = isFinalPart
    ? data.cliffhanger?.trim() || 'And that is how one timestamped receipt won the entire dispute.'
    : data.cliffhanger?.trim() ||
      'Wait until you see whose signature was actually on the back of the ledger...';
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

  const systemPrompt = `You are a viral 2D stick-figure YouTube Shorts Director writing addictive, natural spoken US English scripts (4 to 5 well-paced scenes, 26-38 seconds total spoken audio, 1-2 clear dramatic beats per scene).

DIRECTING & WRITING RULES:
1. SCENE 1 (0-3s HOOK): Start immediately in the middle of conflict using closeup_speaker (or medium) with a sharp emotional reaction (shocked/angry/annoyed), a strong visual prop (check_receipt/phone/folder), and vine_boom SFX. Zero slow greetings.
2. NATURAL US DIALOGUE: Use crisp contractions, sharp comebacks, concrete US details ($ amounts, leases, HR, HOA, Venmo, small claims, timestamps), and 12-24 words per scene so lips & gestures have room to breathe.
3. EMOTIONAL SHIFTS & VISUAL VARIETY: Vary speakers, backgrounds, emotions (annoyed, shocked, smug, worried, angry), and actions (hold_receipt, point, talk_on_phone, shrug, walk_in, nod) cleanly across scenes. Use phone_split_cut when a character gets a surprise call/text.
4. FINAL SCENE CLIFFHANGER: If is_final_part is false, the LAST scene MUST end right on the episode's cliffhanger twist/reveal (without resolving the conflict!) so viewers crave the next part. If is_final_part is true, deliver the satisfying karma payoff.

Return ONLY valid JSON: { "scenes": [ ... ] }.
Every scene MUST have ALL of these fields using ONLY these allowed enum values:
- scene_id: "sc_01", "sc_02", ...
- background: one of ${JSON.stringify(VALID_BACKGROUNDS)}
- characters_present: array of 1-3 character names from ${JSON.stringify(characters.map((c) => c.name))}
- active_speaker: single character name from characters_present
- camera_shot: one of ${JSON.stringify(VALID_CAMERAS)}
- dialogue: natural spoken US English line (12-24 words per scene)
- emotion: one of ${JSON.stringify(VALID_EMOTIONS)}
- action: one of ${JSON.stringify(VALID_ACTIONS)}
- prop: one of ${JSON.stringify(VALID_PROPS)}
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

  const systemPrompt = `You are a YouTube Shorts growth strategist for USA storytime channels.
Return ONLY valid JSON with:
- title (string, curiosity-driven US Shorts title under 85 chars; include Part number if Part 2+ and #Shorts at end)
- description (string, 2-3 punchy lines teasing the twist/cliffhanger + "Follow for Part N+1!" CTA if non-final + hashtags)
- hashtags (array of 4-6 strings starting with #)
- tags (array of 8-12 SEO keywords)`;

  const userPrompt = JSON.stringify({
    series_title: series.title,
    part_number: episode.part_number,
    is_final_part: Boolean(episode.is_final_part),
    episode_title: episode.title,
    hook: episode.hook,
    pov_header: episode.pov_header,
    cliffhanger: episode.cliffhanger,
    dialogue_preview: scenes.map((s) => `${s.active_speaker}: ${s.dialogue}`),
    lessons: lessons.map((l) => l.rule_summary),
  });

  const { data, provider, model } = await callJsonLlm<Partial<EpisodeMetadata>>({
    systemPrompt,
    userPrompt,
    temperature: 0.7,
    nodeId: 'title_description',
    episodeId,
  });

  const metadata: EpisodeMetadata = {
    title: data.title?.trim() || `${episode.title} #Shorts`,
    description:
      data.description?.trim() ||
      `${episode.hook}\n\nWatch Part ${episode.part_number} to see the twist!`,
    hashtags: Array.isArray(data.hashtags) && data.hashtags.length > 0
      ? data.hashtags.map((h) => (String(h).startsWith('#') ? String(h) : `#${String(h)}`))
      : ['#Shorts', '#Storytime', '#StickmanStory', '#Relatable'],
    tags: Array.isArray(data.tags) && data.tags.length > 0
      ? data.tags.map((t) => String(t).trim()).filter(Boolean)
      : ['stickman story', 'us drama shorts', 'animated storytime', 'landlord drama'],
  };

  db.prepare(`
    UPDATE episodes
    SET metadata_json = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(JSON.stringify(metadata), episodeId);

  const summary = `Generated metadata via ${provider} (${model}): "${metadata.title}"`;
  db.prepare(`
    UPDATE jobs
    SET status = 'completed',
        started_at = COALESCE(started_at, datetime('now')),
        finished_at = datetime('now'),
        result_json = ?
    WHERE episode_id = ? AND node_id = 'title_description'
  `).run(JSON.stringify({ summary }), episodeId);

  logger.log('title_description', summary, 'success', episodeId, null, { refresh: true });

  return { metadata, summary };
}

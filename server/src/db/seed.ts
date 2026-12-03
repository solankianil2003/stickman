import type { PipelineNodeId, PipelineStageNumber } from '@stickman/shared';
import type { StudioDatabase } from './index.js';

export const PIPELINE_NODE_DEFINITIONS: Array<{
  node_id: PipelineNodeId;
  stage: PipelineStageNumber;
  label: string;
  subtitle: string;
}> = [
  {
    node_id: 'research_idea',
    stage: 1,
    label: 'Research & Idea',
    subtitle: 'Series & Concept Generator',
  },
  {
    node_id: 'script_directing',
    stage: 1,
    label: 'Script & Directing',
    subtitle: 'Hook & Director JSON Agent',
  },
  {
    node_id: 'tts_lipsync',
    stage: 2,
    label: 'TTS & Lip-Sync',
    subtitle: 'Voice & Phoneme Engine',
  },
  {
    node_id: 'remotion_render',
    stage: 2,
    label: 'Remotion + FFmpeg',
    subtitle: '2D Stick-Figure Puppet Renderer',
  },
  {
    node_id: 'vision_check',
    stage: 2,
    label: 'Vision Check',
    subtitle: 'Gemini QA Contact Sheet',
  },
  {
    node_id: 'title_description',
    stage: 2,
    label: 'Title & Description',
    subtitle: 'US Shorts Metadata Generator',
  },
  {
    node_id: 'telegram_approval',
    stage: 2,
    label: 'Approve / Deny Loop',
    subtitle: 'Telegram Polling + Web Gate',
  },
  {
    node_id: 'youtube_post',
    stage: 3,
    label: 'Post',
    subtitle: 'YouTube OAuth2 Uploader',
  },
  {
    node_id: 'analytics_lessons',
    stage: 3,
    label: 'Analytics -> Lessons',
    subtitle: '48-72h Hit/Flop Tracker',
  },
];

const SAMPLE_DIRECTOR_SCRIPT = [
  {
    scene_id: 'sc_01',
    background: 'reception_counter',
    characters_present: ['Maya', 'Evelyn'],
    active_speaker: 'Evelyn',
    camera_shot: 'wide',
    dialogue: 'Hi, excuse me—why did I get a $2,400 late notice? I already paid my rent.',
    emotion: 'worried',
    action: 'hold_receipt',
    prop: 'check_receipt',
    prop_label: '$2,400',
    pacing_notes: 'Wide establishing shot at apartment leasing counter',
    sfx: 'paper_rustle',
  },
  {
    scene_id: 'sc_02',
    background: 'reception_counter',
    characters_present: ['Maya', 'Evelyn'],
    active_speaker: 'Maya',
    camera_shot: 'closeup_speaker',
    dialogue: 'Let me take a look. When did you drop off the payment?',
    emotion: 'neutral',
    action: 'typing',
    prop: 'none',
    pacing_notes: 'Tight cut onto agent typing behind counter',
    sfx: 'keyboard_typing',
  },
  {
    scene_id: 'sc_03',
    background: 'reception_counter',
    characters_present: ['Maya', 'Evelyn'],
    active_speaker: 'Evelyn',
    camera_shot: 'closeup_speaker',
    dialogue: 'Three days ago. I came right in and paid with a check.',
    emotion: 'annoyed',
    action: 'idle',
    prop: 'none',
    pacing_notes: 'Reverse closeup on resident',
    sfx: 'none',
  },
  {
    scene_id: 'sc_04',
    background: 'reception_counter',
    characters_present: ['Maya', 'Evelyn'],
    active_speaker: 'Maya',
    camera_shot: 'closeup_speaker',
    dialogue: "Yeah, I'm not showing any payment on your account.",
    emotion: 'skeptical',
    action: 'idle',
    prop: 'none',
    pacing_notes: 'Skeptical half-squint expression on agent',
    sfx: 'none',
  },
  {
    scene_id: 'sc_05',
    background: 'reception_counter',
    characters_present: ['Maya', 'Evelyn'],
    active_speaker: 'Evelyn',
    camera_shot: 'closeup_speaker',
    dialogue: 'Well, someone here took it. Did they give me a receipt? Yes.',
    emotion: 'skeptical',
    action: 'hand_on_chin',
    prop: 'none',
    pacing_notes: 'Thoughtful pause before showing proof',
    sfx: 'none',
  },
  {
    scene_id: 'sc_06',
    background: 'reception_counter',
    characters_present: ['Maya', 'Evelyn'],
    active_speaker: 'Evelyn',
    camera_shot: 'closeup_speaker',
    dialogue: '',
    emotion: 'annoyed',
    action: 'hold_receipt',
    prop: 'check_receipt',
    pacing_notes: 'Silent 1.1s receipt hold with paper rustle',
    sfx: 'paper_rustle',
    is_reaction_beat: true,
    duration_ms: 1100,
  },
  {
    scene_id: 'sc_07',
    background: 'reception_counter',
    characters_present: ['Maya', 'Evelyn'],
    active_speaker: 'Maya',
    camera_shot: 'closeup_speaker',
    dialogue: "That's definitely our receipt. Give me one second—I need my manager.",
    emotion: 'shocked',
    action: 'hold_receipt',
    prop: 'check_receipt',
    pacing_notes: 'Agent shocked checking receipt',
    sfx: 'paper_rustle',
  },
  {
    scene_id: 'sc_08',
    background: 'office_conference',
    characters_present: ['Claire', 'Maya'],
    active_speaker: 'Maya',
    camera_shot: 'wide',
    dialogue: 'Claire, a resident has a signed receipt, but her check never hit our deposit.',
    emotion: 'worried',
    action: 'hold_receipt',
    prop: 'check_receipt',
    pacing_notes: 'Cut to office conference room whiteboard',
    sfx: 'whoosh',
  },
  {
    scene_id: 'sc_09',
    background: 'living_room_sofa',
    characters_present: ['Claire'],
    active_speaker: 'Claire',
    camera_shot: 'medium',
    dialogue: '',
    emotion: 'neutral',
    action: 'phone_ring',
    prop: 'phone',
    pacing_notes: 'Phone ringing on living room sofa',
    sfx: 'phone_ring',
    is_reaction_beat: true,
    duration_ms: 1150,
  },
  {
    scene_id: 'sc_10',
    background: 'office_desk',
    characters_present: ['Maya'],
    active_speaker: 'Maya',
    camera_shot: 'medium',
    dialogue: "Pull the lobby security cameras right now. Someone in this office pocketed that check.",
    emotion: 'angry',
    action: 'talk_on_phone',
    prop: 'phone',
    pacing_notes: 'Cliffhanger escalation at executive desk',
    sfx: 'vine_boom',
  },
];

const SEEDED_CHARACTERS = [
  {
    id: 'char_maya',
    name: 'Maya',
    role: 'Leasing Agent / Protagonist',
    voice_id: 'en-US-AvaMultilingualNeural',
    hair_style: 'bob_cut',
    hair_color: '#F2DE7E',
    skin_tone: '#FAF5E6',
    shirt_color: '#93C5FD',
    pants_color: '#111827',
    glasses: 0,
    accessory: 'name_badge',
    personality: 'Sharp, prepared, calm until she catches management lying',
  },
  {
    id: 'char_evelyn',
    name: 'Evelyn',
    role: 'Resident / Witness',
    voice_id: 'en-US-JennyNeural',
    hair_style: 'bob_cut',
    hair_color: '#CBD5E1',
    skin_tone: '#FAF5E6',
    shirt_color: '#A7F3D0',
    pants_color: '#111827',
    glasses: 1,
    accessory: 'none',
    personality: 'Observant resident who always keeps printed receipts',
  },
  {
    id: 'char_claire',
    name: 'Claire',
    role: 'Regional Manager',
    voice_id: 'en-US-AriaNeural',
    hair_style: 'wavy_long',
    hair_color: '#6B3E26',
    skin_tone: '#FAF5E6',
    shirt_color: '#F4A6C1',
    pants_color: '#111827',
    glasses: 0,
    accessory: 'none',
    personality: 'Direct manager who checks audit logs and cameras immediately',
  },
  {
    id: 'char_greg',
    name: 'Greg',
    role: 'Property Manager / Suspect',
    voice_id: 'en-US-AndrewMultilingualNeural',
    hair_style: 'slick_part',
    hair_color: '#475569',
    skin_tone: '#FAF5E6',
    shirt_color: '#93C5FD',
    pants_color: '#111827',
    glasses: 1,
    accessory: 'name_badge',
    personality: 'Condescending corporate manager who relies on fine print',
  },
  {
    id: 'char_devon',
    name: 'Devon',
    role: 'Maintenance Tech / Witness',
    voice_id: 'en-US-BrianMultilingualNeural',
    hair_style: 'curly_fade',
    hair_color: '#27272A',
    skin_tone: '#E6B89C',
    shirt_color: '#34D399',
    pants_color: '#111827',
    glasses: 0,
    accessory: 'cap',
    personality: 'Observant insider who hates management shortcuts',
  },
];

function upgradeUntouchedSeedEpisode(db: StudioDatabase): void {
  const ep = db
    .prepare(
      `SELECT id, status, video_path, revision_count, script_json FROM episodes WHERE id = 'ep_landlord_p1'`
    )
    .get() as
    | {
        id: string;
        status: string;
        video_path: string | null;
        revision_count: number;
        script_json: string | null;
      }
    | undefined;

  if (!ep || ep.status !== 'draft' || ep.video_path || ep.revision_count > 0 || !ep.script_json) {
    return;
  }

  let parsedScenes: unknown[] = [];
  try {
    parsedScenes = JSON.parse(ep.script_json) as unknown[];
  } catch {
    return;
  }

  if (!Array.isArray(parsedScenes) || parsedScenes.length > 4) {
    return;
  }

  db.transaction(() => {
    db.prepare(`
      UPDATE episodes
      SET title = ?,
          hook = ?,
          pov_header = ?,
          cliffhanger = ?,
          script_json = ?,
          updated_at = datetime('now')
      WHERE id = 'ep_landlord_p1'
    `).run(
      'Part 1: The Missing Rent Check',
      'Why did I get a $2,400 late notice when I already paid my rent?!',
      'POV: your apartment office lost your rent check',
      'Maya pulled the deposit records—until she realized only one employee had worked that desk all morning...',
      JSON.stringify(SAMPLE_DIRECTOR_SCRIPT)
    );

    const upsertChar = db.prepare(`
      INSERT INTO characters (
        id, series_id, name, role, voice_id, hair_style, hair_color,
        skin_tone, shirt_color, pants_color, glasses, accessory, personality
      ) VALUES (?, 'series_landlord_deposit', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        role = excluded.role,
        voice_id = excluded.voice_id,
        hair_style = excluded.hair_style,
        hair_color = excluded.hair_color,
        skin_tone = excluded.skin_tone,
        shirt_color = excluded.shirt_color,
        pants_color = excluded.pants_color,
        glasses = excluded.glasses,
        accessory = excluded.accessory,
        personality = excluded.personality
    `);

    for (const c of SEEDED_CHARACTERS) {
      upsertChar.run(
        c.id,
        c.name,
        c.role,
        c.voice_id,
        c.hair_style,
        c.hair_color,
        c.skin_tone,
        c.shirt_color,
        c.pants_color,
        c.glasses,
        c.accessory,
        c.personality
      );
    }
  })();
}

export function seedDatabase(db: StudioDatabase): void {
  const existingSeries = db.prepare('SELECT COUNT(*) as count FROM series').get() as { count: number };
  if (existingSeries.count > 0) {
    upgradeUntouchedSeedEpisode(db);
    return;
  }

  const seriesId = 'series_landlord_deposit';
  const episodeId = 'ep_landlord_p1';

  db.transaction(() => {
    db.prepare(`
      INSERT INTO series (id, title, premise, genre, target_audience, status)
      VALUES (?, ?, ?, ?, ?, 'active')
    `).run(
      seriesId,
      'The $2,400 Security Deposit Trap',
      'A meticulous tenant brings timestamped move-in receipts to confront a smug apartment manager who tried billing fake carpet and paint fees.',
      'Landlord / Rent Dispute Drama',
      'USA 18-44 Shorts'
    );

    db.prepare(`
      INSERT INTO episodes (
        id, series_id, part_number, title, hook, pov_header, cliffhanger,
        prior_summary, is_final_part, script_json, status, approval_status
      ) VALUES (?, ?, 1, ?, ?, ?, ?, '', 0, ?, 'draft', 'pending')
    `).run(
      episodeId,
      seriesId,
      'Part 1: The Missing Rent Check',
      'Why did I get a $2,400 late notice when I already paid my rent?!',
      'POV: your apartment office lost your rent check',
      'Maya pulled the deposit records—until she realized only one employee had worked that desk all morning...',
      JSON.stringify(SAMPLE_DIRECTOR_SCRIPT)
    );

    const insertChar = db.prepare(`
      INSERT INTO characters (
        id, series_id, name, role, voice_id, hair_style, hair_color,
        skin_tone, shirt_color, pants_color, glasses, accessory, personality
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const c of SEEDED_CHARACTERS) {
      insertChar.run(
        c.id,
        seriesId,
        c.name,
        c.role,
        c.voice_id,
        c.hair_style,
        c.hair_color,
        c.skin_tone,
        c.shirt_color,
        c.pants_color,
        c.glasses,
        c.accessory,
        c.personality
      );
    }

    // Seed initial jobs for the 9 pipeline nodes on Part 1
    const insertJob = db.prepare(`
      INSERT INTO jobs (id, episode_id, stage, node_id, status, attempt, result_json)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `);

    for (const def of PIPELINE_NODE_DEFINITIONS) {
      const initialStatus = def.node_id === 'research_idea' ? 'completed' : 'idle';
      const resultJson =
        def.node_id === 'research_idea'
          ? JSON.stringify({
              summary: 'Generated Series #1 concept & Part 1 premise (Landlord Deposit Trap).',
            })
          : null;
      insertJob.run(
        `job_${episodeId}_${def.node_id}_1`,
        episodeId,
        def.stage,
        def.node_id,
        initialStatus,
        resultJson
      );
    }

    // Seed an initial self-learning lesson example
    db.prepare(`
      INSERT INTO lessons (
        id, series_id, episode_id, source, category, pattern_type,
        feedback_note, rule_summary
      ) VALUES (?, ?, ?, 'youtube_analytics', 'hook', 'hit', ?, ?)
    `).run(
      'lesson_seed_hook',
      seriesId,
      episodeId,
      'US Shorts opening with an exact dollar amount + POV caption hold 18% higher 3-second retention.',
      'Open non-final parts within 1.8s using a concrete dollar stakes line and bold POV banner.'
    );

    // Seed initial console log entries
    const insertLog = db.prepare(`
      INSERT INTO logs (episode_id, level, node_id, message)
      VALUES (?, ?, ?, ?)
    `);
    insertLog.run(episodeId, 'info', 'system', 'Stickman Story Studio initialized (SQLite WAL mode ready).');
    insertLog.run(episodeId, 'success', 'research_idea', 'Seeded Series "The $2,400 Security Deposit Trap" — Part 1 ready for scripting.');
    insertLog.run(episodeId, 'info', 'telegram_approval', 'Telegram long-polling gate standing by (configure token in Settings or .env).');
  })();
}

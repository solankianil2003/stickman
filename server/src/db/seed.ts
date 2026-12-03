import type Database from 'better-sqlite3';
import type { PipelineNodeId, PipelineStageNumber } from '@stickman/shared';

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

export function seedDatabase(db: Database.Database): void {
  const existingSeries = db.prepare('SELECT COUNT(*) as count FROM series').get() as { count: number };
  if (existingSeries.count > 0) {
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

    const sampleDirectorScript = [
      {
        scene_id: 'sc_01',
        background: 'reception_counter',
        characters_present: ['Maya', 'Greg'],
        active_speaker: 'Maya',
        camera_shot: 'closeup_speaker',
        dialogue: "Wait—you charged me $2,400 for 'destroyed blinds' in an apartment I never even hung curtains in?",
        emotion: 'shocked',
        action: 'hold_receipt',
        prop: 'check_receipt',
        pacing_notes: '0.2s hard cut in on first word; rapid punchy hook under 3 seconds',
        sfx: 'vine_boom',
      },
      {
        scene_id: 'sc_02',
        background: 'reception_counter',
        characters_present: ['Maya', 'Greg'],
        active_speaker: 'Greg',
        camera_shot: 'medium',
        dialogue: 'Policy is policy, Maya. Maintenance signed the ledger. You can pay by Friday or collections handles it.',
        emotion: 'smug',
        action: 'idle',
        prop: 'folder',
        pacing_notes: 'Hold 0.3s beat after smug smirk',
        sfx: 'pop',
      },
      {
        scene_id: 'sc_03',
        background: 'reception_counter',
        characters_present: ['Maya', 'Greg'],
        active_speaker: 'Maya',
        camera_shot: 'phone_split_cut',
        dialogue: "Funny you mention Maintenance—because your own tech emailed me the move-in checklist signed before I got the keys.",
        emotion: 'annoyed',
        action: 'talk_on_phone',
        prop: 'phone',
        pacing_notes: 'Split cut zoom onto phone evidence; keep cadence tight',
        sfx: 'whoosh',
      },
    ];

    db.prepare(`
      INSERT INTO episodes (
        id, series_id, part_number, title, hook, pov_header, cliffhanger,
        prior_summary, is_final_part, script_json, status, approval_status
      ) VALUES (?, ?, 1, ?, ?, ?, ?, '', 0, ?, 'draft', 'pending')
    `).run(
      episodeId,
      seriesId,
      'Part 1: The $2,400 Fake Repair Invoice',
      "My landlord tried to bill me $2,400 for damage that existed before I even moved in...",
      'POV: Your landlord thinks you threw away your move-in photos',
      'Greg froze when Maya turned the tablet around—until he noticed who actually signed the form...',
      JSON.stringify(sampleDirectorScript)
    );

    // Seed 4 distinct US stick-figure characters for Phase 3 consistency
    const insertChar = db.prepare(`
      INSERT INTO characters (
        id, series_id, name, role, voice_id, hair_style, hair_color,
        skin_tone, shirt_color, pants_color, glasses, accessory, personality
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertChar.run(
      'char_maya',
      seriesId,
      'Maya',
      'Protagonist Tenant',
      'en-US-JennyNeural',
      'bob_cut',
      '#F3E38B',
      '#FAF6E8',
      '#60A5FA',
      '#1E293B',
      0,
      'name_badge',
      'Sharp, prepared, calm until pushed too far'
    );
    insertChar.run(
      'char_greg',
      seriesId,
      'Greg',
      'Smug Property Manager',
      'en-US-GuyNeural',
      'slick_part',
      '#4B5563',
      '#FAF6E8',
      '#334155',
      '#111827',
      1,
      'name_badge',
      'Condescending corporate manager who relies on fine print'
    );
    insertChar.run(
      'char_devon',
      seriesId,
      'Devon',
      'Maintenance Tech / Witness',
      'en-US-ChristopherNeural',
      'curly_fade',
      '#27272A',
      '#E6B89C',
      '#34D399',
      '#1E293B',
      0,
      'cap',
      'Observant insider who hates management shortcuts'
    );
    insertChar.run(
      'char_claire',
      seriesId,
      'Claire',
      'Legal Aid Friend / Narrator',
      'en-US-AriaNeural',
      'bob_cut',
      '#6B3E26',
      '#FAF6E8',
      '#93C5FD',
      '#1E293B',
      0,
      'coffee_cup',
      'Quick-witted friend who knows state tenant law cold'
    );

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

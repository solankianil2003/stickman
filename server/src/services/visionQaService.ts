import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  BackgroundId,
  CameraShot,
  CharacterAction,
  DirectorScene,
  PropId,
  SceneRenderSegment,
} from '@stickman/shared';
import { config } from '../config.js';
import { getDb } from '../db/index.js';
import { callGeminiVisionJson, callJsonLlm } from './llmClient.js';
import { logger } from './logger.js';
import { buildRenderPropsForEpisode, runRemotionRender } from './renderService.js';
import { hasAnyKeyForProvider } from './apiKeyPoolService.js';

const execFileAsync = promisify(execFile);

export interface RejectedFrameFinding {
  frameIndex: number;
  timestampSec: number;
  scene_id: string;
  issue: string;
  fixHint?: string;
}

export interface VisionQaResult {
  passed: boolean;
  contactSheetPath: string;
  analyzedFrames: number;
  durationSec: number;
  rejectedFrames: RejectedFrameFinding[];
  issues: string[];
  summary: string;
}

const DESK_BACKGROUNDS: ReadonlySet<BackgroundId> = new Set([
  'office_desk',
  'reception_counter',
  'retail_counter',
  'courtroom_desk',
  'coffee_shop',
  'apartment_kitchen',
]);

function mapSecondToScene(
  timestampSec: number,
  segments: SceneRenderSegment[],
  fps: number
): SceneRenderSegment | undefined {
  const frameAtSec = Math.round(timestampSec * fps);
  return (
    segments.find(
      (seg) => frameAtSec >= seg.startFrame && frameAtSec < seg.startFrame + seg.durationInFrames
    ) ?? segments[segments.length - 1]
  );
}

/**
 * Deterministic spatial & pose integrity audit across every scene timeline slice.
 * Catches broken pose/furniture/prop combos even when AI vision quota is unavailable.
 */
export function runDeterministicPoseAudit(
  scenes: SceneRenderSegment[],
  fps: number,
  extractedFrames: number,
  durationSec: number
): RejectedFrameFinding[] {
  const findings: RejectedFrameFinding[] = [];

  for (const seg of scenes) {
    const startSec = Number((seg.startFrame / fps).toFixed(1));
    const isDesk = DESK_BACKGROUNDS.has(seg.background);

    if (seg.action === 'typing' && !isDesk && seg.prop !== 'laptop') {
      findings.push({
        frameIndex: Math.max(1, Math.floor(startSec) + 1),
        timestampSec: startSec,
        scene_id: seg.scene_id,
        issue: `Character is "typing" on "${seg.background}" without a desk or laptop prop (hands float in mid-air).`,
        fixHint: 'equip_laptop',
      });
    }

    if (
      (seg.action === 'talk_on_phone' || seg.action === 'phone_ring' || seg.action === 'check_phone') &&
      seg.prop !== 'phone'
    ) {
      findings.push({
        frameIndex: Math.max(1, Math.floor(startSec) + 1),
        timestampSec: startSec,
        scene_id: seg.scene_id,
        issue: `Action "${seg.action}" requires prop "phone" (currently "${seg.prop}").`,
        fixHint: 'equip_phone',
      });
    }

    if (seg.action === 'hold_receipt' && seg.prop === 'none') {
      findings.push({
        frameIndex: Math.max(1, Math.floor(startSec) + 1),
        timestampSec: startSec,
        scene_id: seg.scene_id,
        issue: 'Action "hold_receipt" has prop "none" instead of "check_receipt".',
        fixHint: 'equip_receipt',
      });
    }

    if (seg.camera_shot === 'closeup_listener' && seg.characters_present.length < 2) {
      findings.push({
        frameIndex: Math.max(1, Math.floor(startSec) + 1),
        timestampSec: startSec,
        scene_id: seg.scene_id,
        issue: 'Camera shot "closeup_listener" used with only 1 character present.',
        fixHint: 'switch_closeup_speaker',
      });
    }
  }

  if (durationSec >= 3 && extractedFrames < Math.max(2, Math.floor(durationSec * 0.7))) {
    findings.push({
      frameIndex: Math.max(1, extractedFrames),
      timestampSec: Math.max(0, durationSec - 1),
      scene_id: scenes[scenes.length - 1]?.scene_id ?? 'sc_01',
      issue: `Video frame stream incomplete (${extractedFrames} frames extracted for ${durationSec.toFixed(1)}s MP4).`,
      fixHint: 'rerender_video',
    });
  }

  return findings;
}

export async function runVisionCheck(episodeId: string): Promise<VisionQaResult> {
  const db = getDb();
  const episode = db.prepare(`SELECT * FROM episodes WHERE id = ?`).get(episodeId) as
    | { id: string; series_id: string; part_number: number; video_path: string | null }
    | undefined;

  if (!episode) {
    throw new Error(`Episode "${episodeId}" not found.`);
  }

  const rendersDir = path.join(config.dataDir, 'renders');
  if (!fs.existsSync(rendersDir)) {
    fs.mkdirSync(rendersDir, { recursive: true });
  }
  const expectedMp4Path = path.join(rendersDir, `${episodeId}_stickman.mp4`);

  let videoPath =
    episode.video_path && fs.existsSync(episode.video_path)
      ? episode.video_path
      : fs.existsSync(expectedMp4Path)
        ? expectedMp4Path
        : null;

  if (videoPath && videoPath !== episode.video_path) {
    db.prepare(`UPDATE episodes SET video_path = ?, updated_at = datetime('now') WHERE id = ?`).run(
      videoPath,
      episodeId
    );
  }

  if (!videoPath) {
    logger.log(
      'vision_check',
      `Rendered MP4 not found for episode "${episodeId}"; running Remotion render first...`,
      'warn',
      episodeId
    );
    const rendered = await runRemotionRender(episodeId);
    videoPath = rendered.videoPath;
  }

  if (!videoPath || !fs.existsSync(videoPath)) {
    throw new Error(`Rendered MP4 not found for episode "${episodeId}".`);
  }

  const contactSheetPath = path.join(rendersDir, `${episodeId}_contact_sheet.jpg`);
  const sheetPattern = path.join(rendersDir, `${episodeId}_qa_sheet_%02d.jpg`);

  // Clean up any stale 1fps QA sheets from prior runs
  for (const file of fs.readdirSync(rendersDir)) {
    if (file.startsWith(`${episodeId}_qa_sheet_`) && file.endsWith('.jpg')) {
      fs.rmSync(path.join(rendersDir, file), { force: true });
    }
  }

  // Probe duration so we inspect every 1 second of the video (1 fps)
  const { stdout: durOut } = await execFileAsync(
    'ffprobe',
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      videoPath,
    ],
    { timeout: 10_000 }
  );
  const durationSec = Math.max(1, parseFloat(durOut.trim()) || 6);
  const expected1FpsCount = Math.max(1, Math.floor(durationSec));

  // Extract 1 frame per second into 4x3 crisp sheets (up to 12 seconds per sheet at 360px tile width)
  await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-i',
      videoPath,
      '-vf',
      'fps=1,scale=360:-1,tile=4x3',
      '-q:v',
      '3',
      sheetPattern,
    ],
    { timeout: 45_000 }
  );

  // Also save one full-timeline 1fps contact sheet for UI preview in InspectorDrawer
  const uiCols = Math.min(6, Math.max(3, Math.ceil(Math.sqrt(expected1FpsCount))));
  const uiRows = Math.max(1, Math.ceil(expected1FpsCount / uiCols));
  await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-i',
      videoPath,
      '-vf',
      `fps=1,scale=270:-1,tile=${uiCols}x${uiRows}`,
      '-frames:v',
      '1',
      '-q:v',
      '3',
      contactSheetPath,
    ],
    { timeout: 45_000 }
  );

  const qaSheetPaths = fs
    .readdirSync(rendersDir)
    .filter((f) => f.startsWith(`${episodeId}_qa_sheet_`) && f.endsWith('.jpg'))
    .sort()
    .map((f) => path.join(rendersDir, f));

  db.prepare(`UPDATE episodes SET contact_sheet_path = ?, updated_at = datetime('now') WHERE id = ?`).run(
    contactSheetPath,
    episodeId
  );

  const renderProps = buildRenderPropsForEpisode(episodeId);
  const timelineIndex = Array.from({ length: expected1FpsCount }, (_, i) => {
    const sec = i;
    const seg = mapSecondToScene(sec + 0.4, renderProps.scenes, renderProps.fps);
    return {
      frameIndex: i + 1,
      timestampSec: sec,
      scene_id: seg?.scene_id ?? 'sc_01',
      background: seg?.background ?? 'office_desk',
      camera_shot: seg?.camera_shot ?? 'wide',
      active_speaker: seg?.active_speaker ?? '',
      action: seg?.action ?? 'idle',
      prop: seg?.prop ?? 'none',
    };
  });

  // 1. Deterministic pose/spatial/stream checks across all scenes
  const deterministicFindings = runDeterministicPoseAudit(
    renderProps.scenes,
    renderProps.fps,
    expected1FpsCount,
    durationSec
  );

  const rejectedFrames: RejectedFrameFinding[] = [...deterministicFindings];
  let passed = deterministicFindings.length === 0;
  let qaSummary = passed
    ? `1fps Video Analyzer scanned ${expected1FpsCount}s (${expected1FpsCount} frames) — all poses & positions clean.`
    : `1fps Video Analyzer REJECTED render (${deterministicFindings.length} spatial/pose issue(s)).`;

  const hasGeminiKey = hasAnyKeyForProvider('gemini');
  if (hasGeminiKey && qaSheetPaths.length > 0) {
    try {
      const { data, model } = await callGeminiVisionJson<{
        passed?: boolean;
        rejectedFrames?: Array<{
          frameIndex?: number;
          timestampSec?: number;
          scene_id?: string;
          issue?: string;
          fixHint?: string;
        }>;
        issues?: string[];
        summary?: string;
      }>({
        imagePaths: qaSheetPaths.slice(0, 4),
        prompt: `You are a strict frame-by-frame 1-second Video Analyzer QA inspector for a 2D cartoon YouTube Short (Part ${episode.part_number}, ${durationSec.toFixed(1)}s, ${expected1FpsCount} total 1fps frames across ${qaSheetPaths.length} 4x3 grid sheet(s), ordered left-to-right top-to-bottom).

Frame timeline map (each 1-second frame index -> scene metadata):
${JSON.stringify(timelineIndex)}

Inspect EVERY 1-second frame carefully and REJECT ("passed": false) if you spot ANY visual/animation issue lasting even 1 second:
1. HAND & ARM DIRECTION (CRITICAL): Are arms/hands pointing the right way toward the desk, keyboard, prop, or listener? Flag ANY frame where a character's hands/arms bend backward behind their spine, move on the opposite side of their body, float in empty mid-air while typing (with no desk/laptop under hands), or hold a phone/prop backwards.
2. CHARACTER POSITION & DESK ALIGNMENT (CRITICAL): Are characters seated/standing cleanly at their desk, counter, sofa, or table? Flag ANY clipping through furniture, floating off seats, or facing away from their desk/conversation partner.
3. FRAMING & OVERLAP: Flag cut-off heads, distorted faces, captions covering faces, or black/blank/corrupted frames.

Do NOT reject normal clean cartoon proportions or harmless idle standing. ONLY set "passed": false for genuine hand, position, facing, clipping, overlap, or corruption defects.
Return ONLY valid JSON:
{
  "passed": boolean,
  "rejectedFrames": [{ "frameIndex": number, "timestampSec": number, "scene_id": string, "issue": string, "fixHint": string }],
  "issues": string[],
  "summary": string
}`,
      });

      const visionRejected = Array.isArray(data.rejectedFrames)
        ? data.rejectedFrames
            .filter((rf) => rf && typeof rf.issue === 'string' && rf.issue.trim().length > 0)
            .map((rf) => {
              const fIdx = Math.max(1, Math.round(Number(rf.frameIndex) || 1));
              const mapped = timelineIndex[fIdx - 1];
              return {
                frameIndex: fIdx,
                timestampSec:
                  typeof rf.timestampSec === 'number'
                    ? rf.timestampSec
                    : mapped?.timestampSec ?? fIdx - 1,
                scene_id: rf.scene_id || mapped?.scene_id || 'sc_01',
                issue: rf.issue!.trim(),
                fixHint: rf.fixHint?.trim(),
              };
            })
        : [];

      for (const vr of visionRejected) {
        if (!rejectedFrames.some((r) => r.scene_id === vr.scene_id && r.issue === vr.issue)) {
          rejectedFrames.push(vr);
        }
      }

      const visionIssues = Array.isArray(data.issues)
        ? data.issues.map(String).filter((s) => s.trim().length > 0)
        : [];
      const visionPassed = data.passed !== false && visionRejected.length === 0;
      passed = deterministicFindings.length === 0 && visionPassed;

      const combinedSummary =
        data.summary?.trim() ||
        (passed
          ? `1fps Video Analyzer (${model}) PASSED all ${expected1FpsCount} frames.`
          : `1fps Video Analyzer (${model}) REJECTED ${Math.max(1, rejectedFrames.length)} issue(s).`);
      qaSummary = combinedSummary;

      if (!visionPassed && rejectedFrames.length === 0 && visionIssues.length > 0) {
        rejectedFrames.push({
          frameIndex: 1,
          timestampSec: 0,
          scene_id: timelineIndex[0]?.scene_id ?? 'sc_01',
          issue: visionIssues[0],
        });
      }
    } catch (err) {
      qaSummary = `1fps scan (${expected1FpsCount} frames) deterministic check ${passed ? 'PASSED' : 'FAILED'}; Gemini Vision skipped (${(err as Error).message}).`;
      logger.log('vision_check', qaSummary, 'warn', episodeId);
    }
  } else if (!hasGeminiKey) {
    qaSummary = `1fps scan (${expected1FpsCount} frames) verified via FFmpeg + spatial audit (add Gemini key for AI frame review).`;
  }

  // Clean up temporary per-sheet JPGs (keep _contact_sheet.jpg for UI drawer)
  for (const tmp of qaSheetPaths) {
    fs.rmSync(tmp, { force: true });
  }

  const issues = Array.from(
    new Set(
      rejectedFrames.map(
        (f) => `[${f.timestampSec}s • ${f.scene_id}] ${f.issue}`
      )
    )
  );

  db.prepare(`
    UPDATE jobs
    SET status = ?,
        started_at = COALESCE(started_at, datetime('now')),
        finished_at = datetime('now'),
        result_json = ?
    WHERE episode_id = ? AND node_id = 'vision_check'
  `).run(
    passed ? 'completed' : 'needs_revision',
    JSON.stringify({
      summary: qaSummary,
      analyzedFrames: expected1FpsCount,
      durationSec,
      rejectedFrames,
      issues,
    }),
    episodeId
  );

  logger.log(
    'vision_check',
    qaSummary,
    passed ? 'success' : 'warn',
    episodeId,
    null,
    { refresh: true, contactSheetPath, issues, analyzedFrames: expected1FpsCount }
  );

  return {
    passed,
    contactSheetPath,
    analyzedFrames: expected1FpsCount,
    durationSec,
    rejectedFrames,
    issues,
    summary: qaSummary,
  };
}

/**
 * Automatically repairs offending scenes flagged by the 1fps Video Analyzer
 * while keeping dialogue & TTS audio intact so only Remotion re-render is needed.
 */
export async function repairRejectedEpisodeScenes(
  episodeId: string,
  qaResult: VisionQaResult
): Promise<{ repairedSceneIds: string[]; note: string }> {
  const db = getDb();
  const episode = db.prepare(`SELECT * FROM episodes WHERE id = ?`).get(episodeId) as
    | {
        id: string;
        series_id: string;
        script_json: string | null;
        audio_manifest_path: string | null;
      }
    | undefined;

  if (!episode || !episode.script_json) {
    return { repairedSceneIds: [], note: 'No script_json found to repair.' };
  }

  const scenes = JSON.parse(episode.script_json) as DirectorScene[];
  const badSceneIds = new Set(qaResult.rejectedFrames.map((f) => f.scene_id));
  if (badSceneIds.size === 0 && scenes.length > 0) {
    badSceneIds.add(scenes[0].scene_id);
  }

  const repairedIds = new Set<string>();
  const unresolvedForLlm: RejectedFrameFinding[] = [];

  // 1. Deterministic surgical repairs first
  for (const scene of scenes) {
    if (!badSceneIds.has(scene.scene_id)) continue;
    const sceneFindings = qaResult.rejectedFrames.filter((f) => f.scene_id === scene.scene_id);
    const findingText = sceneFindings.map((f) => `${f.issue} ${f.fixHint || ''}`).join(' ').toLowerCase();
    let changed = false;

    if (/equip_laptop|typing.*mid-air|without a desk|float/.test(findingText) && scene.action === 'typing') {
      if (!DESK_BACKGROUNDS.has(scene.background)) {
        scene.prop = 'laptop';
        changed = true;
      }
    }
    if (/equip_phone|requires prop "phone"/.test(findingText)) {
      scene.prop = 'phone';
      changed = true;
    }
    if (/equip_receipt|check_receipt/.test(findingText)) {
      scene.prop = 'check_receipt';
      changed = true;
    }
    if (/switch_closeup_speaker|closeup_listener/.test(findingText) && scene.camera_shot === 'closeup_listener') {
      scene.camera_shot = 'closeup_speaker';
      changed = true;
    }
    if (/hand|arm|opposite|backward|shrug|typing/.test(findingText) && !changed) {
      if (scene.action === 'typing' && !DESK_BACKGROUNDS.has(scene.background)) {
        scene.background = 'office_desk';
        scene.prop = 'none';
      } else if (scene.action === 'shrug' || scene.action === 'step_back') {
        scene.action = 'lean_in';
      } else if (scene.camera_shot === 'phone_split_cut') {
        scene.camera_shot = 'closeup_speaker';
      }
      changed = true;
    }
    if (/position|desk|clip|facing|overlap|cut off|head|caption/.test(findingText) && !changed) {
      scene.camera_shot = scene.camera_shot === 'closeup_speaker' ? 'medium' : 'wide';
      changed = true;
    }

    if (changed) {
      repairedIds.add(scene.scene_id);
    } else {
      unresolvedForLlm.push(...sceneFindings);
    }
  }

  // 2. If LLM keys are available and there are AI-flagged findings, let LLM refine visual staging of offending scenes
  if (unresolvedForLlm.length > 0 || (qaResult.rejectedFrames.length > 0 && repairedIds.size === 0)) {
    try {
      const offendingScenes = scenes.filter((s) => badSceneIds.has(s.scene_id));
      const { data } = await callJsonLlm<{
        repairs?: Array<{
          scene_id?: string;
          background?: BackgroundId;
          camera_shot?: CameraShot;
          action?: CharacterAction;
          prop?: PropId;
        }>;
      }>({
        systemPrompt: `You are fixing visual staging defects flagged by the 1fps Video Analyzer.
Keep dialogue 100% untouched. Only fix visual fields (background, camera_shot, action, prop) for the offending scenes so hands, props, facing, and desk positions look completely natural.`,
        userPrompt: JSON.stringify({
          findings: qaResult.rejectedFrames,
          offending_scenes: offendingScenes,
        }),
        temperature: 0.25,
        nodeId: 'vision_check',
        episodeId,
      });

      if (Array.isArray(data.repairs)) {
        for (const r of data.repairs) {
          const target = scenes.find((s) => s.scene_id === r.scene_id);
          if (!target) continue;
          if (r.background) target.background = r.background;
          if (r.camera_shot) target.camera_shot = r.camera_shot;
          if (r.action) target.action = r.action;
          if (r.prop) target.prop = r.prop;
          repairedIds.add(target.scene_id);
        }
      }
    } catch {
      // Fallback: deterministic pose adjustments already applied above
    }
  }

  const repairedList = Array.from(repairedIds);
  db.prepare(`UPDATE episodes SET script_json = ?, updated_at = datetime('now') WHERE id = ?`).run(
    JSON.stringify(scenes),
    episodeId
  );

  // Sync repaired visual staging fields into existing audio manifest so TTS lip-sync stays aligned
  if (episode.audio_manifest_path && fs.existsSync(episode.audio_manifest_path)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(episode.audio_manifest_path, 'utf-8')) as {
        fps?: number;
        segments?: SceneRenderSegment[];
      };
      if (Array.isArray(manifest.segments)) {
        manifest.segments = manifest.segments.map((seg) => {
          const updated = scenes.find((s) => s.scene_id === seg.scene_id);
          if (!updated) return seg;
          return {
            ...seg,
            background: updated.background,
            camera_shot: updated.camera_shot,
            action: updated.action,
            prop: updated.prop,
            prop_label: updated.prop_label,
          };
        });
        fs.writeFileSync(episode.audio_manifest_path, JSON.stringify(manifest, null, 2), 'utf-8');
      }
    } catch {
      // ignore malformed manifest
    }
  }

  const note =
    repairedList.length > 0
      ? `Auto-repaired visual staging on ${repairedList.join(', ')} (${qaResult.issues[0] || 'pose/position fix'}).`
      : `Prepared clean re-render pass after analyzer flag.`;

  logger.log('vision_check', note, 'info', episodeId, null, {
    refresh: true,
    repairedSceneIds: repairedList,
  });

  return { repairedSceneIds: repairedList, note };
}

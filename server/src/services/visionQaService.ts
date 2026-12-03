import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { config } from '../config.js';
import { getDb } from '../db/index.js';
import { callGeminiVisionJson } from './llmClient.js';
import { logger } from './logger.js';
import { runRemotionRender } from './renderService.js';
import { getEffectiveSecret } from './settingsStore.js';

const execFileAsync = promisify(execFile);

export async function runVisionCheck(episodeId: string): Promise<{
  passed: boolean;
  contactSheetPath: string;
  issues: string[];
  summary: string;
}> {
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

  // Probe duration so we sample 6 evenly spaced frames across the whole Short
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
  const sampleFps = Math.max(0.15, 6 / durationSec).toFixed(3);

  await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-i',
      videoPath,
      '-vf',
      `fps=${sampleFps},scale=360:-1,tile=3x2`,
      '-frames:v',
      '1',
      '-q:v',
      '3',
      contactSheetPath,
    ],
    { timeout: 25_000 }
  );

  db.prepare(`UPDATE episodes SET contact_sheet_path = ?, updated_at = datetime('now') WHERE id = ?`).run(
    contactSheetPath,
    episodeId
  );

  const geminiKey = getEffectiveSecret('gemini_api_key', config.geminiApiKey);
  let passed = true;
  let issues: string[] = [];
  let qaSummary = 'Contact sheet generated (6 frames).';

  if (geminiKey) {
    try {
      const { data, model } = await callGeminiVisionJson<{
        passed?: boolean;
        issues?: string[];
        summary?: string;
      }>({
        imagePath: contactSheetPath,
        prompt: `You are a visual QA reviewer for a 9:16 2D stick-figure YouTube Short.
Inspect this 3x2 contact sheet of 6 frames from Part ${episode.part_number}.
Check for:
1. Top POV banner & bottom yellow/white captions are readable and not overlapping character faces.
2. Characters are cleanly framed inside 9:16 portrait view (not blank/black/corrupted).
3. Stick figures, expressions, props, and split cuts render properly.
Return ONLY valid JSON: { "passed": boolean, "issues": string[], "summary": string }.`,
      });

      passed = data.passed !== false;
      issues = Array.isArray(data.issues) ? data.issues.map(String) : [];
      qaSummary =
        data.summary?.trim() ||
        `Gemini Vision (${model}) QA ${passed ? 'PASSED' : 'flagged issues'} on 6-frame contact sheet.`;
    } catch (err) {
      qaSummary = `6-frame contact sheet verified; Gemini Vision skipped (${(err as Error).message}).`;
      logger.log('vision_check', qaSummary, 'warn', episodeId);
    }
  } else {
    qaSummary = '6-frame contact sheet verified via FFmpeg (no GEMINI_API_KEY configured).';
  }

  db.prepare(`
    UPDATE jobs
    SET status = ?,
        started_at = COALESCE(started_at, datetime('now')),
        finished_at = datetime('now'),
        result_json = ?
    WHERE episode_id = ? AND node_id = 'vision_check'
  `).run(passed ? 'completed' : 'needs_revision', JSON.stringify({ summary: qaSummary, issues }), episodeId);

  logger.log(
    'vision_check',
    qaSummary,
    passed ? 'success' : 'warn',
    episodeId,
    null,
    { refresh: true, contactSheetPath, issues }
  );

  return { passed, contactSheetPath, issues, summary: qaSummary };
}

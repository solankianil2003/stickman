import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { CharacterAppearance, EpisodeRenderProps, SceneRenderSegment } from '@stickman/shared';
import { config } from '../config.js';
import { getDb } from '../db/index.js';
import { getEpisodeRow } from './approvalService.js';
import { logger } from './logger.js';
import { ensureRegistryCharacters } from './storyEngine.js';
import { ensureBackgroundMusicBed } from './ttsService.js';

async function renderInIsolatedNodeWorker(
  renderProps: EpisodeRenderProps,
  outPath: string,
  onProgress: (progress: number) => void
): Promise<void> {
  const workerPath = path.join(config.rootDir, 'server', 'scripts', 'remotion_worker.mjs');
  if (!fs.existsSync(workerPath)) {
    const { renderEpisodeVideo } = await import('@stickman/remotion/render');
    await renderEpisodeVideo(renderProps, outPath, onProgress);
    return;
  }

  const rendersDir = path.dirname(outPath);
  if (!fs.existsSync(rendersDir)) {
    fs.mkdirSync(rendersDir, { recursive: true });
  }
  const propsPath = path.join(rendersDir, `.${renderProps.episodeId}_render_props.json`);
  fs.writeFileSync(propsPath, JSON.stringify(renderProps), 'utf-8');

  try {
    await new Promise<void>((resolve, reject) => {
      // Spawn plain `node` (no tsx/--watch hooks) so Remotion webpack bundling never triggers dev server restarts
      const child = spawn(process.execPath, [workerPath, propsPath, outPath], {
        cwd: config.rootDir,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stderr = '';
      let lineBuf = '';

      child.stdout.on('data', (chunk: Buffer) => {
        lineBuf += chunk.toString('utf-8');
        const lines = lineBuf.split(/\r?\n/);
        lineBuf = lines.pop() ?? '';
        for (const line of lines) {
          if (line.startsWith('PROGRESS:')) {
            const val = parseFloat(line.slice('PROGRESS:'.length));
            if (Number.isFinite(val)) onProgress(val);
          }
        }
      });

      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf-8');
      });

      child.on('error', (err) => reject(err));
      child.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(stderr.trim() || `Remotion worker exited with code ${code}`));
        }
      });
    });
  } finally {
    fs.rmSync(propsPath, { force: true });
  }
}

function inferPropLabel(
  text: string,
  fallbackTitle: string,
  prop: SceneRenderSegment['prop']
): string | undefined {
  if (prop !== 'check_receipt' && prop !== 'folder') return undefined;
  const dollarMatch =
    text.match(/\$[0-9][0-9,]*(?:\.[0-9]{2})?/) ||
    fallbackTitle.match(/\$[0-9][0-9,]*(?:\.[0-9]{2})?/);
  if (dollarMatch) return dollarMatch[0];
  if (prop === 'check_receipt') {
    if (/citation|fine|ticket/i.test(`${text} ${fallbackTitle}`)) return 'FINE';
    if (/invoice|bill|rent/i.test(`${text} ${fallbackTitle}`)) return 'BILL';
    return 'NOTICE';
  }
  return /hoa|lease|audit|log|record/i.test(`${text} ${fallbackTitle}`) ? 'LOG' : 'CASE';
}

export function buildRenderPropsForEpisode(episodeId: string): EpisodeRenderProps {
  const episode = getEpisodeRow(episodeId);
  const characters: CharacterAppearance[] = ensureRegistryCharacters(episode.series_id);
  const titleContext = `${episode.title} ${episode.hook} ${episode.pov_header}`;
  const enrichScenes = (segments: SceneRenderSegment[]): SceneRenderSegment[] =>
    segments.map((seg) => ({
      ...seg,
      prop_label: seg.prop_label || inferPropLabel(seg.dialogue, titleContext, seg.prop),
    }));

  if (episode.audio_manifest_path && fs.existsSync(episode.audio_manifest_path)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(episode.audio_manifest_path, 'utf-8')) as {
        fps?: number;
        segments?: SceneRenderSegment[];
      };
      if (Array.isArray(manifest.segments) && manifest.segments.length > 0) {
        return {
          episodeId: episode.id,
          partNumber: episode.part_number,
          isFinalPart: Boolean(episode.is_final_part),
          title: episode.title,
          povHeader: episode.pov_header || episode.title,
          fps: manifest.fps || 30,
          width: 1080,
          height: 1920,
          characters,
          scenes: enrichScenes(manifest.segments),
        };
      }
    } catch {
      // fall back to script_json timing estimation
    }
  }

  const rawScenes = episode.script_json
    ? (JSON.parse(episode.script_json) as Array<
        Omit<SceneRenderSegment, 'startFrame' | 'durationInFrames'>
      >)
    : [];

  let cursor = 0;
  const fps = 30;
  const scenes: SceneRenderSegment[] = rawScenes.map((sc) => {
    const wordCount = sc.dialogue.trim().split(/\s+/).filter(Boolean).length;
    const durationInFrames = Math.max(60, Math.min(180, Math.round((wordCount / 2.6 + 0.8) * fps)));
    const seg: SceneRenderSegment = {
      ...sc,
      startFrame: cursor,
      durationInFrames,
    };
    cursor += durationInFrames;
    return seg;
  });

  return {
    episodeId: episode.id,
    partNumber: episode.part_number,
    isFinalPart: Boolean(episode.is_final_part),
    title: episode.title,
    povHeader: episode.pov_header || episode.title,
    fps,
    width: 1080,
    height: 1920,
    characters,
    scenes: enrichScenes(scenes),
  };
}

export async function runRemotionRender(
  episodeId: string,
  options: { useSample?: boolean } = {}
): Promise<{ videoPath: string; summary: string }> {
  const db = getDb();
  const episode = getEpisodeRow(episodeId);

  const { SAMPLE_EPISODE_PROPS } = await import('@stickman/remotion/sample');

  let renderProps = buildRenderPropsForEpisode(episodeId);
  if (options.useSample || renderProps.scenes.length === 0) {
    renderProps = {
      ...SAMPLE_EPISODE_PROPS,
      episodeId: episode.id,
      partNumber: episode.part_number,
      isFinalPart: Boolean(episode.is_final_part),
      title: options.useSample ? SAMPLE_EPISODE_PROPS.title : episode.title,
      povHeader: options.useSample
        ? SAMPLE_EPISODE_PROPS.povHeader
        : episode.pov_header || episode.title,
    };
  }

  try {
    renderProps.bgmPath = await ensureBackgroundMusicBed(
      renderProps.isFinalPart ? 'karma' : 'suspense'
    );
  } catch {
    renderProps.bgmPath = null;
  }

  const rendersDir = path.join(config.dataDir, 'renders');
  const outPath = path.join(rendersDir, `${episode.id}_stickman.mp4`);

  logger.log(
    'remotion_render',
    `Rendering 1080x1920 Remotion stickman MP4 for Part ${episode.part_number} (${renderProps.scenes.length} scenes)...`,
    'info',
    episode.id
  );

  let lastLoggedPct = -1;
  await renderInIsolatedNodeWorker(renderProps, outPath, (progress) => {
    const pct = Math.round(progress * 100);
    if (pct >= lastLoggedPct + 25 && pct > 0 && pct < 100) {
      lastLoggedPct = pct;
      logger.log(
        'remotion_render',
        `Remotion render progress: ${pct}%`,
        'info',
        episode.id
      );
    }
  });

  const summary = `Rendered ${path.basename(outPath)} (1080x1920 @ 30fps)`;
  db.prepare(`
    UPDATE episodes
    SET video_path = ?,
        status = 'qa_checking',
        updated_at = datetime('now')
    WHERE id = ?
  `).run(outPath, episode.id);

  db.prepare(`
    UPDATE jobs
    SET status = 'completed',
        started_at = COALESCE(started_at, datetime('now')),
        finished_at = datetime('now'),
        result_json = ?
    WHERE episode_id = ? AND node_id = 'remotion_render'
  `).run(JSON.stringify({ summary, videoPath: outPath }), episode.id);

  logger.log('remotion_render', summary, 'success', episode.id, null, {
    refresh: true,
    videoPath: outPath,
  });

  return { videoPath: outPath, summary };
}

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  CharacterAppearance,
  DirectorScene,
  LipSyncFrame,
  MouthShape,
  SceneRenderSegment,
  SfxId,
  WordTiming,
} from '@stickman/shared';
import { config } from '../config.js';
import { getDb } from '../db/index.js';
import { logger } from './logger.js';
import { ensureRegistryCharacters } from './storyEngine.js';

const execFileAsync = promisify(execFile);

function findPythonExecutable(): string {
  const candidates = [
    'C:\\Python312\\python.exe',
    'C:\\Python311\\python.exe',
    'C:\\Python313\\python.exe',
    'python',
  ];
  for (const c of candidates) {
    if (c === 'python' || fs.existsSync(c)) {
      return c;
    }
  }
  return 'python';
}

function inferWordMouth(word: string): MouthShape {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 'closed';
  if (/(oo|oh|ow|ou|o)/.test(clean)) return 'round_o';
  if (/(a|ah|ai|ay|eh|i)/.test(clean)) return 'wide_open';
  return 'small_open';
}

async function ensureSfxWav(sfx: SfxId): Promise<string | null> {
  if (sfx === 'none') return null;

  const sfxDir = path.join(config.dataDir, 'sfx');
  if (!fs.existsSync(sfxDir)) {
    fs.mkdirSync(sfxDir, { recursive: true });
  }
  const outPath = path.join(sfxDir, `${sfx}.wav`);
  if (fs.existsSync(outPath)) {
    return outPath;
  }

  let lavfiExpr = '';
  let duration = '0.35';
  if (sfx === 'pop') {
    lavfiExpr = 'sine=frequency=580:duration=0.12';
    duration = '0.12';
  } else if (sfx === 'vine_boom') {
    lavfiExpr = 'sine=frequency=68:duration=0.55';
    duration = '0.55';
  } else if (sfx === 'whoosh') {
    lavfiExpr = 'anoisesrc=d=0.32:c=pink:a=0.35';
    duration = '0.32';
  } else if (sfx === 'phone_ring') {
    lavfiExpr = 'sine=frequency=880:duration=0.45';
    duration = '0.45';
  }

  const filter =
    sfx === 'vine_boom'
      ? 'afade=t=out:st=0.1:d=0.45,volume=0.55'
      : sfx === 'whoosh'
        ? 'bandpass=f=900:w=600,afade=t=in:st=0:d=0.1,afade=t=out:st=0.16:d=0.16,volume=0.45'
        : sfx === 'phone_ring'
          ? 'tremolo=f=16:d=0.8,afade=t=out:st=0.3:d=0.15,volume=0.25'
          : 'afade=t=out:st=0.04:d=0.08,volume=0.35';

  await execFileAsync(
    'ffmpeg',
    ['-y', '-f', 'lavfi', '-i', lavfiExpr, '-t', duration, '-af', filter, '-ar', '44100', '-ac', '2', outPath],
    { timeout: 15_000 }
  );

  return outPath;
}

async function probeDurationMs(audioPath: string): Promise<number> {
  const { stdout } = await execFileAsync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', audioPath],
    { timeout: 10_000 }
  );
  const sec = parseFloat(stdout.trim());
  return Number.isFinite(sec) ? Math.round(sec * 1000) : 2000;
}

async function extractAmplitudeFrames(
  audioPath: string,
  words: WordTiming[],
  fps: number
): Promise<LipSyncFrame[]> {
  const tempPcm = `${audioPath}.pcm`;
  await execFileAsync(
    'ffmpeg',
    ['-y', '-i', audioPath, '-f', 's16le', '-ac', '1', '-ar', '8000', tempPcm],
    { timeout: 15_000 }
  );

  const raw = fs.readFileSync(tempPcm);
  fs.rmSync(tempPcm, { force: true });

  const totalSamples = Math.floor(raw.length / 2);
  const samplesPerFrame = Math.floor(8000 / fps);
  const frameMs = 1000 / fps;
  const frames: LipSyncFrame[] = [];

  for (let frameIdx = 0; frameIdx * samplesPerFrame < totalSamples; frameIdx++) {
    const startSample = frameIdx * samplesPerFrame;
    const endSample = Math.min(totalSamples, startSample + samplesPerFrame);
    let sumSq = 0;
    for (let i = startSample; i < endSample; i++) {
      const sample = raw.readInt16LE(i * 2) / 32768;
      sumSq += sample * sample;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, endSample - startSample));
    const amplitude = Math.min(1, rms * 3.8);

    const startMs = Math.round(frameIdx * frameMs);
    const endMs = Math.round((frameIdx + 1) * frameMs);
    const midMs = (startMs + endMs) / 2;
    const activeWord = words.find((w) => midMs >= w.startMs && midMs <= w.endMs);

    let mouth: MouthShape = 'closed';
    if (amplitude >= 0.08) {
      if (amplitude < 0.25) {
        mouth = 'small_open';
      } else {
        mouth = activeWord?.mouthShape ?? 'wide_open';
      }
    } else if (activeWord) {
      mouth = 'small_open';
    }

    frames.push({ startMs, endMs, mouth, amplitude: Number(amplitude.toFixed(3)) });
  }

  return frames;
}

export async function runTtsAndLipSync(episodeId: string): Promise<{
  manifestPath: string;
  segments: SceneRenderSegment[];
  totalDurationSec: number;
  summary: string;
}> {
  const db = getDb();
  const episode = db.prepare(`SELECT * FROM episodes WHERE id = ?`).get(episodeId) as
    | { id: string; series_id: string; part_number: number; script_json: string | null }
    | undefined;

  if (!episode) {
    throw new Error(`Episode "${episodeId}" not found.`);
  }
  if (!episode.script_json) {
    throw new Error(`Episode "${episodeId}" has no script_json yet. Run Script & Directing first.`);
  }

  const scenes = JSON.parse(episode.script_json) as DirectorScene[];
  const characters: CharacterAppearance[] = ensureRegistryCharacters(episode.series_id);

  const audioDir = path.join(config.dataDir, 'audio', episodeId);
  if (!fs.existsSync(audioDir)) {
    fs.mkdirSync(audioDir, { recursive: true });
  }

  const scriptPath = path.join(config.rootDir, 'server', 'scripts', 'edge_tts_synth.py');
  const pythonExe = findPythonExecutable();
  const fps = 30;
  const leadPadMs = 160; // subtle 5-frame cut-in hold before speech begins
  const tailPauseMs = 450; // natural 0.45s reaction beat hold between lines

  logger.log(
    'tts_lipsync',
    `Synthesizing Edge-TTS voices & extracting WordBoundary lip-sync for ${scenes.length} scenes...`,
    'info',
    episodeId
  );

  const segments: SceneRenderSegment[] = [];
  let cursorFrame = 0;

  for (const scene of scenes) {
    const speakerChar = characters.find(
      (c) => c.name.toLowerCase() === scene.active_speaker.toLowerCase()
    );
    const voiceId = speakerChar?.voice_id || 'en-US-JennyNeural';

    const txtFile = path.join(audioDir, `${scene.scene_id}.txt`);
    const rawMp3 = path.join(audioDir, `${scene.scene_id}_speech.mp3`);
    const metaJson = path.join(audioDir, `${scene.scene_id}_words.json`);
    const finalMp3 = path.join(audioDir, `${scene.scene_id}_mix.mp3`);

    fs.writeFileSync(txtFile, scene.dialogue, 'utf-8');

    await execFileAsync(pythonExe, [scriptPath, txtFile, voiceId, rawMp3, metaJson], {
      timeout: 30_000,
    });

    const metaParsed = JSON.parse(fs.readFileSync(metaJson, 'utf-8')) as {
      words: Array<{ word: string; startMs: number; endMs: number }>;
    };

    // Shift word timings by leadPadMs so they match the padded/mixed track
    const words: WordTiming[] = metaParsed.words.map((w) => ({
      word: w.word,
      startMs: w.startMs + leadPadMs,
      endMs: w.endMs + leadPadMs,
      mouthShape: inferWordMouth(w.word),
    }));

    const sfxPath = await ensureSfxWav(scene.sfx);

    if (sfxPath) {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-i',
          rawMp3,
          '-i',
          sfxPath,
          '-filter_complex',
          `[0:a]adelay=${leadPadMs}|${leadPadMs},apad=pad_dur=${(tailPauseMs / 1000).toFixed(2)}[voice];[1:a]volume=0.32[fx];[voice][fx]amix=inputs=2:duration=first:normalize=0[out]`,
          '-map',
          '[out]',
          '-ar',
          '44100',
          '-ac',
          '2',
          '-c:a',
          'libmp3lame',
          '-b:a',
          '160k',
          finalMp3,
        ],
        { timeout: 25_000 }
      );
    } else {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-i',
          rawMp3,
          '-af',
          `adelay=${leadPadMs}|${leadPadMs},apad=pad_dur=${(tailPauseMs / 1000).toFixed(2)}`,
          '-ar',
          '44100',
          '-ac',
          '2',
          '-c:a',
          'libmp3lame',
          '-b:a',
          '160k',
          finalMp3,
        ],
        { timeout: 25_000 }
      );
    }

    const totalMs = await probeDurationMs(finalMp3);
    const durationInFrames = Math.max(30, Math.ceil((totalMs / 1000) * fps));
    const lipSync = await extractAmplitudeFrames(finalMp3, words, fps);

    segments.push({
      ...scene,
      startFrame: cursorFrame,
      durationInFrames,
      audioPath: finalMp3,
      words,
      lipSync,
    });

    cursorFrame += durationInFrames;
  }

  const manifestPath = path.join(audioDir, 'audio_manifest.json');
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({ episodeId, fps, totalFrames: cursorFrame, segments }, null, 2),
    'utf-8'
  );

  const totalDurationSec = Number((cursorFrame / fps).toFixed(2));

  db.prepare(`
    UPDATE episodes
    SET audio_manifest_path = ?,
        status = 'rendering',
        updated_at = datetime('now')
    WHERE id = ?
  `).run(manifestPath, episodeId);

  const summary = `Synthesized ${segments.length} Edge-TTS scenes (${totalDurationSec}s total) with WordBoundary lip-sync.`;
  db.prepare(`
    UPDATE jobs
    SET status = 'completed',
        started_at = COALESCE(started_at, datetime('now')),
        finished_at = datetime('now'),
        result_json = ?
    WHERE episode_id = ? AND node_id = 'tts_lipsync'
  `).run(JSON.stringify({ summary, manifestPath, totalDurationSec }), episodeId);

  logger.log('tts_lipsync', summary, 'success', episodeId, null, { refresh: true });

  return { manifestPath, segments, totalDurationSec, summary };
}

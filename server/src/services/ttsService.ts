import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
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
import { getEffectiveSecret, getStudioSettings } from './settingsStore.js';
import { ensureRegistryCharacters } from './storyEngine.js';

const execFileAsync = promisify(execFile);

const ELEVENLABS_VOICE_MAP: Record<string, string> = {
  'en-US-AvaMultilingualNeural': '21m00Tcm4TlvDq8ikWAM', // Rachel
  'en-US-JennyNeural': 'EXAVITQu4vr4xnSDxMaL', // Bella / Sarah
  'en-US-AriaNeural': '9BWtsMINqrJLrRacOk9x', // Aria
  'en-US-EmmaMultilingualNeural': 'XrExE9yKIg1WjnnlVkGX', // Matilda
  'en-US-MichelleNeural': 'MF3mGyEYCl7XYWbV9V6O', // Elli
  'en-US-AndrewMultilingualNeural': 'pNInz6obpgDQGcFmaJgB', // Adam
  'en-US-GuyNeural': 'TxGEqnHWrfWFTfGW9XjX', // Josh
  'en-US-ChristopherNeural': 'TxGEqnHWrfWFTfGW9XjX',
  'en-US-BrianMultilingualNeural': 'IKne3meq5aSn9XLyUdCD', // Charlie
  'en-US-SteffanNeural': 'ErXwobaYiN019PkySvjV', // Antoni
  'en-US-EricNeural': 'VR6AewLTigWG4xSOukaG', // Arnold
  'en-US-RogerNeural': 'onwK4e9ZLuTAKqWW03F9', // Daniel
};

function findPythonExecutable(): string {
  const candidates = [
    'C:\\Python312\\python.exe',
    'C:\\Python311\\python.exe',
    'C:\\Python313\\python.exe',
    '/usr/bin/python3',
    'python',
    'python3',
  ];
  for (const c of candidates) {
    if (c === 'python3' || c === 'python' || fs.existsSync(c)) {
      return c;
    }
  }
  return 'python';
}

function getFallbackEdgeVoice(voiceId: string): string {
  const lower = voiceId.toLowerCase();
  if (/guy|christopher|andrew|brian|steffan|eric|roger|davis/.test(lower)) {
    return 'en-US-GuyNeural';
  }
  return 'en-US-JennyNeural';
}

function inferWordMouth(word: string): MouthShape {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 'closed';
  if (/(oo|oh|ow|ou|o|w)/.test(clean)) return 'round_o';
  if (/(ee|ea|ch|sh|th|s|z|t|d|i)/.test(clean) && !/(a|ah|ai)/.test(clean)) return 'teeth_grit';
  if (/(a|ah|ai|ay|eh)/.test(clean)) return 'wide_open';
  return 'small_open';
}

async function synthesizeWithNodeEdgeTts(
  text: string,
  voiceId: string,
  outMp3Path: string
): Promise<Array<{ word: string; startMs: number; endMs: number }>> {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voiceId, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, {
    wordBoundaryEnabled: true,
  });

  const { audioStream, metadataStream } = tts.toStream(text);
  const chunks: Buffer[] = [];
  const words: Array<{ word: string; startMs: number; endMs: number }> = [];

  audioStream.on('data', (chunk: Buffer) => {
    chunks.push(Buffer.from(chunk));
  });

  let metaBuffer = '';
  const parseBalancedObjects = (chunkText: string) => {
    metaBuffer += chunkText;
    let depth = 0;
    let startIdx = -1;
    let inString = false;
    let escaped = false;
    let consumedUntil = 0;

    for (let i = 0; i < metaBuffer.length; i++) {
      const ch = metaBuffer[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        if (depth === 0) startIdx = i;
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0 && startIdx >= 0) {
          const jsonSlice = metaBuffer.slice(startIdx, i + 1);
          consumedUntil = i + 1;
          startIdx = -1;
          try {
            const parsed = JSON.parse(jsonSlice) as {
              Metadata?: Array<{
                Type?: string;
                Data?: {
                  Offset?: number;
                  Duration?: number;
                  text?: { Text?: string };
                };
              }>;
            };
            for (const item of parsed.Metadata ?? []) {
              if (item.Type === 'WordBoundary' && item.Data?.text?.Text) {
                const startMs = Math.round((item.Data.Offset ?? 0) / 10_000);
                const durMs = Math.max(60, Math.round((item.Data.Duration ?? 1_200_000) / 10_000));
                words.push({
                  word: item.Data.text.Text,
                  startMs,
                  endMs: startMs + durMs,
                });
              }
            }
          } catch {
            // ignore malformed metadata packet
          }
        }
      }
    }

    if (consumedUntil > 0) {
      metaBuffer = metaBuffer.slice(consumedUntil);
    }
  };

  metadataStream?.on('data', (raw: Buffer | string) => {
    const str = typeof raw === 'string' ? raw : raw.toString('utf-8');
    parseBalancedObjects(str);
  });

  await new Promise<void>((resolve, reject) => {
    audioStream.on('end', () => resolve());
    audioStream.on('error', (err: Error) => reject(err));
  });

  const audioBuf = Buffer.concat(chunks);
  if (audioBuf.length < 256) {
    throw new Error('Node Edge-TTS returned empty audio stream.');
  }
  fs.writeFileSync(outMp3Path, audioBuf);
  return words;
}

function buildWordsFromElevenLabsAlignment(
  dialogue: string,
  alignment?: {
    characters?: string[];
    character_start_times_seconds?: number[];
    character_end_times_seconds?: number[];
  }
): Array<{ word: string; startMs: number; endMs: number }> {
  const chars = alignment?.characters ?? [];
  const starts = alignment?.character_start_times_seconds ?? [];
  const ends = alignment?.character_end_times_seconds ?? [];

  if (chars.length === 0 || chars.length !== starts.length) {
    return [];
  }

  const words: Array<{ word: string; startMs: number; endMs: number }> = [];
  let buf = '';
  let wStart = -1;
  let wEnd = 0;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (/\s/.test(ch)) {
      if (buf.length > 0 && wStart >= 0) {
        words.push({
          word: buf,
          startMs: Math.round(wStart * 1000),
          endMs: Math.max(Math.round(wStart * 1000) + 60, Math.round(wEnd * 1000)),
        });
        buf = '';
        wStart = -1;
      }
    } else {
      if (wStart < 0) wStart = starts[i] ?? 0;
      wEnd = ends[i] ?? starts[i] ?? wStart + 0.08;
      buf += ch;
    }
  }
  if (buf.length > 0 && wStart >= 0) {
    words.push({
      word: buf,
      startMs: Math.round(wStart * 1000),
      endMs: Math.max(Math.round(wStart * 1000) + 60, Math.round(wEnd * 1000)),
    });
  }

  if (words.length > 0) return words;

  const tokens = dialogue.trim().split(/\s+/).filter(Boolean);
  return tokens.map((w, idx) => ({
    word: w,
    startMs: idx * 240,
    endMs: idx * 240 + 190,
  }));
}

async function synthesizeWithElevenLabs(
  text: string,
  voiceId: string,
  apiKey: string,
  outMp3Path: string
): Promise<Array<{ word: string; startMs: number; endMs: number }>> {
  const resolvedId = ELEVENLABS_VOICE_MAP[voiceId] || (/^[a-zA-Z0-9]{15,}$/.test(voiceId) ? voiceId : '21m00Tcm4TlvDq8ikWAM');
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(resolvedId)}/with-timestamps`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': apiKey,
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_turbo_v2_5',
        voice_settings: {
          stability: 0.42,
          similarity_boost: 0.78,
          style: 0.35,
          use_speaker_boost: true,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ElevenLabs HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    audio_base64?: string;
    alignment?: {
      characters?: string[];
      character_start_times_seconds?: number[];
      character_end_times_seconds?: number[];
    };
  };

  if (!data.audio_base64) {
    throw new Error('ElevenLabs returned no audio_base64');
  }

  fs.writeFileSync(outMp3Path, Buffer.from(data.audio_base64, 'base64'));
  return buildWordsFromElevenLabsAlignment(text, data.alignment);
}

async function synthesizeWithKokoro(
  text: string,
  voiceId: string,
  endpoint: string,
  outMp3Path: string
): Promise<Array<{ word: string; startMs: number; endMs: number }>> {
  const kokoroVoice = /guy|christopher|andrew|brian|steffan|eric|roger/i.test(voiceId)
    ? 'am_adam'
    : 'af_bella';
  const url = `${endpoint.replace(/\/$/, '')}/v1/audio/speech`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'kokoro',
      input: text,
      voice: kokoroVoice,
      response_format: 'mp3',
    }),
  });
  if (!res.ok) {
    throw new Error(`Kokoro HTTP ${res.status}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outMp3Path, buf);
  const totalMs = await probeDurationMs(outMp3Path);
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  const step = Math.round(totalMs / Math.max(1, tokens.length));
  return tokens.map((w, i) => ({
    word: w,
    startMs: i * step,
    endMs: Math.max(i * step + 60, (i + 1) * step - 20),
  }));
}

async function ensureSfxWav(sfx: SfxId): Promise<string | null> {
  if (sfx === 'none') return null;

  const sfxDir = path.join(config.dataDir, 'sfx');
  if (!fs.existsSync(sfxDir)) {
    fs.mkdirSync(sfxDir, { recursive: true });
  }
  const outPath = path.join(sfxDir, `${sfx}_v2.wav`);
  if (fs.existsSync(outPath)) {
    return outPath;
  }

  if (sfx === 'phone_ring') {
    // Classic warm North American dual-tone office/cell trill burst
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=0.95',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=480:duration=0.95',
        '-filter_complex',
        '[0:a][1:a]amix=inputs=2:duration=shortest,tremolo=f=20:d=0.92,afade=t=in:st=0:d=0.04,afade=t=out:st=0.75:d=0.2,volume=0.35[out]',
        '-map',
        '[out]',
        '-ar',
        '44100',
        '-ac',
        '2',
        outPath,
      ],
      { timeout: 15_000 }
    );
    return outPath;
  }

  if (sfx === 'keyboard_typing') {
    // Crisp mechanical/office keyboard clack burst
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'anoisesrc=d=1.05:c=white:a=0.45',
        '-af',
        'bandpass=f=2400:w=1400,tremolo=f=14:d=0.98,afade=t=in:st=0:d=0.03,afade=t=out:st=0.88:d=0.17,volume=0.42',
        '-ar',
        '44100',
        '-ac',
        '2',
        outPath,
      ],
      { timeout: 15_000 }
    );
    return outPath;
  }

  if (sfx === 'paper_rustle') {
    // Crisp high-mid filtered receipt/paper rustle burst
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'anoisesrc=d=0.52:c=pink:a=0.48',
        '-af',
        'highpass=f=1800,lowpass=f=6800,tremolo=f=9:d=0.72,afade=t=in:st=0:d=0.04,afade=t=out:st=0.34:d=0.18,volume=0.45',
        '-ar',
        '44100',
        '-ac',
        '2',
        outPath,
      ],
      { timeout: 15_000 }
    );
    return outPath;
  }

  if (sfx === 'door_knock') {
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=115:duration=0.45',
        '-af',
        'tremolo=f=8:d=0.95,lowpass=f=420,afade=t=out:st=0.3:d=0.15,volume=0.5',
        '-ar',
        '44100',
        '-ac',
        '2',
        outPath,
      ],
      { timeout: 15_000 }
    );
    return outPath;
  }

  if (sfx === 'notification_ping') {
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=987.77:duration=0.14',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=1318.51:duration=0.28',
        '-filter_complex',
        '[0:a]afade=t=out:st=0.06:d=0.08[a0];[1:a]adelay=90|90,afade=t=out:st=0.12:d=0.16[a1];[a0][a1]amix=inputs=2:duration=longest,volume=0.38[out]',
        '-map',
        '[out]',
        '-ar',
        '44100',
        '-ac',
        '2',
        outPath,
      ],
      { timeout: 15_000 }
    );
    return outPath;
  }

  if (sfx === 'cash_register') {
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=1568:duration=0.18',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=2093:duration=0.35',
        '-filter_complex',
        '[0:a]afade=t=out:st=0.06:d=0.12[a0];[1:a]adelay=70|70,afade=t=out:st=0.12:d=0.22[a1];[a0][a1]amix=inputs=2:duration=longest,volume=0.34[out]',
        '-map',
        '[out]',
        '-ar',
        '44100',
        '-ac',
        '2',
        outPath,
      ],
      { timeout: 15_000 }
    );
    return outPath;
  }

  let lavfiExpr = 'sine=frequency=560:duration=0.12';
  let duration = '0.12';
  let filter = 'afade=t=out:st=0.04:d=0.08,volume=0.28';

  if (sfx === 'vine_boom') {
    lavfiExpr = 'sine=frequency=65:duration=0.5';
    duration = '0.5';
    filter = 'afade=t=out:st=0.1:d=0.4,volume=0.48';
  } else if (sfx === 'whoosh') {
    lavfiExpr = 'anoisesrc=d=0.28:c=pink:a=0.35';
    duration = '0.28';
    filter = 'bandpass=f=950:w=600,afade=t=in:st=0:d=0.08,afade=t=out:st=0.14:d=0.14,volume=0.38';
  } else if (sfx === 'door_slam') {
    lavfiExpr = 'anoisesrc=d=0.32:c=brown:a=0.7';
    duration = '0.32';
    filter = 'lowpass=f=320,afade=t=out:st=0.05:d=0.27,volume=0.65';
  } else if (sfx === 'camera_shutter') {
    lavfiExpr = 'anoisesrc=d=0.14:c=white:a=0.55';
    duration = '0.14';
    filter = 'highpass=f=1800,tremolo=f=22:d=0.95,afade=t=out:st=0.04:d=0.1,volume=0.42';
  }

  await execFileAsync(
    'ffmpeg',
    ['-y', '-f', 'lavfi', '-i', lavfiExpr, '-t', duration, '-af', filter, '-ar', '44100', '-ac', '2', outPath],
    { timeout: 15_000 }
  );

  return outPath;
}

export async function ensureBackgroundMusicBed(mood: 'suspense' | 'karma' = 'suspense'): Promise<string> {
  const sfxDir = path.join(config.dataDir, 'sfx');
  if (!fs.existsSync(sfxDir)) {
    fs.mkdirSync(sfxDir, { recursive: true });
  }
  const outPath = path.join(sfxDir, `bgm_${mood}_v1.mp3`);
  if (fs.existsSync(outPath)) {
    return outPath;
  }

  // Subtle warm pulse + low pad loop mixed cleanly underneath US dialogue (-22dB equivalent when played at 0.13 volume)
  const filterGraph =
    mood === 'karma'
      ? '[0:a][1:a][2:a]amix=inputs=3:duration=shortest,tremolo=f=2.2:d=0.35,lowpass=f=760,afade=t=in:st=0:d=0.4,afade=t=out:st=11.4:d=0.6,volume=0.42[out]'
      : '[0:a][1:a][2:a]amix=inputs=3:duration=shortest,tremolo=f=2.8:d=0.42,lowpass=f=620,afade=t=in:st=0:d=0.4,afade=t=out:st=11.4:d=0.6,volume=0.42[out]';

  const freqA = mood === 'karma' ? '130.81' : '110.00';
  const freqB = mood === 'karma' ? '196.00' : '155.56';
  const freqC = mood === 'karma' ? '261.63' : '220.00';

  await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-f',
      'lavfi',
      '-i',
      `sine=frequency=${freqA}:duration=12`,
      '-f',
      'lavfi',
      '-i',
      `sine=frequency=${freqB}:duration=12`,
      '-f',
      'lavfi',
      '-i',
      `sine=frequency=${freqC}:duration=12`,
      '-filter_complex',
      filterGraph,
      '-map',
      '[out]',
      '-ar',
      '44100',
      '-ac',
      '2',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '128k',
      outPath,
    ],
    { timeout: 20_000 }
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
  return Number.isFinite(sec) ? Math.round(sec * 1000) : 1800;
}

async function extractAmplitudeFrames(
  audioPath: string,
  words: WordTiming[],
  fps: number,
  isReactionBeat = false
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
    if (!isReactionBeat) {
      if (amplitude >= 0.08) {
        if (amplitude < 0.24) {
          mouth = activeWord?.mouthShape === 'teeth_grit' ? 'teeth_grit' : 'small_open';
        } else {
          mouth = activeWord?.mouthShape ?? 'wide_open';
        }
      } else if (activeWord) {
        mouth = activeWord.mouthShape === 'teeth_grit' ? 'teeth_grit' : 'small_open';
      }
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
  const settings = getStudioSettings();
  const elevenKey = getEffectiveSecret('elevenlabs_api_key', config.elevenlabsApiKey);

  const audioDir = path.join(config.dataDir, 'audio', episodeId);
  if (!fs.existsSync(audioDir)) {
    fs.mkdirSync(audioDir, { recursive: true });
  }

  const pyScriptPath = path.join(config.rootDir, 'server', 'scripts', 'edge_tts_synth.py');
  const pythonExe = findPythonExecutable();
  const fps = 30;
  const leadPadMs = 85;
  const tailPauseMs = 190;

  logger.log(
    'tts_lipsync',
    `Synthesizing voices (${settings.tts_provider}) & foley SFX for ${scenes.length} beats...`,
    'info',
    episodeId
  );

  const segments: SceneRenderSegment[] = [];
  let cursorFrame = 0;

  for (const scene of scenes) {
    const speakerChar = characters.find(
      (c) => c.name.toLowerCase() === scene.active_speaker.toLowerCase()
    );
    const voiceId = speakerChar?.voice_id || 'en-US-AvaMultilingualNeural';
    const isReactionBeat = Boolean(scene.is_reaction_beat || !scene.dialogue.trim());

    const txtFile = path.join(audioDir, `${scene.scene_id}.txt`);
    const rawMp3 = path.join(audioDir, `${scene.scene_id}_speech.mp3`);
    const metaJson = path.join(audioDir, `${scene.scene_id}_words.json`);
    const finalMp3 = path.join(audioDir, `${scene.scene_id}_mix.mp3`);

    fs.writeFileSync(txtFile, scene.dialogue || '', 'utf-8');

    let rawWords: Array<{ word: string; startMs: number; endMs: number }> = [];

    if (isReactionBeat) {
      const beatSec = Math.max(0.7, Math.min(2.0, (scene.duration_ms ?? 1050) / 1000));
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-f',
          'lavfi',
          '-i',
          `anullsrc=r=44100:cl=stereo:d=${beatSec.toFixed(2)}`,
          '-ar',
          '44100',
          '-ac',
          '2',
          '-c:a',
          'libmp3lame',
          '-b:a',
          '128k',
          rawMp3,
        ],
        { timeout: 15_000 }
      );
      rawWords = [];
      fs.writeFileSync(metaJson, JSON.stringify({ voice: 'silent_beat', words: [] }), 'utf-8');
    } else {
      let synthesized = false;

      if (settings.tts_provider === 'elevenlabs' && elevenKey) {
        try {
          rawWords = await synthesizeWithElevenLabs(scene.dialogue, voiceId, elevenKey, rawMp3);
          synthesized = true;
        } catch (err) {
          logger.log(
            'tts_lipsync',
            `ElevenLabs failed for ${scene.scene_id} (${(err as Error).message}); falling back to Neural Edge-TTS.`,
            'warn',
            episodeId
          );
        }
      } else if (settings.tts_provider === 'kokoro' && settings.kokoro_endpoint) {
        try {
          rawWords = await synthesizeWithKokoro(
            scene.dialogue,
            voiceId,
            settings.kokoro_endpoint,
            rawMp3
          );
          synthesized = true;
        } catch (err) {
          logger.log(
            'tts_lipsync',
            `Kokoro failed for ${scene.scene_id} (${(err as Error).message}); falling back to Neural Edge-TTS.`,
            'warn',
            episodeId
          );
        }
      }

      if (!synthesized) {
        const candidateVoices = Array.from(new Set([voiceId, getFallbackEdgeVoice(voiceId)]));
        let lastErr: unknown = null;

        for (const v of candidateVoices) {
          for (let attempt = 1; attempt <= 2; attempt++) {
            try {
              rawWords = await synthesizeWithNodeEdgeTts(scene.dialogue, v, rawMp3);
              synthesized = true;
              break;
            } catch (nodeErr) {
              lastErr = nodeErr;
              await new Promise((r) => setTimeout(r, 450));
            }
          }
          if (synthesized) break;

          if (fs.existsSync(pyScriptPath)) {
            try {
              await execFileAsync(pythonExe, [pyScriptPath, txtFile, v, rawMp3, metaJson], {
                timeout: 25_000,
              });
              const parsed = JSON.parse(fs.readFileSync(metaJson, 'utf-8')) as {
                words: Array<{ word: string; startMs: number; endMs: number }>;
              };
              if (fs.existsSync(rawMp3) && fs.statSync(rawMp3).size > 256) {
                rawWords = parsed.words;
                synthesized = true;
                break;
              }
            } catch (pyErr) {
              lastErr = pyErr;
            }
          }
        }

        if (!synthesized) {
          const errMsg = lastErr instanceof Error ? lastErr.message.split('\n')[0] : 'Unknown TTS error';
          throw new Error(`Neural TTS failed for ${scene.scene_id} (${voiceId}): ${errMsg}`);
        }
      }

      fs.writeFileSync(
        metaJson,
        JSON.stringify({ voice: voiceId, words: rawWords, audioBytes: fs.statSync(rawMp3).size }),
        'utf-8'
      );
    }

    const words: WordTiming[] = isReactionBeat
      ? []
      : rawWords.map((w) => ({
          word: w.word,
          startMs: w.startMs + leadPadMs,
          endMs: w.endMs + leadPadMs,
          mouthShape: inferWordMouth(w.word),
        }));

    const sfxPath = await ensureSfxWav(scene.sfx);

    if (isReactionBeat) {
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
            `[0:a]volume=1.0[bed];[1:a]volume=0.85[fx];[bed][fx]amix=inputs=2:duration=first:normalize=0[out]`,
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
        fs.copyFileSync(rawMp3, finalMp3);
      }
    } else if (sfxPath) {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-i',
          rawMp3,
          '-i',
          sfxPath,
          '-filter_complex',
          `[0:a]adelay=${leadPadMs}|${leadPadMs},apad=pad_dur=${(tailPauseMs / 1000).toFixed(2)}[voice];[1:a]volume=0.34[fx];[voice][fx]amix=inputs=2:duration=first:normalize=0[out]`,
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
    const durationInFrames = Math.max(20, Math.ceil((totalMs / 1000) * fps));
    const lipSync = await extractAmplitudeFrames(finalMp3, words, fps, isReactionBeat);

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

  const summary = `Synthesized ${segments.length} beats (${totalDurationSec}s total) via Node Neural TTS + Foley SFX.`;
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

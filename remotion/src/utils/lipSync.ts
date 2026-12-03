import type { MouthShape, SceneRenderSegment, WordTiming } from '@stickman/shared';

function inferWordMouthShape(word: string): MouthShape {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 'closed';
  if (/(oo|oh|ow|ou|o|w)/.test(clean)) return 'round_o';
  if (/(ee|ea|ch|sh|th|s|z|t|d|i)/.test(clean) && !/(a|ah|ai)/.test(clean)) return 'teeth_grit';
  if (/(a|ah|ai|ay|eh)/.test(clean)) return 'wide_open';
  return 'small_open';
}

export function generateWordTimingsFromDialogue(
  dialogue: string,
  durationMs: number
): WordTiming[] {
  const tokens = dialogue.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const leadInMs = Math.min(180, durationMs * 0.08);
  const tailOutMs = Math.min(340, durationMs * 0.14);
  const usableMs = Math.max(220, durationMs - leadInMs - tailOutMs);

  const weights = tokens.map((t) => {
    const base = Math.max(2, t.replace(/[^a-zA-Z0-9]/g, '').length) + 1.8;
    const pauseBonus = /[,—.!?]$/.test(t) ? 2.4 : 0;
    return base + pauseBonus;
  });
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let cursor = leadInMs;
  return tokens.map((word, idx) => {
    const slotMs = (weights[idx] / totalWeight) * usableMs;
    const isPunct = /[,—.!?]$/.test(word);
    const pauseMs = Math.min(isPunct ? 130 : 55, slotMs * 0.25);
    const startMs = Math.round(cursor);
    const endMs = Math.round(cursor + Math.max(70, slotMs - pauseMs));
    cursor += slotMs;

    return {
      word,
      startMs,
      endMs,
      mouthShape: inferWordMouthShape(word),
    };
  });
}

export function resolveSceneWords(scene: SceneRenderSegment, fps: number): WordTiming[] {
  if (scene.is_reaction_beat || !scene.dialogue.trim()) {
    return [];
  }
  if (scene.words && scene.words.length > 0) {
    return scene.words;
  }
  const durationMs = (scene.durationInFrames / fps) * 1000;
  return generateWordTimingsFromDialogue(scene.dialogue, durationMs);
}

export function getMouthShapeAtMs(
  scene: SceneRenderSegment,
  localMs: number,
  fps: number
): { mouth: MouthShape; amplitude: number } {
  if (scene.is_reaction_beat || !scene.dialogue.trim()) {
    return { mouth: 'closed', amplitude: 0 };
  }

  if (scene.lipSync && scene.lipSync.length > 0) {
    const match = scene.lipSync.find((f) => localMs >= f.startMs && localMs <= f.endMs);
    if (match) {
      return { mouth: match.mouth, amplitude: match.amplitude };
    }
    return { mouth: 'closed', amplitude: 0 };
  }

  const words = resolveSceneWords(scene, fps);
  const activeWord = words.find((w) => localMs >= w.startMs && localMs <= w.endMs);
  if (!activeWord) {
    return { mouth: 'closed', amplitude: 0 };
  }

  const span = Math.max(1, activeWord.endMs - activeWord.startMs);
  const progress = (localMs - activeWord.startMs) / span;

  if (progress < 0.08 || progress > 0.92) {
    return { mouth: 'closed', amplitude: 0.1 };
  }
  if (progress < 0.22 || progress > 0.78) {
    return { mouth: 'small_open', amplitude: 0.42 };
  }
  if (span > 240 && progress > 0.44 && progress < 0.58) {
    return { mouth: 'teeth_grit', amplitude: 0.45 };
  }

  const peakShape = activeWord.mouthShape ?? inferWordMouthShape(activeWord.word);
  const amplitude = peakShape === 'wide_open' ? 0.95 : peakShape === 'round_o' ? 0.78 : 0.58;
  return { mouth: peakShape, amplitude };
}

export interface CaptionChunk {
  words: WordTiming[];
  startMs: number;
  endMs: number;
}

export function getCaptionChunks(words: WordTiming[], chunkSize = 3): CaptionChunk[] {
  if (words.length === 0) return [];
  const chunks: CaptionChunk[] = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    const slice = words.slice(i, i + chunkSize);
    chunks.push({
      words: slice,
      startMs: slice[0].startMs,
      endMs: slice[slice.length - 1].endMs,
    });
  }
  return chunks;
}

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { config } from '../config.js';
import { logger } from './logger.js';

const execFileAsync = promisify(execFile);

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .slice(0, 64);
}

export async function generateSampleTestVideo(
  episodeId: string,
  title: string,
  partNumber: number
): Promise<string> {
  const rendersDir = path.join(config.dataDir, 'renders');
  if (!fs.existsSync(rendersDir)) {
    fs.mkdirSync(rendersDir, { recursive: true });
  }

  const outputPath = path.join(rendersDir, `${episodeId}_phase2_test.mp4`);
  const line1 = escapeDrawtext(`STICKMAN STORY STUDIO - PART ${partNumber}`);
  const line2 = escapeDrawtext(title);

  // 3-second 9:16 vertical MP4 (540x960) with animated grid/color + silent audio track
  const filterWithText =
    `drawbox=x=30:y=160:w=480:h=640:color=0x1e293b@0.85:t=fill,` +
    `drawbox=x=30:y=160:w=480:h=640:color=0x6366f1@0.9:t=4,` +
    `drawtext=text='${line1}':fontcolor=0x93c5fd:fontsize=24:x=(w-text_w)/2:y=380,` +
    `drawtext=text='${line2}':fontcolor=white:fontsize=22:x=(w-text_w)/2:y=440,` +
    `drawtext=text='Phase 2 Approval Gate Test':fontcolor=0x34d399:fontsize=20:x=(w-text_w)/2:y=520`;

  const baseArgs = [
    '-y',
    '-f',
    'lavfi',
    '-i',
    'color=c=0x090d16:s=540x960:d=3:r=30',
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=44100:cl=stereo',
  ];

  const encodeArgs = [
    '-t',
    '3',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-preset',
    'ultrafast',
    '-c:a',
    'aac',
    '-shortest',
    '-movflags',
    '+faststart',
    outputPath,
  ];

  try {
    await execFileAsync('ffmpeg', [...baseArgs, '-vf', filterWithText, ...encodeArgs], {
      timeout: 30_000,
    });
  } catch {
    // Fallback if drawtext/fontconfig is unavailable on host
    const fallbackFilter =
      'drawbox=x=40:y=180:w=460:h=600:color=0x1e293b@0.9:t=fill,drawbox=x=40:y=180:w=460:h=600:color=0x6366f1@0.9:t=6';
    await execFileAsync('ffmpeg', [...baseArgs, '-vf', fallbackFilter, ...encodeArgs], {
      timeout: 30_000,
    });
  }

  logger.log(
    'remotion_render',
    `Generated 9:16 Phase 2 sample test MP4 (${path.basename(outputPath)}).`,
    'info',
    episodeId
  );

  return outputPath;
}

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderEpisodeVideo } from './renderEpisode.js';
import { SAMPLE_EPISODE_PROPS } from './sampleEpisode.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outPath = path.resolve(__dirname, '../../data/renders/phase3_sample_stickman.mp4');

console.log('Bundling and rendering Phase 3 sample 9:16 stickman MP4...');
let lastPct = -1;

renderEpisodeVideo(SAMPLE_EPISODE_PROPS, outPath, (progress) => {
  const pct = Math.round(progress * 100);
  if (pct !== lastPct && pct % 20 === 0) {
    lastPct = pct;
    console.log(`Render progress: ${pct}%`);
  }
})
  .then((file) => {
    console.log(`Rendered sample MP4 successfully: ${file}`);
  })
  .catch((err) => {
    console.error('Render failed:', err);
    process.exit(1);
  });

import fs from 'node:fs';
import { renderEpisodeVideo } from '@stickman/remotion/render';

const [, , propsPath, outPath] = process.argv;
if (!propsPath || !outPath) {
  console.error('Usage: remotion_worker.mjs <propsPath> <outPath>');
  process.exit(1);
}

const renderProps = JSON.parse(fs.readFileSync(propsPath, 'utf-8'));

await renderEpisodeVideo(renderProps, outPath, (progress) => {
  console.log(`PROGRESS:${progress}`);
});

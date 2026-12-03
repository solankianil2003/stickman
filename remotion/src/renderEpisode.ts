import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import type { EpisodeRenderProps } from '@stickman/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let cachedBundleUrl: string | null = null;

async function getBundleLocation(): Promise<string> {
  if (cachedBundleUrl && fs.existsSync(cachedBundleUrl)) {
    return cachedBundleUrl;
  }

  const remotionRoot = path.resolve(__dirname, '..');
  const entryPoint = path.join(remotionRoot, 'src', 'index.ts');

  cachedBundleUrl = await bundle({
    entryPoint,
    onProgress: () => {},
    webpackOverride: (currentConfig) => ({
      ...currentConfig,
      resolve: {
        ...currentConfig.resolve,
        extensionAlias: {
          ...currentConfig.resolve?.extensionAlias,
          '.js': ['.ts', '.tsx', '.js'],
          '.jsx': ['.tsx', '.jsx'],
        },
      },
    }),
  });
  return cachedBundleUrl;
}

async function withLocalAudioServer<T>(
  props: EpisodeRenderProps,
  fn: (resolvedProps: EpisodeRenderProps) => Promise<T>
): Promise<T> {
  const localFiles = new Map<string, string>();
  const hasLocalBgm = Boolean(
    props.bgmPath &&
      !props.bgmPath.startsWith('http://') &&
      !props.bgmPath.startsWith('https://') &&
      fs.existsSync(props.bgmPath)
  );
  const hasLocalSceneAudio = props.scenes.some(
    (s) => s.audioPath && !s.audioPath.startsWith('http://') && !s.audioPath.startsWith('https://')
  );

  if (!hasLocalSceneAudio && !hasLocalBgm) {
    return fn(props);
  }

  const server = http.createServer((req, res) => {
    const reqUrl = (req.url || '').split('?')[0];
    const filePath = localFiles.get(reqUrl);
    if (!filePath || !fs.existsSync(filePath)) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.setHeader('Content-Type', ext === '.wav' ? 'audio/wav' : 'audio/mpeg');
    res.setHeader('Access-Control-Allow-Origin', '*');
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  try {
    let resolvedBgmPath = props.bgmPath;
    if (hasLocalBgm && props.bgmPath) {
      const bgmRoute = `/audio/bgm/${encodeURIComponent(path.basename(props.bgmPath))}`;
      localFiles.set(bgmRoute, props.bgmPath);
      resolvedBgmPath = `http://127.0.0.1:${port}${bgmRoute}`;
    }

    const mappedScenes = props.scenes.map((sc, idx) => {
      if (
        sc.audioPath &&
        !sc.audioPath.startsWith('http://') &&
        !sc.audioPath.startsWith('https://') &&
        fs.existsSync(sc.audioPath)
      ) {
        const route = `/audio/${idx}/${encodeURIComponent(path.basename(sc.audioPath))}`;
        localFiles.set(route, sc.audioPath);
        return { ...sc, audioPath: `http://127.0.0.1:${port}${route}` };
      }
      return sc;
    });

    return await fn({ ...props, bgmPath: resolvedBgmPath, scenes: mappedScenes });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

export async function renderEpisodeVideo(
  props: EpisodeRenderProps,
  outputPath: string,
  onProgress?: (progress: number) => void
): Promise<string> {
  const outDir = path.dirname(outputPath);
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const serveUrl = await getBundleLocation();

  return withLocalAudioServer(props, async (resolvedProps) => {
    const inputProps = resolvedProps as unknown as Record<string, unknown>;
    const composition = await selectComposition({
      serveUrl,
      id: 'StickmanShort',
      inputProps,
    });

    await renderMedia({
      composition,
      serveUrl,
      codec: 'h264',
      outputLocation: outputPath,
      inputProps,
      onProgress: ({ progress }) => {
        onProgress?.(progress);
      },
    });

    return outputPath;
  });
}

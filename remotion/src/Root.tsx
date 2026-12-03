import React from 'react';
import { Composition } from 'remotion';
import type { EpisodeRenderProps } from '@stickman/shared';
import { StickmanShort } from './StickmanShort';
import { SAMPLE_EPISODE_PROPS } from './sampleEpisode';

const StickmanShortComp = StickmanShort as unknown as React.FC<Record<string, unknown>>;

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="StickmanShort"
      component={StickmanShortComp}
      durationInFrames={360}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={SAMPLE_EPISODE_PROPS as unknown as Record<string, unknown>}
      calculateMetadata={({ props }) => {
        const typed = props as unknown as EpisodeRenderProps;
        const totalFrames = typed.scenes.reduce(
          (max, sc) => Math.max(max, sc.startFrame + sc.durationInFrames),
          90
        );
        return {
          durationInFrames: totalFrames,
          fps: typed.fps || 30,
          width: typed.width || 1080,
          height: typed.height || 1920,
        };
      }}
    />
  );
};

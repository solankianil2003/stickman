import React from 'react';
import { getCaptionChunks, resolveSceneWords } from '../utils/lipSync';
import type { SceneRenderSegment } from '@stickman/shared';

interface OverlaysProps {
  partNumber: number;
  title: string;
  povHeader: string;
  scene: SceneRenderSegment;
  localMs: number;
  fps: number;
}

export const Overlays: React.FC<OverlaysProps> = ({
  partNumber,
  title,
  povHeader,
  scene,
  localMs,
  fps,
}) => {
  const words = resolveSceneWords(scene, fps);
  const chunks = getCaptionChunks(words, 3);
  const activeChunk =
    chunks.find((c) => localMs >= c.startMs - 80 && localMs <= c.endMs + 240) ??
    chunks[chunks.length - 1];

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '104px 56px 250px',
      }}
    >
      {/* Clean White Rounded POV Banner matching video_1 & video_2 */}
      <div
        style={{
          alignSelf: 'center',
          maxWidth: 900,
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
          borderRadius: 22,
          padding: '18px 34px',
          boxShadow: '0 8px 26px rgba(15, 23, 42, 0.14)',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            color: '#111827',
            fontFamily: 'system-ui, -apple-system, sans-serif',
            fontWeight: 800,
            fontSize: 38,
            lineHeight: 1.24,
            letterSpacing: -0.3,
          }}
        >
          {povHeader || title}{' '}
          <span style={{ color: '#E11D48', fontWeight: 800 }}>• Part {partNumber}</span>
        </div>
      </div>

      {/* Crisp Outlined Captions with Vibrant Active-Word Pill */}
      {activeChunk && (
        <div
          style={{
            alignSelf: 'center',
            maxWidth: 920,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '8px 14px',
          }}
        >
          {activeChunk.words.map((w, idx) => {
            const isActive = localMs >= w.startMs && localMs <= w.endMs;
            return (
              <span
                key={`${w.word}-${idx}`}
                style={{
                  fontFamily: 'system-ui, -apple-system, sans-serif',
                  fontWeight: 900,
                  fontSize: 42,
                  lineHeight: 1.15,
                  textTransform: 'uppercase',
                  color: '#FFFFFF',
                  backgroundColor: isActive ? '#E11D48' : 'transparent',
                  borderRadius: 8,
                  padding: isActive ? '4px 12px' : '4px 4px',
                  transform: isActive ? 'scale(1.06)' : 'scale(1)',
                  textShadow: isActive
                    ? '0 2px 6px rgba(0,0,0,0.45)'
                    : '-3px -3px 0 #111827, 3px -3px 0 #111827, -3px 3px 0 #111827, 3px 3px 0 #111827, 0 4px 10px rgba(0,0,0,0.6)',
                  display: 'inline-block',
                }}
              >
                {w.word}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};

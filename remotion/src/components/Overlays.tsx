import React from 'react';
import { getCaptionChunks, resolveSceneWords } from '../utils/lipSync';
import type { SceneRenderSegment } from '@stickman/shared';

interface OverlaysProps {
  partNumber: number;
  isFinalPart?: boolean;
  isLastScene?: boolean;
  title: string;
  povHeader: string;
  scene: SceneRenderSegment;
  localMs: number;
  fps: number;
}

export const Overlays: React.FC<OverlaysProps> = ({
  partNumber,
  isFinalPart = false,
  isLastScene = false,
  title,
  povHeader,
  scene,
  localMs,
  fps,
}) => {
  const words = resolveSceneWords(scene, fps);
  const chunks = getCaptionChunks(words, 3);
  const activeChunk =
    chunks.length > 0
      ? chunks.find((c) => localMs >= c.startMs - 80 && localMs <= c.endMs + 220) ??
        chunks[chunks.length - 1]
      : undefined;

  const baseHeader = (povHeader || title).trim();
  const partBadgeText = isFinalPart ? `PART ${partNumber} • FINAL PART` : `PART ${partNumber}`;
  const sceneDurMs = (scene.durationInFrames / fps) * 1000;
  const showNextPartTeaser =
    isLastScene && !isFinalPart && localMs >= Math.max(400, sceneDurMs - 1400);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '96px 64px 205px',
      }}
    >
      {/* Clean White Rounded POV Banner + Non-Intrusive Part / Final Part Badge */}
      <div
        style={{
          alignSelf: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
          maxWidth: 880,
        }}
      >
        <div
          style={{
            backgroundColor: isFinalPart ? '#DC2626' : '#0F172A',
            color: '#FFFFFF',
            fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            fontWeight: 800,
            fontSize: 20,
            letterSpacing: '0.08em',
            padding: '5px 16px',
            borderRadius: 999,
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.22)',
          }}
        >
          {partBadgeText}
        </div>

        <div
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.97)',
            borderRadius: 20,
            padding: '15px 32px',
            boxShadow: '0 6px 22px rgba(15, 23, 42, 0.14)',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              color: '#111827',
              fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
              fontWeight: 700,
              fontSize: 38,
              lineHeight: 1.22,
              letterSpacing: -0.4,
            }}
          >
            {baseHeader}
          </div>
        </div>
      </div>

      {/* Bottom Zone: Optional Part N+1 Teaser + Crisp Outlined Captions */}
      <div
        style={{
          alignSelf: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 16,
          maxWidth: 900,
        }}
      >
        {showNextPartTeaser && (
          <div
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              color: '#FDE68A',
              border: '2px solid rgba(251, 191, 36, 0.7)',
              borderRadius: 999,
              padding: '7px 20px',
              fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
              fontWeight: 800,
              fontSize: 22,
              letterSpacing: '0.05em',
              boxShadow: '0 6px 18px rgba(15, 23, 42, 0.32)',
            }}
          >
            WAIT FOR PART {partNumber + 1} →
          </div>
        )}

        {activeChunk && !scene.is_reaction_beat && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '6px 12px',
            }}
          >
            {activeChunk.words.map((w, idx) => {
              const isActive = localMs >= w.startMs && localMs <= w.endMs;
              return (
                <span
                  key={`${w.word}-${idx}`}
                  style={{
                    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                    fontWeight: 900,
                    fontSize: 36,
                    lineHeight: 1.12,
                    textTransform: 'uppercase',
                    color: '#FFFFFF',
                    backgroundColor: isActive ? '#DC2626' : 'transparent',
                    borderRadius: 7,
                    padding: isActive ? '3px 10px' : '3px 3px',
                    transform: isActive ? 'scale(1.04)' : 'scale(1)',
                    textShadow: isActive
                      ? '0 2px 5px rgba(0,0,0,0.45)'
                      : '-2.5px -2.5px 0 #0B0F19, 2.5px -2.5px 0 #0B0F19, -2.5px 2.5px 0 #0B0F19, 2.5px 2.5px 0 #0B0F19, 0 3px 8px rgba(0,0,0,0.55)',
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
    </div>
  );
};

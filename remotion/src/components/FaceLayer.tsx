import React from 'react';
import type { CharacterEmotion, GlassesStyle, MouthShape } from '@stickman/shared';

interface FaceLayerProps {
  frame: number;
  characterKey: string;
  skinTone?: string;
  emotion: CharacterEmotion;
  mouth: MouthShape;
  glasses: boolean;
  glassesStyle?: GlassesStyle;
  hasLashes?: boolean;
  lookDirection?: 1 | -1;
}

function hashOffset(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % 70;
}

export const FaceLayer: React.FC<FaceLayerProps> = ({
  frame,
  characterKey,
  skinTone = '#FAF5E6',
  emotion,
  mouth,
  glasses,
  glassesStyle = 'rectangular',
  hasLashes = false,
  lookDirection = 1,
}) => {
  // Natural quick 3-frame blink every ~92 frames (~3s)
  const blinkCycle = 92;
  const phase = (frame + hashOffset(characterKey)) % blinkCycle;
  const isBlinking = phase >= 88 && phase <= 90;

  const eyeY = -2;
  const leftEyeX = -26;
  const rightEyeX = 26;
  const shiftX = lookDirection * 1.4;

  const renderBrow = (side: -1 | 1) => {
    const cx = side === -1 ? leftEyeX : rightEyeX;
    const baseY = eyeY - (glasses ? 30 : 26);

    if (emotion === 'angry') {
      const innerY = baseY + 6;
      const outerY = baseY - 4;
      return (
        <path
          d={
            side === -1
              ? `M ${cx - 14} ${outerY} Q ${cx - 2} ${baseY} ${cx + 12} ${innerY}`
              : `M ${cx - 12} ${innerY} Q ${cx + 2} ${baseY} ${cx + 14} ${outerY}`
          }
          stroke="#111827"
          strokeWidth={3.6}
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    if (emotion === 'worried') {
      const innerY = baseY - 6;
      const outerY = baseY + 5;
      return (
        <path
          d={
            side === -1
              ? `M ${cx - 13} ${outerY} Q ${cx - 2} ${baseY - 1} ${cx + 11} ${innerY}`
              : `M ${cx - 11} ${innerY} Q ${cx + 2} ${baseY - 1} ${cx + 13} ${outerY}`
          }
          stroke="#111827"
          strokeWidth={3.2}
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    if (emotion === 'shocked') {
      return (
        <path
          d={`M ${cx - 13} ${baseY - 4} Q ${cx} ${baseY - 13} ${cx + 13} ${baseY - 4}`}
          stroke="#111827"
          strokeWidth={3.2}
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    if (emotion === 'skeptical') {
      // Signature lilly.3116899 asymmetrical raised brow + suspicious furrowed brow
      if (side === -1) {
        return (
          <path
            d={`M ${cx - 13} ${baseY - 4} Q ${cx} ${baseY - 13} ${cx + 13} ${baseY - 4}`}
            stroke="#111827"
            strokeWidth={3.3}
            strokeLinecap="round"
            fill="none"
          />
        );
      }
      return (
        <path
          d={`M ${cx - 13} ${baseY + 4} Q ${cx} ${baseY + 2} ${cx + 13} ${baseY + 4}`}
          stroke="#111827"
          strokeWidth={3.4}
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    if (emotion === 'smug') {
      const lift = side === 1 ? -5 : 2;
      return (
        <path
          d={`M ${cx - 12} ${baseY + lift} Q ${cx} ${baseY + lift - 6} ${cx + 12} ${baseY + lift}`}
          stroke="#111827"
          strokeWidth={3.2}
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    if (emotion === 'annoyed') {
      return (
        <path
          d={`M ${cx - 13} ${baseY + 3} Q ${cx} ${baseY + 1} ${cx + 13} ${baseY + 3}`}
          stroke="#111827"
          strokeWidth={3.4}
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    return (
      <path
        d={`M ${cx - 12} ${baseY} Q ${cx} ${baseY - 5} ${cx + 12} ${baseY}`}
        stroke="#111827"
        strokeWidth={2.9}
        strokeLinecap="round"
        fill="none"
      />
    );
  };

  const renderEye = (cx: number, side: -1 | 1) => {
    if (isBlinking) {
      return (
        <g>
          <path
            d={`M ${cx - 13} ${eyeY + 3} Q ${cx} ${eyeY + 10} ${cx + 13} ${eyeY + 3}`}
            stroke="#111827"
            strokeWidth={3.2}
            strokeLinecap="round"
            fill="none"
          />
          {hasLashes && (
            <line
              x1={cx + side * 12}
              y1={eyeY + 4}
              x2={cx + side * 17}
              y2={eyeY + 8}
              stroke="#111827"
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          )}
        </g>
      );
    }

    const rx = emotion === 'shocked' ? 15.5 : 14;
    const ry = emotion === 'shocked' ? 19 : 17;
    const isHalfLid =
      emotion === 'annoyed' ||
      (emotion === 'smug' && side === -1) ||
      (emotion === 'skeptical' && side === 1);
    const isWorriedLid = emotion === 'worried';
    const lidY = eyeY - 3;

    return (
      <g>
        {/* Crisp solid deep-black cartoon oval eyes matching lilly.3116899 */}
        <ellipse cx={cx + shiftX} cy={eyeY} rx={rx} ry={ry} fill="#0B0F19" />

        {/* Half-lid horizontal squint (annoyed / smug / skeptical single-eye squint) */}
        {isHalfLid && (
          <g>
            <path
              d={`M ${cx + shiftX - rx - 2} ${eyeY - ry - 2} L ${cx + shiftX + rx + 2} ${eyeY - ry - 2} L ${cx + shiftX + rx + 2} ${lidY} Q ${cx + shiftX} ${lidY + 2.5} ${cx + shiftX - rx - 2} ${lidY} Z`}
              fill={skinTone}
            />
            <path
              d={`M ${cx + shiftX - rx - 1} ${lidY} Q ${cx + shiftX} ${lidY + 2.5} ${cx + shiftX + rx + 1} ${lidY}`}
              stroke="#111827"
              strokeWidth={2.9}
              strokeLinecap="round"
              fill="none"
            />
          </g>
        )}

        {/* Worried diagonal sad upper-lid */}
        {isWorriedLid && (
          <g>
            <path
              d={
                side === -1
                  ? `M ${cx + shiftX - rx - 2} ${eyeY - ry - 2} L ${cx + shiftX + rx + 2} ${eyeY - ry - 2} L ${cx + shiftX + rx + 2} ${eyeY - 12} Q ${cx + shiftX} ${eyeY - 6} ${cx + shiftX - rx - 2} ${eyeY - 1} Z`
                  : `M ${cx + shiftX - rx - 2} ${eyeY - ry - 2} L ${cx + shiftX + rx + 2} ${eyeY - ry - 2} L ${cx + shiftX + rx + 2} ${eyeY - 1} Q ${cx + shiftX} ${eyeY - 6} ${cx + shiftX - rx - 2} ${eyeY - 12} Z`
              }
              fill={skinTone}
            />
            <path
              d={
                side === -1
                  ? `M ${cx + shiftX - rx - 1} ${eyeY - 1} Q ${cx + shiftX} ${eyeY - 6} ${cx + shiftX + rx + 1} ${eyeY - 12}`
                  : `M ${cx + shiftX - rx - 1} ${eyeY - 12} Q ${cx + shiftX} ${eyeY - 6} ${cx + shiftX + rx + 1} ${eyeY - 1}`
              }
              stroke="#111827"
              strokeWidth={2.7}
              strokeLinecap="round"
              fill="none"
            />
          </g>
        )}

        {/* Graceful outer curved eyelashes */}
        {hasLashes && (
          <g stroke="#0B0F19" strokeWidth={2.4} strokeLinecap="round" fill="none">
            <path
              d={`M ${cx + shiftX + side * (rx - 1)} ${isHalfLid ? lidY - 0.5 : eyeY - ry + 6} Q ${cx + shiftX + side * (rx + 5)} ${isHalfLid ? lidY - 3 : eyeY - ry + 1} ${cx + shiftX + side * (rx + 8.5)} ${isHalfLid ? lidY - 6 : eyeY - ry - 2}`}
            />
            <path
              d={`M ${cx + shiftX + side * (rx - 4)} ${isHalfLid ? lidY - 1.5 : eyeY - ry + 3} Q ${cx + shiftX + side * (rx + 2)} ${isHalfLid ? lidY - 6 : eyeY - ry - 2} ${cx + shiftX + side * (rx + 4.5)} ${isHalfLid ? lidY - 10 : eyeY - ry - 6}`}
            />
          </g>
        )}
      </g>
    );
  };

  const renderMouth = () => {
    const my = 39;

    if (mouth === 'wide_open') {
      return (
        <g>
          <path
            d={`M -14 ${my - 4} Q 0 ${my - 7} 14 ${my - 4} Q 13 ${my + 13} 0 ${my + 13} Q -13 ${my + 13} -14 ${my - 4} Z`}
            fill="#2B1115"
            stroke="#111827"
            strokeWidth={2.7}
          />
          <path
            d={`M -10.5 ${my - 3} Q 0 ${my - 5.5} 10.5 ${my - 3} L 9.5 ${my + 1.8} L -9.5 ${my + 1.8} Z`}
            fill="#FFFFFF"
          />
          <ellipse cx={0} cy={my + 8.5} rx={7} ry={3.2} fill="#FB7185" />
        </g>
      );
    }

    if (mouth === 'teeth_grit') {
      return (
        <g>
          <rect
            x={-13}
            y={my - 4}
            width={26}
            height={11.5}
            rx={5.5}
            fill="#FFFFFF"
            stroke="#111827"
            strokeWidth={2.6}
          />
          <line
            x1={-10}
            y1={my + 1.8}
            x2={10}
            y2={my + 1.8}
            stroke="#94A3B8"
            strokeWidth={1.3}
          />
        </g>
      );
    }

    if (mouth === 'round_o') {
      return (
        <ellipse
          cx={0}
          cy={my + 3}
          rx={6.8}
          ry={8.4}
          fill="#2B1115"
          stroke="#111827"
          strokeWidth={2.7}
        />
      );
    }

    if (mouth === 'small_open') {
      return (
        <g>
          <path
            d={`M -10 ${my - 1} Q 0 ${my - 4} 10 ${my - 1} Q 9 ${my + 8} 0 ${my + 8} Q -9 ${my + 8} -10 ${my - 1} Z`}
            fill="#2B1115"
            stroke="#111827"
            strokeWidth={2.5}
          />
          <line x1={-6} y1={my + 0.5} x2={6} y2={my + 0.5} stroke="#FFFFFF" strokeWidth={2.2} />
        </g>
      );
    }

    if (emotion === 'smug') {
      return (
        <path
          d={`M -9 ${my + 2} Q 2 ${my + 5} 12 ${my - 3}`}
          stroke="#111827"
          strokeWidth={2.8}
          strokeLinecap="round"
          fill="none"
        />
      );
    }
    if (emotion === 'skeptical') {
      return (
        <path
          d={`M -9 ${my + 2} Q 0 ${my + 1} 10 ${my - 1}`}
          stroke="#111827"
          strokeWidth={2.8}
          strokeLinecap="round"
          fill="none"
        />
      );
    }
    if (emotion === 'angry' || emotion === 'annoyed') {
      return (
        <path
          d={`M -10 ${my + 3.5} Q 0 ${my - 2.5} 10 ${my + 3.5}`}
          stroke="#111827"
          strokeWidth={2.8}
          strokeLinecap="round"
          fill="none"
        />
      );
    }
    if (emotion === 'worried') {
      return (
        <path
          d={`M -9 ${my + 3} Q 0 ${my - 2} 9 ${my + 3}`}
          stroke="#111827"
          strokeWidth={2.6}
          strokeLinecap="round"
          fill="none"
        />
      );
    }
    if (emotion === 'shocked') {
      return (
        <ellipse
          cx={0}
          cy={my + 3}
          rx={5.2}
          ry={6.4}
          fill="#2B1115"
          stroke="#111827"
          strokeWidth={2.5}
        />
      );
    }

    return (
      <path
        d={`M -9 ${my} Q 0 ${my + 5.5} 9 ${my}`}
        stroke="#111827"
        strokeWidth={2.6}
        strokeLinecap="round"
        fill="none"
      />
    );
  };

  return (
    <g>
      {renderEye(leftEyeX, -1)}
      {renderEye(rightEyeX, 1)}
      {renderBrow(-1)}
      {renderBrow(1)}

      {glasses && (
        <g>
          {glassesStyle === 'round' ? (
            <>
              <circle
                cx={leftEyeX}
                cy={eyeY}
                r={18}
                fill="rgba(255,255,255,0.06)"
                stroke="#1F2937"
                strokeWidth={2.6}
              />
              <circle
                cx={rightEyeX}
                cy={eyeY}
                r={18}
                fill="rgba(255,255,255,0.06)"
                stroke="#1F2937"
                strokeWidth={2.6}
              />
              <path
                d={`M ${leftEyeX + 18} ${eyeY - 1} Q 0 ${eyeY - 4} ${rightEyeX - 18} ${eyeY - 1}`}
                stroke="#1F2937"
                strokeWidth={2.4}
                fill="none"
              />
            </>
          ) : (
            <>
              <rect
                x={leftEyeX - 19}
                y={eyeY - 14}
                width={36}
                height={26}
                rx={5}
                fill="rgba(255,255,255,0.06)"
                stroke="#1F2937"
                strokeWidth={2.6}
              />
              <rect
                x={rightEyeX - 17}
                y={eyeY - 14}
                width={36}
                height={26}
                rx={5}
                fill="rgba(255,255,255,0.06)"
                stroke="#1F2937"
                strokeWidth={2.6}
              />
              <line
                x1={leftEyeX + 17}
                y1={eyeY - 2}
                x2={rightEyeX - 17}
                y2={eyeY - 2}
                stroke="#1F2937"
                strokeWidth={2.5}
              />
            </>
          )}
        </g>
      )}

      {renderMouth()}
    </g>
  );
};

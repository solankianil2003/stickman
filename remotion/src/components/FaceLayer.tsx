import React from 'react';
import type { CharacterEmotion, GlassesStyle, MouthShape } from '@stickman/shared';

interface FaceLayerProps {
  frame: number;
  characterKey: string;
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
  emotion,
  mouth,
  glasses,
  glassesStyle = 'rectangular',
  hasLashes = false,
  lookDirection = 1,
}) => {
  // Quick natural 3-frame blink every ~96 frames (~3.2s), never lingering closed
  const blinkCycle = 96;
  const phase = (frame + hashOffset(characterKey)) % blinkCycle;
  const isBlinking = phase >= 91 && phase <= 93;

  const eyeY = -3;
  const leftEyeX = -25;
  const rightEyeX = 25;
  const shiftX = lookDirection * 1.5;

  const renderBrow = (side: -1 | 1) => {
    const cx = side === -1 ? leftEyeX : rightEyeX;
    // Extra clearance when wearing glasses so brows never collide with frames
    const baseY = eyeY - (glasses ? 29 : 25);

    if (emotion === 'angry') {
      const innerY = baseY + 6;
      const outerY = baseY - 4;
      return (
        <path
          d={
            side === -1
              ? `M ${cx - 13} ${outerY} Q ${cx - 2} ${baseY} ${cx + 11} ${innerY}`
              : `M ${cx - 11} ${innerY} Q ${cx + 2} ${baseY} ${cx + 13} ${outerY}`
          }
          stroke="#111827"
          strokeWidth={3.8}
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
              ? `M ${cx - 13} ${outerY} Q ${cx - 2} ${baseY} ${cx + 11} ${innerY}`
              : `M ${cx - 11} ${innerY} Q ${cx + 2} ${baseY} ${cx + 13} ${outerY}`
          }
          stroke="#111827"
          strokeWidth={3.4}
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    if (emotion === 'shocked') {
      return (
        <path
          d={`M ${cx - 13} ${baseY - 4} Q ${cx} ${baseY - 14} ${cx + 13} ${baseY - 4}`}
          stroke="#111827"
          strokeWidth={3.4}
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    if (emotion === 'smug') {
      const lift = side === 1 ? -6 : 2;
      return (
        <path
          d={`M ${cx - 12} ${baseY + lift} Q ${cx} ${baseY + lift - 6} ${cx + 12} ${baseY + lift}`}
          stroke="#111827"
          strokeWidth={3.4}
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
          strokeWidth={3.5}
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    return (
      <path
        d={`M ${cx - 12} ${baseY} Q ${cx} ${baseY - 5} ${cx + 12} ${baseY}`}
        stroke="#111827"
        strokeWidth={3}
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
            d={`M ${cx - 12} ${eyeY + 2} Q ${cx} ${eyeY + 9} ${cx + 12} ${eyeY + 2}`}
            stroke="#111827"
            strokeWidth={3.4}
            strokeLinecap="round"
            fill="none"
          />
          {hasLashes && (
            <line
              x1={cx + side * 11}
              y1={eyeY + 3}
              x2={cx + side * 16}
              y2={eyeY + 7}
              stroke="#111827"
              strokeWidth={2.4}
              strokeLinecap="round"
            />
          )}
        </g>
      );
    }

    const rx = emotion === 'shocked' ? 14.5 : 13;
    const ry = emotion === 'shocked' ? 17 : 15.5;
    const isHalfLid = emotion === 'annoyed' || (emotion === 'smug' && side === -1);
    const lidY = eyeY - 3;

    return (
      <g>
        {/* Expressive dark cartoon eye with soft specular catchlight */}
        <ellipse cx={cx + shiftX} cy={eyeY} rx={rx} ry={ry} fill="#0F172A" />
        {!isHalfLid && (
          <circle cx={cx + shiftX - rx * 0.34} cy={eyeY - ry * 0.36} r={2.8} fill="#FFFFFF" opacity={0.92} />
        )}

        {/* Half-lid expression overlay */}
        {isHalfLid && (
          <g>
            <path
              d={`M ${cx + shiftX - rx - 2} ${eyeY - ry - 2} L ${cx + shiftX + rx + 2} ${eyeY - ry - 2} L ${cx + shiftX + rx + 2} ${lidY} Q ${cx + shiftX} ${lidY + 2} ${cx + shiftX - rx - 2} ${lidY} Z`}
              fill="#FAF6E8"
            />
            <path
              d={`M ${cx + shiftX - rx - 1} ${lidY} Q ${cx + shiftX} ${lidY + 2} ${cx + shiftX + rx + 1} ${lidY}`}
              stroke="#111827"
              strokeWidth={3}
              strokeLinecap="round"
              fill="none"
            />
          </g>
        )}

        {/* Curved tapered eyelashes tucked into the upper outer eye rim */}
        {hasLashes && (
          <g stroke="#0F172A" strokeWidth={2.5} strokeLinecap="round" fill="none">
            <path
              d={`M ${cx + shiftX + side * (rx - 2)} ${isHalfLid ? lidY - 1 : eyeY - ry + 6} Q ${cx + shiftX + side * (rx + 4)} ${isHalfLid ? lidY - 3 : eyeY - ry + 1} ${cx + shiftX + side * (rx + 7)} ${isHalfLid ? lidY - 6 : eyeY - ry - 2}`}
            />
            <path
              d={`M ${cx + shiftX + side * (rx - 5)} ${isHalfLid ? lidY - 2 : eyeY - ry + 3} Q ${cx + shiftX + side * (rx + 1)} ${isHalfLid ? lidY - 6 : eyeY - ry - 2} ${cx + shiftX + side * (rx + 3)} ${isHalfLid ? lidY - 10 : eyeY - ry - 6}`}
            />
          </g>
        )}
      </g>
    );
  };

  const renderMouth = () => {
    const my = 38;

    if (mouth === 'wide_open') {
      return (
        <g>
          <path
            d={`M -14 ${my - 3} Q 0 ${my - 7} 14 ${my - 3} Q 13 ${my + 12} 0 ${my + 12} Q -13 ${my + 12} -14 ${my - 3} Z`}
            fill="#2B1414"
            stroke="#111827"
            strokeWidth={2.8}
          />
          <path
            d={`M -10 ${my - 2} Q 0 ${my - 5} 10 ${my - 2} L 9 ${my + 1.5} L -9 ${my + 1.5} Z`}
            fill="#FFFFFF"
          />
          <ellipse cx={0} cy={my + 8} rx={7} ry={3} fill="#FB7185" />
        </g>
      );
    }

    if (mouth === 'round_o') {
      return (
        <ellipse
          cx={0}
          cy={my + 3}
          rx={7.2}
          ry={8.6}
          fill="#2B1414"
          stroke="#111827"
          strokeWidth={2.8}
        />
      );
    }

    if (mouth === 'small_open') {
      return (
        <g>
          <path
            d={`M -10 ${my} Q 0 ${my - 4} 10 ${my} Q 9 ${my + 8} 0 ${my + 8} Q -9 ${my + 8} -10 ${my} Z`}
            fill="#2B1414"
            stroke="#111827"
            strokeWidth={2.6}
          />
          <line x1={-6} y1={my + 0.5} x2={6} y2={my + 0.5} stroke="#FFFFFF" strokeWidth={2} />
        </g>
      );
    }

    if (emotion === 'smug') {
      return (
        <path
          d={`M -10 ${my + 3} Q 2 ${my + 6} 14 ${my - 3}`}
          stroke="#111827"
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
        />
      );
    }
    if (emotion === 'angry' || emotion === 'annoyed') {
      return (
        <path
          d={`M -11 ${my + 5} Q 0 ${my - 2} 11 ${my + 5}`}
          stroke="#111827"
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
        />
      );
    }
    if (emotion === 'worried') {
      return (
        <path
          d={`M -10 ${my + 4} Q -3 ${my} 0 ${my + 2} Q 4 ${my + 5} 10 ${my + 1}`}
          stroke="#111827"
          strokeWidth={2.8}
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
          rx={5.5}
          ry={6.5}
          fill="#2B1414"
          stroke="#111827"
          strokeWidth={2.6}
        />
      );
    }

    return (
      <path
        d={`M -10 ${my} Q 0 ${my + 7} 10 ${my}`}
        stroke="#111827"
        strokeWidth={2.8}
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

      {/* Clean thin glasses frames */}
      {glasses && (
        <g>
          {glassesStyle === 'round' ? (
            <>
              <circle
                cx={leftEyeX}
                cy={eyeY}
                r={17}
                fill="rgba(255,255,255,0.08)"
                stroke="#374151"
                strokeWidth={2.6}
              />
              <circle
                cx={rightEyeX}
                cy={eyeY}
                r={17}
                fill="rgba(255,255,255,0.08)"
                stroke="#374151"
                strokeWidth={2.6}
              />
              <path
                d={`M ${leftEyeX + 17} ${eyeY - 1} Q 0 ${eyeY - 4} ${rightEyeX - 17} ${eyeY - 1}`}
                stroke="#374151"
                strokeWidth={2.5}
                fill="none"
              />
            </>
          ) : (
            <>
              <rect
                x={leftEyeX - 18}
                y={eyeY - 13}
                width={34}
                height={25}
                rx={5}
                fill="rgba(255,255,255,0.08)"
                stroke="#1F2937"
                strokeWidth={2.6}
              />
              <rect
                x={rightEyeX - 16}
                y={eyeY - 13}
                width={34}
                height={25}
                rx={5}
                fill="rgba(255,255,255,0.08)"
                stroke="#1F2937"
                strokeWidth={2.6}
              />
              <line
                x1={leftEyeX + 16}
                y1={eyeY - 2}
                x2={rightEyeX - 16}
                y2={eyeY - 2}
                stroke="#1F2937"
                strokeWidth={2.6}
              />
            </>
          )}
        </g>
      )}

      {renderMouth()}
    </g>
  );
};

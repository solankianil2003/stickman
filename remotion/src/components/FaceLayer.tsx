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

  const pupilDriftX =
    emotion === 'skeptical'
      ? lookDirection * 2.2
      : emotion === 'smug'
        ? lookDirection * 1.6
        : emotion === 'worried'
          ? -lookDirection * 1.2
          : lookDirection * 1.2;
  const pupilDriftY =
    emotion === 'annoyed'
      ? 1.4
      : emotion === 'shocked'
        ? -1.0
        : emotion === 'worried'
          ? 0.9
          : 0;

  const renderBrow = (side: -1 | 1) => {
    const cx = side === -1 ? leftEyeX : rightEyeX;
    const w = 13.5;
    const baseY = eyeY - (glasses ? 29 : 25);

    if (emotion === 'angry') {
      const innerY = baseY + 7;
      const outerY = baseY - 5;
      return (
        <path
          d={
            side === -1
              ? `M ${cx - w} ${outerY} Q ${cx} ${baseY - 1} ${cx + w} ${innerY}`
              : `M ${cx - w} ${innerY} Q ${cx} ${baseY - 1} ${cx + w} ${outerY}`
          }
          stroke="#111827"
          strokeWidth={4}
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
              ? `M ${cx - w} ${outerY} Q ${cx} ${baseY - 1} ${cx + w} ${innerY}`
              : `M ${cx - w} ${innerY} Q ${cx} ${baseY - 1} ${cx + w} ${outerY}`
          }
          stroke="#111827"
          strokeWidth={3.3}
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    if (emotion === 'shocked') {
      return (
        <path
          d={`M ${cx - w} ${baseY - 4} Q ${cx} ${baseY - 14} ${cx + w} ${baseY - 4}`}
          stroke="#111827"
          strokeWidth={3.3}
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    if (emotion === 'skeptical') {
      if (side === -1) {
        return (
          <path
            d={`M ${cx - w} ${baseY - 4} Q ${cx} ${baseY - 13} ${cx + w} ${baseY - 4}`}
            stroke="#111827"
            strokeWidth={3.4}
            strokeLinecap="round"
            fill="none"
          />
        );
      }
      return (
        <path
          d={`M ${cx - w} ${baseY + 4} Q ${cx} ${baseY + 1.5} ${cx + w} ${baseY + 4}`}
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
          d={`M ${cx - w} ${baseY + lift} Q ${cx} ${baseY + lift - 6} ${cx + w} ${baseY + lift}`}
          stroke="#111827"
          strokeWidth={3.3}
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    if (emotion === 'annoyed') {
      return (
        <path
          d={`M ${cx - w} ${baseY + 3.5} Q ${cx} ${baseY + 1} ${cx + w} ${baseY + 3.5}`}
          stroke="#111827"
          strokeWidth={3.4}
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    return (
      <path
        d={`M ${cx - w} ${baseY} Q ${cx} ${baseY - 5} ${cx + w} ${baseY}`}
        stroke="#111827"
        strokeWidth={3.1}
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
            d={`M ${cx - 12} ${eyeY + 3} Q ${cx} ${eyeY + 10} ${cx + 12} ${eyeY + 3}`}
            stroke="#111827"
            strokeWidth={3.4}
            strokeLinecap="round"
            fill="none"
          />
          {hasLashes && (
            <g stroke="#111827" strokeWidth={2.2} strokeLinecap="round">
              <line x1={cx + side * 11} y1={eyeY + 4} x2={cx + side * 16.5} y2={eyeY + 8} />
              <line x1={cx + side * 8} y1={eyeY + 6} x2={cx + side * 13} y2={eyeY + 10.5} />
            </g>
          )}
        </g>
      );
    }

    const rx = emotion === 'shocked' ? 14.5 : 13.5;
    const ry = emotion === 'shocked' ? 17.5 : 17.0;
    const isHalfLid =
      emotion === 'annoyed' ||
      (emotion === 'smug' && side === -1) ||
      (emotion === 'skeptical' && side === 1);
    const isWorriedLid = emotion === 'worried';
    const isAngryLid = emotion === 'angry';
    const lidY = eyeY - 3.0;

    const ex = cx + pupilDriftX;
    const ey = eyeY + pupilDriftY;

    return (
      <g>
        {emotion === 'shocked' ? (
          <>
            <ellipse
              cx={ex}
              cy={ey}
              rx={rx}
              ry={ry}
              fill="#FFFFFF"
              stroke="#0B0F19"
              strokeWidth={3.0}
            />
            <ellipse cx={ex} cy={ey} rx={6.4} ry={8.2} fill="#0B0F19" />
            <circle cx={ex - 2.3} cy={ey - 3.2} r={2.6} fill="#FFFFFF" />
            <circle cx={ex + 2.0} cy={ey + 3.0} r={1.2} fill="#FFFFFF" opacity={0.85} />
          </>
        ) : (
          <>
            <ellipse cx={ex} cy={ey} rx={rx} ry={ry} fill="#0B0F19" />
            <ellipse cx={ex} cy={ey + 3.5} rx={rx * 0.64} ry={ry * 0.42} fill="#1E293B" opacity={0.7} />
            <circle cx={ex - 3.8} cy={ey - 5.8} r={3.9} fill="#FFFFFF" opacity={0.96} />
            <circle cx={ex + 3.5} cy={ey + 4.5} r={1.6} fill="#FFFFFF" opacity={0.84} />
          </>
        )}

        {isHalfLid && (
          <g>
            <path
              d={`M ${ex - rx - 2} ${ey - ry - 2} L ${ex + rx + 2} ${ey - ry - 2} L ${ex + rx + 2} ${lidY} Q ${ex} ${lidY + 2.4} ${ex - rx - 2} ${lidY} Z`}
              fill={skinTone}
            />
            <path
              d={`M ${ex - rx - 1.5} ${lidY} Q ${ex} ${lidY + 2.4} ${ex + rx + 1.5} ${lidY}`}
              stroke="#111827"
              strokeWidth={3.0}
              strokeLinecap="round"
              fill="none"
            />
          </g>
        )}

        {isAngryLid && (
          <g>
            <path
              d={
                side === -1
                  ? `M ${ex - rx - 2} ${ey - ry - 2} L ${ex + rx + 2} ${ey - ry - 2} L ${ex + rx + 2} ${ey - 2} Q ${ex} ${ey - 6} ${ex - rx - 2} ${ey - 11} Z`
                  : `M ${ex - rx - 2} ${ey - ry - 2} L ${ex + rx + 2} ${ey - ry - 2} L ${ex + rx + 2} ${ey - 11} Q ${ex} ${ey - 6} ${ex - rx - 2} ${ey - 2} Z`
              }
              fill={skinTone}
            />
            <path
              d={
                side === -1
                  ? `M ${ex - rx - 1} ${ey - 11} Q ${ex} ${ey - 6} ${ex + rx + 1} ${ey - 2}`
                  : `M ${ex - rx - 1} ${ey - 2} Q ${ex} ${ey - 6} ${ex + rx + 1} ${ey - 11}`
              }
              stroke="#111827"
              strokeWidth={3.0}
              strokeLinecap="round"
              fill="none"
            />
          </g>
        )}

        {isWorriedLid && (
          <g>
            <path
              d={
                side === -1
                  ? `M ${ex - rx - 2} ${ey - ry - 2} L ${ex + rx + 2} ${ey - ry - 2} L ${ex + rx + 2} ${ey - 12} Q ${ex} ${ey - 6} ${ex - rx - 2} ${ey - 1} Z`
                  : `M ${ex - rx - 2} ${ey - ry - 2} L ${ex + rx + 2} ${ey - ry - 2} L ${ex + rx + 2} ${ey - 1} Q ${ex} ${ey - 6} ${ex - rx - 2} ${ey - 12} Z`
              }
              fill={skinTone}
            />
            <path
              d={
                side === -1
                  ? `M ${ex - rx - 1} ${ey - 1} Q ${ex} ${ey - 6} ${ex + rx + 1} ${ey - 12}`
                  : `M ${ex - rx - 1} ${ey - 12} Q ${ex} ${ey - 6} ${ex + rx + 1} ${ey - 1}`
              }
              stroke="#111827"
              strokeWidth={2.8}
              strokeLinecap="round"
              fill="none"
            />
          </g>
        )}

        {hasLashes && (
          <g stroke="#0B0F19" strokeWidth={2.5} strokeLinecap="round" fill="none">
            <path
              d={`M ${ex + side * (rx - 1)} ${isHalfLid ? lidY - 0.5 : ey - ry + 6} Q ${ex + side * (rx + 5.5)} ${isHalfLid ? lidY - 3 : ey - ry + 1} ${ex + side * (rx + 9)} ${isHalfLid ? lidY - 6 : ey - ry - 2.5}`}
            />
            <path
              d={`M ${ex + side * (rx - 4)} ${isHalfLid ? lidY - 1.5 : ey - ry + 3} Q ${ex + side * (rx + 2.5)} ${isHalfLid ? lidY - 6 : ey - ry - 2} ${ex + side * (rx + 5)} ${isHalfLid ? lidY - 10 : ey - ry - 6.5}`}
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
            d={`M -14 ${my - 4} Q 0 ${my - 7} 14 ${my - 4} Q 13 ${my + 14} 0 ${my + 14} Q -13 ${my + 14} -14 ${my - 4} Z`}
            fill="#2B1115"
            stroke="#111827"
            strokeWidth={2.6}
          />
          <path
            d={`M -10.5 ${my - 3} Q 0 ${my - 5.5} 10.5 ${my - 3} L 9.5 ${my + 2} L -9.5 ${my + 2} Z`}
            fill="#FFFFFF"
          />
          <ellipse cx={0} cy={my + 9} rx={7} ry={3.2} fill="#FB7185" />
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
            strokeWidth={2.5}
          />
          <line x1={-9} y1={my + 1.8} x2={9} y2={my + 1.8} stroke="#94A3B8" strokeWidth={1.2} />
          <line x1={-4} y1={my - 3.5} x2={-4} y2={my + 7} stroke="#CBD5E1" strokeWidth={1.1} />
          <line x1={4} y1={my - 3.5} x2={4} y2={my + 7} stroke="#CBD5E1" strokeWidth={1.1} />
        </g>
      );
    }

    if (mouth === 'round_o') {
      return (
        <g>
          <ellipse
            cx={0}
            cy={my + 3}
            rx={6.5}
            ry={8.2}
            fill="#2B1115"
            stroke="#111827"
            strokeWidth={2.6}
          />
          <ellipse cx={0} cy={my + 7.2} rx={3.5} ry={2.0} fill="#FB7185" opacity={0.85} />
        </g>
      );
    }

    if (mouth === 'small_open') {
      return (
        <g>
          <path
            d={`M -10 ${my - 1} Q 0 ${my - 3.8} 10 ${my - 1} Q 9 ${my + 8} 0 ${my + 8} Q -9 ${my + 8} -10 ${my - 1} Z`}
            fill="#2B1115"
            stroke="#111827"
            strokeWidth={2.5}
          />
          <line x1={-6} y1={my + 0.5} x2={6} y2={my + 0.5} stroke="#FFFFFF" strokeWidth={2.2} />
          <ellipse cx={0} cy={my + 5.3} rx={4.2} ry={1.7} fill="#FB7185" opacity={0.85} />
        </g>
      );
    }

    if (emotion === 'smug') {
      return (
        <g>
          <path
            d={`M -9 ${my + 2} Q 2 ${my + 5} 12 ${my - 3.5}`}
            stroke="#111827"
            strokeWidth={2.8}
            strokeLinecap="round"
            fill="none"
          />
          <path
            d={`M 10.5 ${my - 6} Q 14 ${my - 3} 11.5 ${my + 0.5}`}
            stroke="#111827"
            strokeWidth={1.8}
            strokeLinecap="round"
            fill="none"
            opacity={0.5}
          />
        </g>
      );
    }
    if (emotion === 'skeptical') {
      return (
        <path
          d={`M -9.5 ${my + 2.5} Q 0 ${my + 1} 10.5 ${my - 1.5}`}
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
          d={`M -10 ${my + 3.5} Q 0 ${my - 3} 10 ${my + 3.5}`}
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
          d={`M -9 ${my + 3.5} Q -3 ${my - 1.5} 0 ${my + 1} Q 3 ${my - 1.5} 9 ${my + 3.5}`}
          stroke="#111827"
          strokeWidth={2.7}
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
          ry={6.5}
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
        strokeWidth={2.7}
        strokeLinecap="round"
        fill="none"
      />
    );
  };

  const renderEmotionCue = () => {
    if (emotion === 'worried') {
      const dropBob = Math.sin(frame * 0.25) * 2.2;
      return (
        <g transform={`translate(56, ${-15 + dropBob})`}>
          <path
            d="M 0 -9 Q 7 1 5.5 7 A 5.8 5.8 0 1 1 -5.5 7 Q -7 1 0 -9 Z"
            fill="#60A5FA"
            stroke="#1E293B"
            strokeWidth={2.0}
          />
          <circle cx={-1.8} cy={4} r={1.5} fill="#FFFFFF" opacity={0.9} />
        </g>
      );
    }

    if (emotion === 'angry') {
      const throb = 0.92 + Math.sin(frame * 0.4) * 0.1;
      return (
        <g
          transform={`translate(52, -34) scale(${throb})`}
          stroke="#DC2626"
          strokeWidth={2.8}
          strokeLinecap="round"
          fill="none"
        >
          <path d="M -6 -2 Q -1 -2 -1 -7" />
          <path d="M 6 -2 Q 1 -2 1 -7" />
          <path d="M -6 4 Q -1 4 -1 9" />
          <path d="M 6 4 Q 1 4 1 9" />
        </g>
      );
    }

    if (emotion === 'shocked') {
      return (
        <g stroke="#111827" strokeWidth={2.8} strokeLinecap="round">
          <line x1={-52} y1={-36} x2={-61} y2={-44} />
          <line x1={-56} y1={-25} x2={-66} y2={-28} />
          <line x1={52} y1={-36} x2={61} y2={-44} />
          <line x1={56} y1={-25} x2={66} y2={-28} />
        </g>
      );
    }

    if (emotion === 'smug') {
      const glint = 0.78 + Math.sin(frame * 0.22) * 0.22;
      return (
        <g transform={`translate(52, -32) scale(${glint})`}>
          <path
            d="M 0 -8 L 2.2 -2.2 L 8 0 L 2.2 2.2 L 0 8 L -2.2 2.2 L -8 0 L -2.2 -2.2 Z"
            fill="#FBBF24"
            stroke="#92400E"
            strokeWidth={1.2}
          />
        </g>
      );
    }

    return null;
  };

  const blushOpacity =
    emotion === 'angry' ? 0.34 : emotion === 'worried' || emotion === 'shocked' ? 0.26 : 0.18;

  return (
    <g>
      {/* Clean soft cheek blush */}
      <g opacity={blushOpacity}>
        <ellipse cx={leftEyeX - 14} cy={18} rx={11} ry={5.5} fill={emotion === 'angry' ? '#EF4444' : '#FB7185'} />
        <ellipse cx={rightEyeX + 14} cy={18} rx={11} ry={5.5} fill={emotion === 'angry' ? '#EF4444' : '#FB7185'} />
      </g>

      {renderEye(leftEyeX, -1)}
      {renderEye(rightEyeX, 1)}

      {/* Subtle clean curved nose */}
      <path
        d={`M ${-1 * lookDirection} 10 Q ${5.5 * lookDirection} 18 ${-0.5 * lookDirection} 22`}
        stroke="#111827"
        strokeWidth={2.4}
        strokeLinecap="round"
        fill="none"
        opacity={0.78}
      />

      {renderBrow(-1)}
      {renderBrow(1)}

      {glasses && (
        <g>
          {glassesStyle === 'round' ? (
            <>
              <line x1={leftEyeX - 18} y1={eyeY - 2} x2={-76} y2={eyeY - 5} stroke="#1F2937" strokeWidth={2.3} />
              <line x1={rightEyeX + 18} y1={eyeY - 2} x2={76} y2={eyeY - 5} stroke="#1F2937" strokeWidth={2.3} />
              <circle
                cx={leftEyeX}
                cy={eyeY}
                r={18}
                fill="rgba(255,255,255,0.08)"
                stroke="#1F2937"
                strokeWidth={2.8}
              />
              <circle
                cx={rightEyeX}
                cy={eyeY}
                r={18}
                fill="rgba(255,255,255,0.08)"
                stroke="#1F2937"
                strokeWidth={2.8}
              />
              <line x1={leftEyeX - 10} y1={eyeY - 9} x2={leftEyeX - 3} y2={eyeY - 12} stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" opacity={0.48} />
              <line x1={rightEyeX - 10} y1={eyeY - 9} x2={rightEyeX - 3} y2={eyeY - 12} stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" opacity={0.48} />
              <path
                d={`M ${leftEyeX + 18} ${eyeY - 1} Q 0 ${eyeY - 5} ${rightEyeX - 18} ${eyeY - 1}`}
                stroke="#1F2937"
                strokeWidth={2.5}
                fill="none"
              />
            </>
          ) : (
            <>
              <line x1={leftEyeX - 19} y1={eyeY - 3} x2={-76} y2={eyeY - 6} stroke="#1F2937" strokeWidth={2.3} />
              <line x1={rightEyeX + 19} y1={eyeY - 3} x2={76} y2={eyeY - 6} stroke="#1F2937" strokeWidth={2.3} />
              <rect
                x={leftEyeX - 18.5}
                y={eyeY - 14.5}
                width={37}
                height={27}
                rx={5.5}
                fill="rgba(255,255,255,0.08)"
                stroke="#1F2937"
                strokeWidth={2.8}
              />
              <rect
                x={rightEyeX - 18.5}
                y={eyeY - 14.5}
                width={37}
                height={27}
                rx={5.5}
                fill="rgba(255,255,255,0.08)"
                stroke="#1F2937"
                strokeWidth={2.8}
              />
              <line x1={leftEyeX - 12} y1={eyeY - 8} x2={leftEyeX - 4} y2={eyeY - 11} stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" opacity={0.45} />
              <line x1={rightEyeX - 12} y1={eyeY - 8} x2={rightEyeX - 4} y2={eyeY - 11} stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" opacity={0.45} />
              <line
                x1={leftEyeX + 18.5}
                y1={eyeY - 2}
                x2={rightEyeX - 18.5}
                y2={eyeY - 2}
                stroke="#1F2937"
                strokeWidth={2.5}
              />
            </>
          )}
        </g>
      )}

      {renderMouth()}
      {renderEmotionCue()}
    </g>
  );
};

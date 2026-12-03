import React from 'react';
import { Easing, interpolate } from 'remotion';
import type {
  CharacterAction,
  CharacterAppearance,
  CharacterEmotion,
  MouthShape,
  PropId,
} from '@stickman/shared';
import {
  type CharacterAssetConfig,
  getCharacterAssetConfig,
} from '../assets/characterAssets';
import { FaceLayer } from './FaceLayer';
import { PROP_ASSET_REGISTRY, PropLayer } from './PropLayer';

interface StickmanPuppetProps {
  character: CharacterAppearance;
  x: number;
  y: number;
  scale?: number;
  facing?: 1 | -1;
  frame: number;
  durationInFrames?: number;
  action: CharacterAction;
  emotion: CharacterEmotion;
  mouth: MouthShape;
  prop: PropId;
  propLabel?: string;
  isSpeaking: boolean;
  seated?: boolean;
}

interface JointAngles {
  upperArmL: number;
  forearmL: number;
  upperArmR: number;
  forearmR: number;
  shoulderLift: number;
  headTilt: number;
  bodyLean: number;
  stride: number;
  kneeLiftL: number;
  kneeLiftR: number;
  bodyBob: number;
  walkOffsetX: number;
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function limbEnd(
  startX: number,
  startY: number,
  angleDeg: number,
  length: number
): { x: number; y: number } {
  const rad = degToRad(angleDeg);
  return {
    x: startX + Math.sin(rad) * length,
    y: startY + Math.cos(rad) * length,
  };
}

/**
 * 2-bone analytical IK for the right arm so hand lands cleanly at a target (e.g. phone against cheek)
 */
function solveArmIK(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  l1: number,
  l2: number,
  bendSign: 1 | -1 = 1
): { elbow: { x: number; y: number }; hand: { x: number; y: number } } {
  const dx = tx - sx;
  const dy = ty - sy;
  const rawDist = Math.hypot(dx, dy);
  const maxReach = l1 + l2 - 1;
  const minReach = Math.abs(l1 - l2) + 1;
  const dist = Math.max(minReach, Math.min(maxReach, rawDist));

  const nx = dx / (rawDist || 1);
  const ny = dy / (rawDist || 1);
  const hand = { x: sx + nx * dist, y: sy + ny * dist };

  const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
  const clampedCos = Math.max(-1, Math.min(1, cosA));
  const a = Math.acos(clampedCos);
  const baseAngle = Math.atan2(dy, dx);
  const shoulderAngle = baseAngle + bendSign * a;

  const elbow = {
    x: sx + Math.cos(shoulderAngle) * l1,
    y: sy + Math.sin(shoulderAngle) * l1,
  };
  return { elbow, hand };
}

function getMouthEmphasisWeight(mouth: MouthShape, isSpeaking: boolean): number {
  if (!isSpeaking) return 0;
  if (mouth === 'wide_open') return 1.0;
  if (mouth === 'round_o') return 0.85;
  if (mouth === 'small_open') return 0.55;
  return 0.18;
}

function computePose(
  action: CharacterAction,
  frame: number,
  durationInFrames: number,
  isSpeaking: boolean,
  mouth: MouthShape,
  asset: CharacterAssetConfig
): JointAngles {
  const ease = Easing.inOut(Easing.cubic);
  const t = interpolate(frame, [0, 16], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: ease,
  });

  // Smooth fade-in on scene entry + settle hold over final ~10 frames before cut
  const fadeIn = interpolate(frame, [0, 9], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.quad),
  });
  const tailStart = Math.max(14, durationInFrames - 12);
  const fadeOutHold = interpolate(frame, [tailStart, durationInFrames], [1, 0.25], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.quad),
  });

  const preset = asset.posePresets[action];
  const gestureScale = preset?.gestureScale ?? 1;
  const mouthEmphasis = getMouthEmphasisWeight(mouth, isSpeaking);
  const speechEnvelope = fadeIn * fadeOutHold * (0.45 + 0.55 * mouthEmphasis) * gestureScale;

  // Dual-harmonic breathing & micro-sway prevents robotic single-sine repetition
  const breath = Math.sin(frame * 0.082) * 2.4 + Math.sin(frame * 0.037 + 0.9) * 0.85;
  const speakWave = isSpeaking
    ? (Math.sin(frame * 0.17) * 2.6 + Math.sin(frame * 0.09 + 0.7) * 1.1) * speechEnvelope
    : 0;
  const emphasisGesture = isSpeaking
    ? Math.pow(0.5 - 0.5 * Math.cos(frame * 0.1), 1.8) * speechEnvelope
    : 0;
  // Natural emphasis nods on active dialogue + gentle listener reaction sway
  const nodAccent = isSpeaking
    ? (Math.sin(frame * 0.15) * 2.9 + Math.sin(frame * 0.065) * 1.1) * speechEnvelope
    : Math.sin(frame * 0.055 + 0.5) * 1.3;

  const base: JointAngles = {
    upperArmL: -16 - emphasisGesture * 17,
    forearmL: -8 - emphasisGesture * 68,
    upperArmR: 16 + speakWave * 1.1,
    forearmR: 26 + speakWave * 1.8,
    shoulderLift: breath * 0.42 - emphasisGesture * 2.4,
    headTilt: nodAccent + (preset?.headTiltBias ?? 0),
    bodyLean:
      (isSpeaking
        ? Math.sin(frame * 0.085) * 1.9 * speechEnvelope
        : Math.sin(frame * 0.045) * 0.8) + (preset?.bodyLeanBias ?? 0),
    stride: 0,
    kneeLiftL: 0,
    kneeLiftR: 0,
    bodyBob: breath - Math.abs(speakWave) * 0.25,
    walkOffsetX: 0,
  };

  if (action === 'talk_on_phone') {
    return {
      ...base,
      upperArmL: -16 - emphasisGesture * 22,
      forearmL: -6 - emphasisGesture * 82,
      headTilt: interpolate(t, [0, 1], [0, -3.5]) + nodAccent * 0.7,
    };
  }

  if (action === 'hold_receipt') {
    return {
      ...base,
      upperArmR: interpolate(t, [0, 1], [14, 34]) + speakWave * 0.65,
      forearmR: interpolate(t, [0, 1], [24, 96]) + speakWave * 0.9,
      upperArmL: -16 - emphasisGesture * 14,
      forearmL: -8 - emphasisGesture * 48,
      headTilt: 2 + nodAccent * 0.75,
    };
  }

  if (action === 'point') {
    const jab = Math.sin(frame * 0.22) * 4.2 * speechEnvelope;
    return {
      ...base,
      upperArmR: interpolate(t, [0, 1], [18, 78]) + jab,
      forearmR: interpolate(t, [0, 1], [26, 88]) + jab * 0.6,
      upperArmL: -18 - emphasisGesture * 14,
      forearmL: -10 - emphasisGesture * 42,
      headTilt: 3 + nodAccent * 0.5 + (preset?.headTiltBias ?? 0),
      bodyLean: 2.5 + Math.sin(frame * 0.11) * 1.3 * speechEnvelope + (preset?.bodyLeanBias ?? 0),
    };
  }

  if (action === 'shrug') {
    const shrugPulse = Math.sin(frame * 0.15) * 2.5 * speechEnvelope;
    return {
      ...base,
      upperArmL: interpolate(t, [0, 1], [-16, -46]) - shrugPulse,
      forearmL: interpolate(t, [0, 1], [-8, -110]) - shrugPulse,
      upperArmR: interpolate(t, [0, 1], [16, 46]) + shrugPulse,
      forearmR: interpolate(t, [0, 1], [26, 110]) + shrugPulse,
      shoulderLift: interpolate(t, [0, 1], [0, -10]) + breath * 0.4,
      headTilt: interpolate(t, [0, 1], [0, 4.5]) + nodAccent * 0.5 + (preset?.headTiltBias ?? 0),
    };
  }

  if (action === 'walk_in') {
    const walkT = interpolate(frame, [0, 28], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.cubic),
    });
    const walkActive = 1 - walkT;
    const cycle = frame * 0.44;
    const step = Math.sin(cycle) * 22 * walkActive;
    const liftL = Math.max(0, -Math.sin(cycle)) * 16 * walkActive;
    const liftR = Math.max(0, Math.sin(cycle)) * 16 * walkActive;

    return {
      ...base,
      walkOffsetX: interpolate(walkT, [0, 1], [-220, 0]),
      stride: step,
      kneeLiftL: liftL,
      kneeLiftR: liftR,
      upperArmL: -14 - step * 0.7 - emphasisGesture * 14 * walkT,
      forearmL: -10 - step * 0.45 - emphasisGesture * 48 * walkT,
      upperArmR: 22 + step * 0.6,
      forearmR: 76 + step * 0.3,
      bodyBob: Math.abs(Math.sin(cycle)) * -8 * walkActive + breath,
      bodyLean: 3.5 * walkActive + base.bodyLean * walkT,
    };
  }

  if (action === 'nod') {
    const nodCycle = Math.sin(frame * 0.28) * 6.0 * (fadeIn * fadeOutHold);
    return {
      ...base,
      headTilt: nodCycle + (preset?.headTiltBias ?? 0),
      upperArmL: -15 - emphasisGesture * 12,
      forearmL: 10 - emphasisGesture * 36,
      upperArmR: 15 + speakWave * 0.7,
      forearmR: 22 + speakWave * 1.0,
    };
  }

  return base;
}

export const StickmanPuppet: React.FC<StickmanPuppetProps> = ({
  character,
  x,
  y,
  scale = 1,
  facing = 1,
  frame,
  durationInFrames = 180,
  action,
  emotion,
  mouth,
  prop,
  propLabel,
  isSpeaking,
  seated = false,
}) => {
  const asset = getCharacterAssetConfig(character);
  const pose = computePose(action, frame, durationInFrames, isSpeaking, mouth, asset);
  const shirtStyle = character.shirt_style ?? 'casual';
  const hasLashes = asset.hasLashes;

  const hipY = -205 + pose.bodyBob;
  const shoulderY = -345 + pose.bodyBob + pose.shoulderLift;
  const headY = -440 + pose.bodyBob + pose.shoulderLift * 0.5;

  const shoulderLX = -22;
  const shoulderRX = 22;
  const elbowL = limbEnd(shoulderLX, shoulderY + 12, pose.upperArmL, 74);
  const handL = limbEnd(elbowL.x, elbowL.y, pose.forearmL, 68);

  const effectiveProp: PropId =
    prop !== 'none' ? prop : action === 'talk_on_phone' ? 'phone' : 'none';

  // Use 2-bone IK for talk_on_phone so the orange phone hugs the speaker's cheek/ear cleanly
  let elbowR: { x: number; y: number };
  let handR: { x: number; y: number };

  if (action === 'talk_on_phone') {
    const phoneEase = interpolate(frame, [0, 12], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.inOut(Easing.cubic),
    });
    const restHand = limbEnd(
      limbEnd(shoulderRX, shoulderY + 12, 18, 74).x,
      limbEnd(shoulderRX, shoulderY + 12, 18, 74).y,
      26,
      68
    );
    const earHandTargetX = 68;
    const earHandTargetY = headY + 28 + (isSpeaking ? Math.sin(frame * 0.18) * 1.8 : 0);
    const tx = interpolate(phoneEase, [0, 1], [restHand.x, earHandTargetX]);
    const ty = interpolate(phoneEase, [0, 1], [restHand.y, earHandTargetY]);
    const solved = solveArmIK(shoulderRX, shoulderY + 12, tx, ty, 78, 74, 1);
    elbowR = solved.elbow;
    handR = solved.hand;
  } else {
    elbowR = limbEnd(shoulderRX, shoulderY + 12, pose.upperArmR, 74);
    handR = limbEnd(elbowR.x, elbowR.y, pose.forearmR, 68);
  }

  const hipLX = -15;
  const hipRX = 15;
  const footLX = seated ? 40 : -20 - pose.stride * 1.25;
  const footRX = seated ? 72 : 20 + pose.stride * 1.25;
  const footLY = seated ? hipY + 188 : -6 - pose.kneeLiftL;
  const footRY = seated ? hipY + 188 : -6 - pose.kneeLiftR;
  const kneeLX = seated ? hipLX + 46 : (hipLX + footLX) / 2 - pose.stride * 0.2;
  const kneeLY = seated ? hipY + 42 : hipY + 100 - pose.kneeLiftL * 0.65;
  const kneeRX = seated ? hipRX + 48 : (hipRX + footRX) / 2 + pose.stride * 0.2;
  const kneeRY = seated ? hipY + 42 : hipY + 100 - pose.kneeLiftR * 0.65;

  const propOffset =
    effectiveProp !== 'none'
      ? asset.propAnchors[effectiveProp] ?? PROP_ASSET_REGISTRY[effectiveProp].defaultAnchor
      : { dx: 0, dy: 0, rot: 0 };
  const propAnchor = {
    x: handR.x + propOffset.dx,
    y: handR.y + propOffset.dy,
    rot: propOffset.rot,
  };

  const renderHairBack = () => {
    const hc = character.hair_color;
    if (character.hair_style === 'ponytail') {
      return (
        <g>
          <path
            d="M -56 -24 Q -105 -12 -96 58 Q -74 36 -58 14 Z"
            fill={hc}
            stroke="#111827"
            strokeWidth={4}
          />
          <circle cx={-66} cy={-24} r={9} fill="#F43F5E" stroke="#111827" strokeWidth={2.5} />
        </g>
      );
    }
    if (character.hair_style === 'bun') {
      return (
        <g>
          <circle cx={-50} cy={-56} r={28} fill={hc} stroke="#111827" strokeWidth={4} />
          <path
            d="M -82 22 Q -90 66 -54 70 L 54 70 Q 90 66 82 22 Q 82 -82 0 -86 Q -82 -82 -82 22 Z"
            fill={hc}
            stroke="#111827"
            strokeWidth={4}
          />
        </g>
      );
    }
    if (character.hair_style === 'bob_cut' || character.hair_style === 'wavy_long') {
      const flare = character.hair_style === 'wavy_long' ? 104 : 88;
      return (
        <path
          d={`M -84 12 Q -104 68 -64 ${flare} Q -20 ${flare + 6} 0 ${flare + 2} Q 20 ${flare + 6} 64 ${flare} Q 104 68 84 12 Q 84 -88 0 -92 Q -84 -88 -84 12 Z`}
          fill={hc}
          stroke="#111827"
          strokeWidth={4.2}
          strokeLinejoin="round"
        />
      );
    }
    return null;
  };

  const renderHairFront = () => {
    const hc = character.hair_color;
    if (character.hair_style === 'curly_fade') {
      return (
        <g>
          <path
            d="M -74 -16 Q -82 -56 -62 -78 Q -34 -98 0 -98 Q 36 -98 64 -78 Q 82 -56 74 -16 Q 60 -44 34 -46 Q 10 -38 -16 -46 Q -52 -46 -74 -16 Z"
            fill={hc}
            stroke="#111827"
            strokeWidth={4}
            strokeLinejoin="round"
          />
          <path
            d="M -42 -72 Q -18 -84 8 -74 Q 32 -84 52 -66"
            stroke="#FFFFFF"
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
            opacity={0.22}
          />
        </g>
      );
    }
    if (character.hair_style === 'slick_part') {
      return (
        <g>
          <path
            d="M -78 -10 Q -84 -58 -48 -82 Q -8 -98 38 -88 Q 80 -72 78 -10 Q 66 -38 42 -44 Q 14 -50 -24 -40 Q -58 -36 -78 -10 Z"
            fill={hc}
            stroke="#111827"
            strokeWidth={4}
            strokeLinejoin="round"
          />
          <path
            d="M -32 -68 Q 4 -54 36 -56"
            stroke="#111827"
            strokeWidth={2.5}
            strokeLinecap="round"
            fill="none"
            opacity={0.55}
          />
          <path
            d="M -18 -78 Q 18 -82 48 -66"
            stroke="#FFFFFF"
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
            opacity={0.22}
          />
        </g>
      );
    }
    return (
      <g>
        <path
          d="M -82 -8 Q -84 -88 0 -92 Q 84 -88 82 -8 Q 74 -42 48 -58 Q 22 -36 -18 -40 Q -52 -36 -64 16 Q -78 2 -82 -8 Z"
          fill={hc}
          stroke="#111827"
          strokeWidth={4.2}
          strokeLinejoin="round"
        />
        <path
          d="M -20 -72 Q 16 -54 46 -58"
          stroke="#111827"
          strokeWidth={2.5}
          strokeLinecap="round"
          fill="none"
          opacity={0.55}
        />
        <path
          d="M -34 -74 Q 4 -84 40 -70"
          stroke="#FFFFFF"
          strokeWidth={2.2}
          strokeLinecap="round"
          fill="none"
          opacity={0.28}
        />
      </g>
    );
  };

  const renderClothing = () => {
    return (
      <g>
        <path
          d={`M -25 ${shoulderY + 2} Q 0 ${shoulderY - 4} 25 ${shoulderY + 2} L 34 ${shoulderY + 30} L 42 ${hipY + 12} Q 0 ${hipY + 16} -42 ${hipY + 12} L -34 ${shoulderY + 30} Z`}
          fill={character.shirt_color}
          stroke="#111827"
          strokeWidth={4}
          strokeLinejoin="round"
        />

        {shirtStyle === 'blazer' && (
          <g>
            <polygon
              points={`-11,${shoulderY} 11,${shoulderY} 0,${shoulderY + 46}`}
              fill="#FFFFFF"
              stroke="#111827"
              strokeWidth={2.4}
            />
            <path
              d={`M -14 ${shoulderY} L -3 ${shoulderY + 48} L -18 ${shoulderY + 34} Z`}
              fill={character.shirt_color}
              stroke="#111827"
              strokeWidth={2.2}
            />
            <path
              d={`M 14 ${shoulderY} L 3 ${shoulderY + 48} L 18 ${shoulderY + 34} Z`}
              fill={character.shirt_color}
              stroke="#111827"
              strokeWidth={2.2}
            />
            <rect
              x={9}
              y={shoulderY + 56}
              width={11}
              height={16}
              rx={2}
              fill={asset.lapelAccentColor}
              stroke="#111827"
              strokeWidth={1.8}
            />
          </g>
        )}

        {shirtStyle === 'suit_tie' && (
          <g>
            <polygon
              points={`-12,${shoulderY} 12,${shoulderY} 0,${shoulderY + 52}`}
              fill="#FFFFFF"
              stroke="#111827"
              strokeWidth={2.2}
            />
            <polygon
              points={`-3.5,${shoulderY + 4} 3.5,${shoulderY + 4} 5,${shoulderY + 58} 0,${shoulderY + 68} -5,${shoulderY + 58}`}
              fill={asset.tieColor}
              stroke="#111827"
              strokeWidth={2}
            />
          </g>
        )}

        {shirtStyle === 'cardigan' && (
          <g>
            <polygon
              points={`-10,${shoulderY} 10,${shoulderY} 0,${shoulderY + 34}`}
              fill="#FFFFFF"
              stroke="#111827"
              strokeWidth={2.2}
            />
            <line
              x1={0}
              y1={shoulderY + 34}
              x2={0}
              y2={hipY + 10}
              stroke="#111827"
              strokeWidth={2.6}
            />
            <circle cx={-6} cy={shoulderY + 56} r={2.8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.5} />
            <circle cx={-6} cy={shoulderY + 86} r={2.8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.5} />
          </g>
        )}

        {shirtStyle === 'hoodie' && (
          <g>
            <path
              d={`M -16 ${shoulderY} Q 0 ${shoulderY + 20} 16 ${shoulderY}`}
              fill="none"
              stroke="#111827"
              strokeWidth={3}
            />
            <line
              x1={-7}
              y1={shoulderY + 14}
              x2={-7}
              y2={shoulderY + 46}
              stroke="#FFFFFF"
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <line
              x1={7}
              y1={shoulderY + 14}
              x2={7}
              y2={shoulderY + 46}
              stroke="#FFFFFF"
              strokeWidth={2.4}
              strokeLinecap="round"
            />
          </g>
        )}
      </g>
    );
  };

  return (
    <g
      transform={`translate(${x + pose.walkOffsetX * facing}, ${y}) scale(${scale * facing}, ${scale})`}
    >
      {!seated && <ellipse cx={0} cy={4} rx={52} ry={10} fill="rgba(15, 23, 42, 0.14)" />}

      <g transform={`rotate(${pose.bodyLean}, 0, ${hipY})`}>
        {/* Back Arm (Left) */}
        <g>
          <line
            x1={shoulderLX}
            y1={shoulderY + 12}
            x2={elbowL.x}
            y2={elbowL.y}
            stroke="#111827"
            strokeWidth={asset.limbStrokeWidth}
            strokeLinecap="round"
          />
          <line
            x1={elbowL.x}
            y1={elbowL.y}
            x2={handL.x}
            y2={handL.y}
            stroke="#111827"
            strokeWidth={asset.limbStrokeWidth}
            strokeLinecap="round"
          />
          <circle cx={handL.x} cy={handL.y} r={8.5} fill="#111827" />
        </g>

        {/* Thin Stick Legs + Flat Cartoon L-Shoes */}
        <g>
          <polyline
            points={`${hipLX},${hipY + 8} ${kneeLX},${kneeLY} ${footLX},${footLY}`}
            fill="none"
            stroke="#111827"
            strokeWidth={7.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={`${hipRX},${hipY + 8} ${kneeRX},${kneeRY} ${footRX},${footRY}`}
            fill="none"
            stroke="#111827"
            strokeWidth={7.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={`M ${footLX - 6} ${footLY - 4} L ${footLX - 6} ${footLY + 8} L ${footLX + 24} ${footLY + 8} Q ${footLX + 24} ${footLY - 4} ${footLX + 6} ${footLY - 4} Z`}
            fill="#111827"
          />
          <path
            d={`M ${footRX - 6} ${footRY - 4} L ${footRX - 6} ${footRY + 8} L ${footRX + 24} ${footRY + 8} Q ${footRX + 24} ${footRY - 4} ${footRX + 6} ${footRY - 4} Z`}
            fill="#111827"
          />
        </g>

        {/* Clothing / Torso */}
        {renderClothing()}

        {/* Neck */}
        <line
          x1={0}
          y1={shoulderY + 2}
          x2={0}
          y2={headY + 66}
          stroke="#111827"
          strokeWidth={7.5}
          strokeLinecap="round"
        />

        {/* Large Expressive Head Group */}
        <g transform={`translate(0, ${headY}) rotate(${pose.headTilt})`}>
          {renderHairBack()}
          <circle
            cx={0}
            cy={0}
            r={asset.headRadius}
            fill={character.skin_tone}
            stroke="#111827"
            strokeWidth={4.2}
          />
          <ellipse cx={-44} cy={22} rx={11} ry={6} fill="#FB7185" opacity={0.14} />
          <ellipse cx={44} cy={22} rx={11} ry={6} fill="#FB7185" opacity={0.14} />
          <FaceLayer
            frame={frame}
            characterKey={character.id}
            emotion={emotion}
            mouth={mouth}
            glasses={character.glasses}
            glassesStyle={character.glasses_style}
            hasLashes={hasLashes}
            lookDirection={1}
          />
          {renderHairFront()}
          {character.accessory === 'cap' && (
            <g>
              <path
                d="M -76 -34 Q -68 -98 0 -100 Q 68 -98 76 -34 Z"
                fill={character.shirt_color}
                stroke="#111827"
                strokeWidth={4}
              />
              <path
                d="M 14 -36 L 98 -24 Q 100 -14 16 -20 Z"
                fill="#1E293B"
                stroke="#111827"
                strokeWidth={3.5}
              />
            </g>
          )}
        </g>

        {/* Front Arm (Right) + Prop */}
        <g>
          <line
            x1={shoulderRX}
            y1={shoulderY + 12}
            x2={elbowR.x}
            y2={elbowR.y}
            stroke="#111827"
            strokeWidth={asset.limbStrokeWidth}
            strokeLinecap="round"
          />
          <line
            x1={elbowR.x}
            y1={elbowR.y}
            x2={handR.x}
            y2={handR.y}
            stroke="#111827"
            strokeWidth={asset.limbStrokeWidth}
            strokeLinecap="round"
          />
          <PropLayer
            prop={effectiveProp}
            propLabel={propLabel}
            x={propAnchor.x}
            y={propAnchor.y}
            rotation={propAnchor.rot}
            facing={1}
          />
          <circle cx={handR.x} cy={handR.y} r={8} fill="#111827" />
        </g>
      </g>
    </g>
  );
};

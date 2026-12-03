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
  isReactionBeat?: boolean;
  seated?: boolean;
  seatMode?: 'chair' | 'sofa';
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
  if (mouth === 'teeth_grit') return 0.65;
  if (mouth === 'small_open') return 0.55;
  return 0.16;
}

function computePose(
  action: CharacterAction,
  frame: number,
  durationInFrames: number,
  isSpeaking: boolean,
  mouth: MouthShape,
  asset: CharacterAssetConfig,
  seated: boolean
): JointAngles {
  const ease = Easing.inOut(Easing.cubic);
  const t = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: ease,
  });

  const fadeIn = interpolate(frame, [0, 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.quad),
  });
  const tailStart = Math.max(12, durationInFrames - 10);
  const fadeOutHold = interpolate(frame, [tailStart, durationInFrames], [1, 0.25], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.quad),
  });

  const preset = asset.posePresets[action];
  const gestureScale = preset?.gestureScale ?? 1;
  const mouthEmphasis = getMouthEmphasisWeight(mouth, isSpeaking);
  const speechEnvelope = fadeIn * fadeOutHold * (0.42 + 0.58 * mouthEmphasis) * gestureScale;

  const breath = Math.sin(frame * 0.075) * 1.9 + Math.sin(frame * 0.033 + 0.9) * 0.7;
  const speakWave = isSpeaking
    ? (Math.sin(frame * 0.16) * 2.2 + Math.sin(frame * 0.085 + 0.7) * 0.95) * speechEnvelope
    : 0;
  const emphasisGesture = isSpeaking
    ? Math.pow(0.5 - 0.5 * Math.cos(frame * 0.11), 1.7) * speechEnvelope
    : 0;
  const nodAccent = isSpeaking
    ? (Math.sin(frame * 0.14) * 2.5 + Math.sin(frame * 0.06) * 0.9) * speechEnvelope
    : Math.sin(frame * 0.05 + 0.5) * 1.1;

  const base: JointAngles = {
    upperArmL: seated ? -12 - emphasisGesture * 16 : -10 - emphasisGesture * 15,
    forearmL: seated ? 12 - emphasisGesture * 52 : -4 - emphasisGesture * 58,
    upperArmR: seated ? 14 + speakWave * 0.9 : 11 + speakWave * 0.9,
    forearmR: seated ? 28 + speakWave * 1.5 : 16 + speakWave * 1.4,
    shoulderLift: breath * 0.36 - emphasisGesture * 2.0,
    headTilt: nodAccent + (preset?.headTiltBias ?? 0),
    bodyLean:
      (isSpeaking
        ? Math.sin(frame * 0.08) * 1.5 * speechEnvelope
        : Math.sin(frame * 0.04) * 0.65) + (preset?.bodyLeanBias ?? 0),
    stride: 0,
    kneeLiftL: 0,
    kneeLiftR: 0,
    bodyBob: breath - Math.abs(speakWave) * 0.2,
    walkOffsetX: 0,
  };

  if (action === 'typing') {
    const typeA = Math.sin(frame * 0.85) * 5;
    const typeB = Math.cos(frame * 0.92) * 5;
    return {
      ...base,
      upperArmL: 34,
      forearmL: 82 + typeA,
      upperArmR: 42,
      forearmR: 88 + typeB,
      headTilt: 3.5 + Math.sin(frame * 0.12) * 1.2,
      bodyLean: 3.2,
    };
  }

  if (action === 'phone_ring') {
    return {
      ...base,
      upperArmL: -12,
      forearmL: 8,
      upperArmR: 28,
      forearmR: 86 + Math.sin(frame * 1.4) * 2.2,
      headTilt: -2.2 + Math.sin(frame * 0.16) * 1.4,
    };
  }

  if (action === 'talk_on_phone') {
    return {
      ...base,
      upperArmL: -14 - emphasisGesture * 20,
      forearmL: 16 - emphasisGesture * 66,
      headTilt: interpolate(t, [0, 1], [0, -3.0]) + nodAccent * 0.65,
    };
  }

  if (action === 'hand_on_chin') {
    return {
      ...base,
      upperArmL: -12,
      forearmL: 8,
      headTilt: interpolate(t, [0, 1], [0, -3.5]) + Math.sin(frame * 0.06) * 0.8,
    };
  }

  if (action === 'arms_crossed') {
    return {
      ...base,
      upperArmL: -36,
      forearmL: 78,
      upperArmR: 36,
      forearmR: -78,
      shoulderLift: -3 + breath * 0.3,
      headTilt: -2.2 + Math.sin(frame * 0.05) * 1.1,
      bodyLean: -1.8,
    };
  }

  if (action === 'lean_in') {
    return {
      ...base,
      upperArmL: -18 - emphasisGesture * 18,
      forearmL: -34 - emphasisGesture * 48,
      upperArmR: 28 + speakWave * 1.2,
      forearmR: 74 + speakWave * 1.6,
      headTilt: interpolate(t, [0, 1], [0, 5.2]) + nodAccent * 0.6,
      bodyLean: interpolate(t, [0, 1], [0, 6.2]),
    };
  }

  if (action === 'facepalm') {
    return {
      ...base,
      upperArmL: -12,
      forearmL: 10,
      headTilt: interpolate(t, [0, 1], [0, 6.5]) + Math.sin(frame * 0.35) * 1.8,
      bodyLean: -1.5,
    };
  }

  if (action === 'check_phone') {
    return {
      ...base,
      upperArmL: -10,
      forearmL: 14,
      upperArmR: 28,
      forearmR: 104 + Math.sin(frame * 0.08) * 1.5,
      headTilt: interpolate(t, [0, 1], [0, 9.5]),
      bodyLean: 2.2,
    };
  }

  if (action === 'show_evidence') {
    return {
      ...base,
      upperArmR: interpolate(t, [0, 1], [16, 46]) + speakWave * 0.5,
      forearmR: interpolate(t, [0, 1], [22, 102]) + speakWave * 0.7,
      upperArmL: -16 - emphasisGesture * 14,
      forearmL: -10 - emphasisGesture * 42,
      headTilt: 2.4 + nodAccent * 0.5,
      bodyLean: 2.6,
    };
  }

  if (action === 'step_back') {
    const recoil = interpolate(frame, [0, 12], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.cubic),
    });
    return {
      ...base,
      walkOffsetX: interpolate(recoil, [0, 1], [0, -28]),
      upperArmL: -32,
      forearmL: -88,
      upperArmR: 26,
      forearmR: 84,
      shoulderLift: -8,
      headTilt: -4.2,
      bodyLean: -5.5,
    };
  }

  if (action === 'hold_receipt') {
    const rustle = !isSpeaking ? Math.sin(frame * 0.45) * 2.5 : 0;
    return {
      ...base,
      upperArmR: interpolate(t, [0, 1], [12, 30]) + speakWave * 0.6 + rustle,
      forearmR: interpolate(t, [0, 1], [20, 92]) + speakWave * 0.85 + rustle * 1.3,
      upperArmL: -12 - emphasisGesture * 12,
      forearmL: -2 - emphasisGesture * 44,
      headTilt: 1.8 + nodAccent * 0.65,
    };
  }

  if (action === 'point') {
    const jab = Math.sin(frame * 0.22) * 3.8 * speechEnvelope;
    return {
      ...base,
      upperArmR: interpolate(t, [0, 1], [16, 74]) + jab,
      forearmR: interpolate(t, [0, 1], [22, 86]) + jab * 0.55,
      upperArmL: -14 - emphasisGesture * 12,
      forearmL: -4 - emphasisGesture * 40,
      headTilt: 2.5 + nodAccent * 0.5 + (preset?.headTiltBias ?? 0),
      bodyLean: 2.2 + Math.sin(frame * 0.11) * 1.1 * speechEnvelope + (preset?.bodyLeanBias ?? 0),
    };
  }

  if (action === 'shrug') {
    const shrugPulse = Math.sin(frame * 0.14) * 2.2 * (fadeIn * fadeOutHold);
    return {
      ...base,
      upperArmL: interpolate(t, [0, 1], [-14, -44]) - shrugPulse,
      forearmL: interpolate(t, [0, 1], [-6, -108]) - shrugPulse,
      upperArmR: interpolate(t, [0, 1], [14, 44]) + shrugPulse,
      forearmR: interpolate(t, [0, 1], [20, 108]) + shrugPulse,
      shoulderLift: interpolate(t, [0, 1], [0, -9]) + breath * 0.35,
      headTilt: interpolate(t, [0, 1], [0, 3.8]) + nodAccent * 0.45 + (preset?.headTiltBias ?? 0),
    };
  }

  if (action === 'walk_in') {
    const walkT = interpolate(frame, [0, 26], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.cubic),
    });
    const walkActive = 1 - walkT;
    const cycle = frame * 0.44;
    const step = Math.sin(cycle) * 20 * walkActive;
    const liftL = Math.max(0, -Math.sin(cycle)) * 15 * walkActive;
    const liftR = Math.max(0, Math.sin(cycle)) * 15 * walkActive;

    return {
      ...base,
      walkOffsetX: interpolate(walkT, [0, 1], [-210, 0]),
      stride: step,
      kneeLiftL: liftL,
      kneeLiftR: liftR,
      upperArmL: -12 - step * 0.65 - emphasisGesture * 14 * walkT,
      forearmL: -6 - step * 0.4 - emphasisGesture * 44 * walkT,
      upperArmR: 18 + step * 0.55,
      forearmR: 72 + step * 0.3,
      bodyBob: Math.abs(Math.sin(cycle)) * -7 * walkActive + breath,
      bodyLean: 3.0 * walkActive + base.bodyLean * walkT,
    };
  }

  if (action === 'nod') {
    const nodCycle = Math.sin(frame * 0.26) * 5.2 * (fadeIn * fadeOutHold);
    return {
      ...base,
      headTilt: nodCycle + (preset?.headTiltBias ?? 0),
      upperArmL: -12 - emphasisGesture * 10,
      forearmL: 10 - emphasisGesture * 34,
      upperArmR: 14 + speakWave * 0.6,
      forearmR: 20 + speakWave * 0.9,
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
  isReactionBeat = false,
  seated = false,
  seatMode = 'chair',
}) => {
  const asset = getCharacterAssetConfig(character);
  const pose = computePose(action, frame, durationInFrames, isSpeaking, mouth, asset, seated);
  const shirtStyle = character.shirt_style ?? 'dress';
  const hasLashes = asset.hasLashes;
  const gradId = `skinGrad_${character.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

  const hipY = -205 + pose.bodyBob;
  const shoulderY = -345 + pose.bodyBob + pose.shoulderLift;
  const headY = -442 + pose.bodyBob + pose.shoulderLift * 0.5;

  const shoulderLX = -22;
  const shoulderRX = 22;
  const elbowL = limbEnd(shoulderLX, shoulderY + 12, pose.upperArmL, 72);
  const handL = limbEnd(elbowL.x, elbowL.y, pose.forearmL, 66);

  const effectiveProp: PropId =
    action === 'facepalm' || action === 'hand_on_chin'
      ? 'none'
      : prop !== 'none'
        ? prop
        : action === 'talk_on_phone' || action === 'phone_ring' || action === 'check_phone'
          ? 'phone'
          : action === 'hold_receipt'
            ? 'check_receipt'
            : action === 'show_evidence'
              ? 'camera_tablet'
              : 'none';

  let elbowR: { x: number; y: number };
  let handR: { x: number; y: number };

  if (action === 'talk_on_phone') {
    const phoneEase = interpolate(frame, [0, 10], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.inOut(Easing.cubic),
    });
    const restElbow = limbEnd(shoulderRX, shoulderY + 12, 16, 72);
    const restHand = limbEnd(restElbow.x, restElbow.y, 24, 66);
    const earHandTargetX = 78;
    const earHandTargetY = headY + 30 + (isSpeaking ? Math.sin(frame * 0.16) * 1.5 : 0);
    const tx = interpolate(phoneEase, [0, 1], [restHand.x, earHandTargetX]);
    const ty = interpolate(phoneEase, [0, 1], [restHand.y, earHandTargetY]);
    const solved = solveArmIK(shoulderRX, shoulderY + 12, tx, ty, 76, 72, 1);
    elbowR = solved.elbow;
    handR = solved.hand;
  } else if (action === 'hand_on_chin') {
    const chinEase = interpolate(frame, [0, 10], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.inOut(Easing.cubic),
    });
    const restElbow = limbEnd(shoulderRX, shoulderY + 12, 14, 72);
    const restHand = limbEnd(restElbow.x, restElbow.y, 20, 66);
    const tx = interpolate(chinEase, [0, 1], [restHand.x, 12]);
    const ty = interpolate(chinEase, [0, 1], [restHand.y, headY + 76]);
    const solved = solveArmIK(shoulderRX, shoulderY + 12, tx, ty, 76, 72, 1);
    elbowR = solved.elbow;
    handR = solved.hand;
  } else if (action === 'facepalm') {
    const palmEase = interpolate(frame, [0, 10], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.inOut(Easing.cubic),
    });
    const restElbow = limbEnd(shoulderRX, shoulderY + 12, 14, 72);
    const restHand = limbEnd(restElbow.x, restElbow.y, 20, 66);
    const tx = interpolate(palmEase, [0, 1], [restHand.x, 22]);
    const ty = interpolate(palmEase, [0, 1], [restHand.y, headY - 26]);
    const solved = solveArmIK(shoulderRX, shoulderY + 12, tx, ty, 76, 72, 1);
    elbowR = solved.elbow;
    handR = solved.hand;
  } else {
    elbowR = limbEnd(shoulderRX, shoulderY + 12, pose.upperArmR, 72);
    handR = limbEnd(elbowR.x, elbowR.y, pose.forearmR, 66);
  }

  // Natural leg geometry for standing vs chair-seated vs sofa-seated
  const hipLX = -15;
  const hipRX = 15;
  const isSofaSeated = seated && seatMode === 'sofa';
  const isChairSeated = seated && seatMode !== 'sofa';

  const kneeLX = isSofaSeated
    ? hipLX + 42
    : isChairSeated
      ? hipLX + 24
      : (hipLX + (-20 - pose.stride * 1.2)) / 2 - pose.stride * 0.2;
  const kneeRX = isSofaSeated
    ? hipRX + 46
    : isChairSeated
      ? hipRX + 28
      : (hipRX + (20 + pose.stride * 1.2)) / 2 + pose.stride * 0.2;
  const kneeLY = isSofaSeated
    ? hipY + 18
    : isChairSeated
      ? hipY + 20
      : hipY + 100 - pose.kneeLiftL * 0.65;
  const kneeRY = isSofaSeated
    ? hipY + 18
    : isChairSeated
      ? hipY + 20
      : hipY + 100 - pose.kneeLiftR * 0.65;

  const footLX = isSofaSeated ? kneeLX + 8 : isChairSeated ? kneeLX + 4 : -20 - pose.stride * 1.2;
  const footRX = isSofaSeated ? kneeRX + 10 : isChairSeated ? kneeRX + 4 : 20 + pose.stride * 1.2;
  const footLY = isSofaSeated ? -6 : isChairSeated ? hipY + 115 : -6 - pose.kneeLiftL;
  const footRY = isSofaSeated ? -6 : isChairSeated ? hipY + 115 : -6 - pose.kneeLiftR;

  const propOffset =
    effectiveProp !== 'none'
      ? asset.propAnchors[effectiveProp] ?? PROP_ASSET_REGISTRY[effectiveProp].defaultAnchor
      : { dx: 0, dy: 0, rot: 0 };
  const propAnchor = {
    x: handR.x + propOffset.dx,
    y: handR.y + propOffset.dy,
    rot:
      action === 'phone_ring'
        ? -4
        : action === 'hold_receipt' && isReactionBeat
          ? propOffset.rot + Math.sin(frame * 0.45) * 4
          : propOffset.rot,
  };

  const renderHairBack = () => {
    const hc = character.hair_color;
    if (character.hair_style === 'ponytail') {
      return (
        <g>
          <path
            d="M -56 -22 Q -108 -10 -98 62 Q -74 38 -56 14 Z"
            fill={hc}
            stroke="#111827"
            strokeWidth={3.8}
          />
          <circle cx={-66} cy={-22} r={9} fill="#F43F5E" stroke="#111827" strokeWidth={2.4} />
        </g>
      );
    }
    if (character.hair_style === 'bun') {
      return (
        <g>
          <circle cx={-48} cy={-56} r={28} fill={hc} stroke="#111827" strokeWidth={3.8} />
          <path
            d="M -82 22 Q -90 66 -54 70 L 54 70 Q 90 66 82 22 Q 82 -82 0 -88 Q -82 -82 -82 22 Z"
            fill={hc}
            stroke="#111827"
            strokeWidth={3.8}
          />
        </g>
      );
    }
    if (character.hair_style === 'bob_cut' || character.hair_style === 'wavy_long') {
      const flareY = character.hair_style === 'wavy_long' ? 98 : 80;
      const sideFlare = character.hair_style === 'wavy_long' ? 104 : 96;
      return (
        <path
          d={`M -84 8 Q -${sideFlare} 62 -68 ${flareY} Q -24 ${flareY + 8} 0 ${flareY + 3} Q 24 ${flareY + 8} 68 ${flareY} Q ${sideFlare} 62 84 8 Q 84 -88 0 -92 Q -84 -88 -84 8 Z`}
          fill={hc}
          stroke="#111827"
          strokeWidth={3.9}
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
            d="M -75 -16 Q -84 -58 -60 -82 Q -30 -98 0 -98 Q 34 -98 64 -80 Q 84 -58 75 -16 Q 60 -44 34 -46 Q 10 -38 -16 -46 Q -52 -46 -75 -16 Z"
            fill={hc}
            stroke="#111827"
            strokeWidth={3.8}
            strokeLinejoin="round"
          />
          <path
            d="M -42 -72 Q -18 -84 8 -74 Q 32 -84 52 -66"
            stroke="#FFFFFF"
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
            opacity={0.2}
          />
        </g>
      );
    }
    if (character.hair_style === 'slick_part') {
      return (
        <g>
          <path
            d="M -80 -10 Q -84 -62 -46 -86 Q -4 -100 42 -88 Q 82 -70 80 -10 Q 68 -40 42 -48 Q 14 -54 -22 -42 Q -58 -36 -80 -10 Z"
            fill={hc}
            stroke="#111827"
            strokeWidth={3.8}
            strokeLinejoin="round"
          />
          <path
            d="M -28 -68 Q 8 -54 38 -56"
            stroke="#111827"
            strokeWidth={2.2}
            strokeLinecap="round"
            fill="none"
            opacity={0.5}
          />
          <path
            d="M -16 -79 Q 18 -83 48 -67"
            stroke="#FFFFFF"
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
            opacity={0.18}
          />
        </g>
      );
    }
    // Layered swept side-parted bob / long hair matching lilly.3116899 characters
    return (
      <g>
        <path
          d="M -84 -6 Q -86 -88 0 -92 Q 86 -88 84 -6 Q 76 -42 46 -62 Q 16 -44 -20 -44 Q -54 -40 -68 18 Q -80 4 -84 -6 Z"
          fill={hc}
          stroke="#111827"
          strokeWidth={3.9}
          strokeLinejoin="round"
        />
        <path
          d="M 46 -62 Q 68 -36 74 4"
          stroke="#111827"
          strokeWidth={2.3}
          strokeLinecap="round"
          fill="none"
          opacity={0.45}
        />
        <path
          d="M -14 -72 Q 18 -56 46 -62"
          stroke="#111827"
          strokeWidth={2.4}
          strokeLinecap="round"
          fill="none"
          opacity={0.52}
        />
      </g>
    );
  };

  const renderClothing = () => {
    if (shirtStyle === 'dress') {
      // Clean sleeveless A-line shift dress matching lilly.3116899 female characters
      return (
        <g>
          <path
            d={`M -25 ${shoulderY + 2} Q 0 ${shoulderY - 3} 25 ${shoulderY + 2} L 46 ${hipY + 18} Q 0 ${hipY + 22} -46 ${hipY + 18} Z`}
            fill={character.shirt_color}
            stroke="#111827"
            strokeWidth={3.8}
            strokeLinejoin="round"
          />
          {/* Subtle collar scoop */}
          <path
            d={`M -11 ${shoulderY + 1} Q 0 ${shoulderY + 12} 11 ${shoulderY + 1}`}
            fill="none"
            stroke="#111827"
            strokeWidth={2.4}
            strokeLinecap="round"
          />
          {character.accessory === 'name_badge' && (
            <g>
              <path
                d={`M -12 ${shoulderY + 1} L 0 ${shoulderY + 48} L 12 ${shoulderY + 1}`}
                fill="none"
                stroke="#1E293B"
                strokeWidth={2.4}
              />
              <rect
                x={-8}
                y={shoulderY + 48}
                width={16}
                height={22}
                rx={2.5}
                fill="#FFFFFF"
                stroke="#111827"
                strokeWidth={2}
              />
              <rect x={-4} y={shoulderY + 53} width={8} height={5} rx={1} fill="#3B82F6" />
            </g>
          )}
        </g>
      );
    }

    return (
      <g>
        <path
          d={`M -26 ${shoulderY + 2} Q 0 ${shoulderY - 4} 26 ${shoulderY + 2} L 34 ${shoulderY + 32} L 40 ${hipY + 12} Q 0 ${hipY + 16} -40 ${hipY + 12} L -34 ${shoulderY + 32} Z`}
          fill={character.shirt_color}
          stroke="#111827"
          strokeWidth={3.8}
          strokeLinejoin="round"
        />

        {shirtStyle === 'blazer' && (
          <g>
            <polygon
              points={`-12,${shoulderY} 12,${shoulderY} 0,${shoulderY + 42}`}
              fill="#FFFFFF"
              stroke="#111827"
              strokeWidth={2.3}
            />
            <path
              d={`M -14 ${shoulderY} L -3 ${shoulderY + 44} L -18 ${shoulderY + 32} Z`}
              fill={character.shirt_color}
              stroke="#111827"
              strokeWidth={2.1}
            />
            <path
              d={`M 14 ${shoulderY} L 3 ${shoulderY + 44} L 18 ${shoulderY + 32} Z`}
              fill={character.shirt_color}
              stroke="#111827"
              strokeWidth={2.1}
            />
            {character.accessory === 'name_badge' && (
              <g>
                <path
                  d={`M -10 ${shoulderY + 2} L 0 ${shoulderY + 54} L 10 ${shoulderY + 2}`}
                  fill="none"
                  stroke="#1E293B"
                  strokeWidth={2.2}
                />
                <rect
                  x={-7}
                  y={shoulderY + 54}
                  width={15}
                  height={21}
                  rx={2.5}
                  fill="#FFFFFF"
                  stroke="#111827"
                  strokeWidth={1.9}
                />
                <rect x={-3.5} y={shoulderY + 59} width={8} height={5} rx={1} fill={asset.lapelAccentColor} />
              </g>
            )}
          </g>
        )}

        {shirtStyle === 'suit_tie' && (
          <g>
            <polygon
              points={`-12,${shoulderY} 12,${shoulderY} 0,${shoulderY + 50}`}
              fill="#FFFFFF"
              stroke="#111827"
              strokeWidth={2.2}
            />
            <polygon
              points={`-3.5,${shoulderY + 4} 3.5,${shoulderY + 4} 5.5,${shoulderY + 62} 0,${shoulderY + 73} -5.5,${shoulderY + 62}`}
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
              strokeWidth={2.1}
            />
            <line
              x1={0}
              y1={shoulderY + 34}
              x2={0}
              y2={hipY + 10}
              stroke="#111827"
              strokeWidth={2.4}
            />
            <circle cx={-6} cy={shoulderY + 56} r={2.6} fill="#FFFFFF" stroke="#111827" strokeWidth={1.4} />
            <circle cx={-6} cy={shoulderY + 86} r={2.6} fill="#FFFFFF" stroke="#111827" strokeWidth={1.4} />
          </g>
        )}

        {shirtStyle === 'hoodie' && (
          <g>
            <path
              d={`M -16 ${shoulderY} Q 0 ${shoulderY + 20} 16 ${shoulderY}`}
              fill="none"
              stroke="#111827"
              strokeWidth={2.8}
            />
            <line
              x1={-7}
              y1={shoulderY + 14}
              x2={-7}
              y2={shoulderY + 46}
              stroke="#FFFFFF"
              strokeWidth={2.3}
              strokeLinecap="round"
            />
            <line
              x1={7}
              y1={shoulderY + 14}
              x2={7}
              y2={shoulderY + 46}
              stroke="#FFFFFF"
              strokeWidth={2.3}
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
      <defs>
        <radialGradient id={gradId} cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor={character.skin_tone} />
          <stop offset="76%" stopColor={character.skin_tone} />
          <stop offset="100%" stopColor="#E6DEC5" />
        </radialGradient>
      </defs>

      {!seated && <ellipse cx={0} cy={4} rx={48} ry={9} fill="rgba(15, 23, 42, 0.14)" />}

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
          <ellipse cx={handL.x} cy={handL.y} rx={8.5} ry={6.5} fill="#111827" />
        </g>

        {/* Clean Stick Legs + Cartoon L-Shoes */}
        <g>
          <polyline
            points={`${hipLX},${hipY + 8} ${kneeLX},${kneeLY} ${footLX},${footLY}`}
            fill="none"
            stroke="#111827"
            strokeWidth={6.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={`${hipRX},${hipY + 8} ${kneeRX},${kneeRY} ${footRX},${footRY}`}
            fill="none"
            stroke="#111827"
            strokeWidth={6.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={`M ${footLX - 6} ${footLY - 4} L ${footLX - 6} ${footLY + 7} L ${footLX + 23} ${footLY + 7} Q ${footLX + 23} ${footLY - 4} ${footLX + 6} ${footLY - 4} Z`}
            fill="#111827"
          />
          <path
            d={`M ${footRX - 6} ${footRY - 4} L ${footRX - 6} ${footRY + 7} L ${footRX + 23} ${footRY + 7} Q ${footRX + 23} ${footRY - 4} ${footRX + 6} ${footRY - 4} Z`}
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
          strokeWidth={6.5}
          strokeLinecap="round"
        />

        {/* Large Expressive Head Group with Soft 3D Shading */}
        <g transform={`translate(0, ${headY}) rotate(${pose.headTilt})`}>
          {renderHairBack()}
          <circle
            cx={0}
            cy={0}
            r={asset.headRadius}
            fill={`url(#${gradId})`}
            stroke="#111827"
            strokeWidth={3.9}
          />
          <FaceLayer
            frame={frame}
            characterKey={character.id}
            skinTone={character.skin_tone}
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
                d="M -78 -34 Q -68 -98 0 -100 Q 68 -98 78 -34 Z"
                fill={character.shirt_color}
                stroke="#111827"
                strokeWidth={3.8}
              />
              <path
                d="M 14 -36 L 98 -24 Q 100 -14 16 -20 Z"
                fill="#1E293B"
                stroke="#111827"
                strokeWidth={3.2}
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
            frame={frame}
            isRinging={action === 'phone_ring'}
          />
          <ellipse cx={handR.x} cy={handR.y} rx={8.5} ry={6.5} fill="#111827" />
        </g>
      </g>
    </g>
  );
};

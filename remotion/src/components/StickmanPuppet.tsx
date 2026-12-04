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
  behindDesk?: boolean;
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

function shadeHex(hex: string, percent: number): string {
  const clean = (hex || '').trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return hex;
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;

  const adjust = (channel: number) => {
    const target = percent >= 0 ? 255 : 0;
    const factor = Math.min(1, Math.abs(percent) / 100);
    return Math.round(channel + (target - channel) * factor);
  };

  const toHex = (v: number) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0');
  return `#${toHex(adjust(r))}${toHex(adjust(g))}${toHex(adjust(b))}`;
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

function lerpPoint(a: { x: number; y: number }, b: { x: number; y: number }, t: number) {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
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

  const breath = Math.sin(frame * 0.075) * 1.8 + Math.sin(frame * 0.033 + 0.9) * 0.6;
  const speakWave = isSpeaking
    ? (Math.sin(frame * 0.16) * 2.4 + Math.sin(frame * 0.085 + 0.7) * 1.0) * speechEnvelope
    : Math.sin(frame * 0.055) * 0.75;
  const emphasisGesture = isSpeaking
    ? Math.pow(0.5 - 0.5 * Math.cos(frame * 0.11), 1.7) * speechEnvelope
    : 0;
  const nodAccent = isSpeaking
    ? (Math.sin(frame * 0.14) * 2.4 + Math.sin(frame * 0.06) * 0.9) * speechEnvelope
    : Math.sin(frame * 0.05 + 0.5) * 1.2;

  // Keep both arms naturally framed in front/side of the torso so the back arm
  // never swings awkwardly behind the character's spine opposite the facing side.
  const base: JointAngles = {
    upperArmL: isSpeaking
      ? (seated ? 4 : 2) + emphasisGesture * 12
      : seated
        ? -4
        : -6,
    forearmL: isSpeaking
      ? (seated ? 32 : 24) + emphasisGesture * 32
      : seated
        ? 22
        : 10,
    upperArmR: seated ? 14 + speakWave * 0.9 : 11 + speakWave * 0.9,
    forearmR: seated ? 30 + speakWave * 1.5 : 20 + speakWave * 1.4,
    shoulderLift: breath * 0.35 - emphasisGesture * 1.8,
    headTilt: nodAccent + (preset?.headTiltBias ?? 0),
    bodyLean:
      (isSpeaking
        ? Math.sin(frame * 0.08) * 1.4 * speechEnvelope
        : Math.sin(frame * 0.04) * 0.7) + (preset?.bodyLeanBias ?? 0),
    stride: 0,
    kneeLiftL: 0,
    kneeLiftR: 0,
    bodyBob: breath - Math.abs(speakWave) * 0.2,
    walkOffsetX: 0,
  };

  if (action === 'typing') {
    return {
      ...base,
      headTilt: 3.8 + Math.sin(frame * 0.11) * 1.0,
      bodyLean: 3.4,
    };
  }

  if (action === 'phone_ring') {
    return {
      ...base,
      upperArmL: -6,
      forearmL: 14,
      upperArmR: 28,
      forearmR: 86 + Math.sin(frame * 1.4) * 2.2,
      headTilt: -2.0 + Math.sin(frame * 0.16) * 1.3,
    };
  }

  if (action === 'talk_on_phone') {
    return {
      ...base,
      upperArmL: 2 + emphasisGesture * 10,
      forearmL: 24 + emphasisGesture * 28,
      headTilt: interpolate(t, [0, 1], [0, -2.8]) + nodAccent * 0.65,
    };
  }

  if (action === 'hand_on_chin') {
    return {
      ...base,
      upperArmL: -6,
      forearmL: 16,
      headTilt: interpolate(t, [0, 1], [0, -3.2]) + Math.sin(frame * 0.06) * 0.7,
    };
  }

  if (action === 'arms_crossed') {
    return {
      ...base,
      upperArmL: -26,
      forearmL: 64,
      upperArmR: 30,
      forearmR: -68,
      shoulderLift: -2.5 + breath * 0.3,
      headTilt: -2.0 + Math.sin(frame * 0.05) * 1.0,
      bodyLean: -1.6,
    };
  }

  if (action === 'lean_in') {
    return {
      ...base,
      upperArmL: 4 + emphasisGesture * 10,
      forearmL: 28 + emphasisGesture * 24,
      upperArmR: 28 + speakWave * 1.2,
      forearmR: 72 + speakWave * 1.5,
      headTilt: interpolate(t, [0, 1], [0, 5.0]) + nodAccent * 0.6,
      bodyLean: interpolate(t, [0, 1], [0, 6.0]),
    };
  }

  if (action === 'facepalm') {
    return {
      ...base,
      upperArmL: -6,
      forearmL: 16,
      headTilt: interpolate(t, [0, 1], [0, 6.2]) + Math.sin(frame * 0.35) * 1.6,
      bodyLean: -1.4,
    };
  }

  if (action === 'check_phone') {
    return {
      ...base,
      upperArmL: -4,
      forearmL: 20,
      upperArmR: 28,
      forearmR: 102 + Math.sin(frame * 0.14) * 1.6,
      headTilt: interpolate(t, [0, 1], [0, 9.0]),
      bodyLean: 2.2,
    };
  }

  if (action === 'show_evidence') {
    return {
      ...base,
      upperArmR: interpolate(t, [0, 1], [16, 46]) + speakWave * 0.5,
      forearmR: interpolate(t, [0, 1], [22, 102]) + speakWave * 0.7,
      upperArmL: 2 + emphasisGesture * 8,
      forearmL: 22 + emphasisGesture * 22,
      headTilt: 2.2 + nodAccent * 0.5,
      bodyLean: 2.4,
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
      walkOffsetX: interpolate(recoil, [0, 1], [0, -26]),
      upperArmL: 16,
      forearmL: 106,
      upperArmR: 28,
      forearmR: 112,
      shoulderLift: -7,
      headTilt: -4.0,
      bodyLean: -5.0,
    };
  }

  if (action === 'hold_receipt') {
    const rustle = !isSpeaking ? Math.sin(frame * 0.45) * 2.5 : 0;
    return {
      ...base,
      upperArmR: interpolate(t, [0, 1], [12, 30]) + speakWave * 0.6 + rustle,
      forearmR: interpolate(t, [0, 1], [20, 92]) + speakWave * 0.85 + rustle * 1.3,
      upperArmL: -2 + emphasisGesture * 8,
      forearmL: 20 + emphasisGesture * 24,
      headTilt: 1.8 + nodAccent * 0.6,
    };
  }

  if (action === 'point') {
    const jab = Math.sin(frame * 0.22) * 3.6 * speechEnvelope;
    return {
      ...base,
      upperArmR: interpolate(t, [0, 1], [16, 74]) + jab,
      forearmR: interpolate(t, [0, 1], [22, 86]) + jab * 0.55,
      upperArmL: -2 + emphasisGesture * 8,
      forearmL: 18 + emphasisGesture * 24,
      headTilt: 2.4 + nodAccent * 0.5 + (preset?.headTiltBias ?? 0),
      bodyLean: 2.2 + Math.sin(frame * 0.11) * 1.0 * speechEnvelope + (preset?.bodyLeanBias ?? 0),
    };
  }

  if (action === 'shrug') {
    // Classic symmetric open shrug with both elbows out and palms raised cleanly at shoulder height
    const shrugPulse = Math.sin(frame * 0.14) * 2.2 * (fadeIn * fadeOutHold);
    return {
      ...base,
      upperArmL: interpolate(t, [0, 1], [-12, -40]) - shrugPulse * 0.6,
      forearmL: interpolate(t, [0, 1], [-22, -140]) - shrugPulse,
      upperArmR: interpolate(t, [0, 1], [12, 40]) + shrugPulse * 0.6,
      forearmR: interpolate(t, [0, 1], [22, 140]) + shrugPulse,
      shoulderLift: interpolate(t, [0, 1], [0, -8]) + breath * 0.35,
      headTilt: interpolate(t, [0, 1], [0, 3.6]) + nodAccent * 0.45 + (preset?.headTiltBias ?? 0),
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
    const step = Math.sin(cycle) * 18 * walkActive;
    const liftL = Math.max(0, -Math.sin(cycle)) * 15 * walkActive;
    const liftR = Math.max(0, Math.sin(cycle)) * 15 * walkActive;

    return {
      ...base,
      walkOffsetX: interpolate(walkT, [0, 1], [-210, 0]),
      stride: step,
      kneeLiftL: liftL,
      kneeLiftR: liftR,
      upperArmL: -step * 0.55 * walkActive + base.upperArmL * walkT,
      forearmL: (18 - step * 0.35) * walkActive + base.forearmL * walkT,
      upperArmR: 18 + step * 0.55,
      forearmR: 70 + step * 0.3,
      bodyBob: Math.abs(Math.sin(cycle)) * -7 * walkActive + breath,
      bodyLean: 3.0 * walkActive + base.bodyLean * walkT,
    };
  }

  if (action === 'nod') {
    const nodCycle = Math.sin(frame * 0.26) * 5.0 * (fadeIn * fadeOutHold);
    return {
      ...base,
      headTilt: nodCycle + (preset?.headTiltBias ?? 0),
      upperArmL: -4 + emphasisGesture * 8,
      forearmL: 18 + emphasisGesture * 20,
      upperArmR: 14 + speakWave * 0.6,
      forearmR: 22 + speakWave * 0.9,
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
  behindDesk = false,
}) => {
  const asset = getCharacterAssetConfig(character);
  const pose = computePose(action, frame, durationInFrames, isSpeaking, mouth, asset, seated);
  const shirtStyle = character.shirt_style ?? 'dress';
  const hasLashes = asset.hasLashes;
  const safeId = `${character.id.replace(/[^a-zA-Z0-9_-]/g, '_')}_${facing > 0 ? 'R' : 'L'}_${Math.round(x)}`;
  const gradId = `skinGrad_${safeId}`;
  const shadowGradId = `groundShadow_${safeId}`;
  const headClipId = `headClip_${safeId}`;

  const skinShadow = shadeHex(character.skin_tone, -15);
  const shirtShadow = shadeHex(character.shirt_color, -20);
  const shirtHighlight = shadeHex(character.shirt_color, 18);
  const hairShadow = shadeHex(character.hair_color, -24);
  const hairHighlight = shadeHex(character.hair_color, 26);
  const trouserFill =
    !character.pants_color || character.pants_color.toLowerCase() === '#111827'
      ? '#1E293B'
      : character.pants_color;
  const isDressOutfit = shirtStyle === 'dress';
  const hasSleeves = !isDressOutfit;
  const isFormalOutfit = shirtStyle === 'suit_tie' || shirtStyle === 'blazer';

  const speakerFocusScale = isSpeaking ? 1.018 : 1;
  const effectiveScale = scale * speakerFocusScale;

  const hipY = -205 + pose.bodyBob;
  const shoulderY = -345 + pose.bodyBob + pose.shoulderLift;
  const headY = -442 + pose.bodyBob + pose.shoulderLift * 0.5;

  const shoulderLX = -26;
  const shoulderRX = 26;

  // Standing / sofa typing gets a laptop automatically so hands never type in empty air
  const hasDeskSurface = seated || behindDesk;
  const effectiveProp: PropId =
    action === 'facepalm' || action === 'hand_on_chin' || action === 'arms_crossed'
      ? 'none'
      : action === 'typing'
        ? hasDeskSurface
          ? prop === 'laptop'
            ? 'laptop'
            : 'none'
          : prop !== 'none'
            ? prop
            : 'laptop'
        : prop !== 'none'
          ? prop
          : action === 'talk_on_phone' || action === 'phone_ring' || action === 'check_phone'
            ? 'phone'
            : action === 'hold_receipt'
              ? 'check_receipt'
              : action === 'show_evidence'
                ? 'camera_tablet'
                : 'none';

  let elbowL: { x: number; y: number };
  let handL: { x: number; y: number };
  let elbowR: { x: number; y: number };
  let handR: { x: number; y: number };

  if (action === 'typing') {
    // Synchronized gentle vertical typing taps with both hands clearly on top of desk/counter keyboard
    const tapL = Math.sin(frame * 0.58) * 2.4;
    const tapR = Math.sin(frame * 0.58 + Math.PI) * 2.4;
    const keyTargetY = hasDeskSurface ? shoulderY + 78 : shoulderY + 80;
    const solvedL = solveArmIK(shoulderLX, shoulderY + 13, 114, keyTargetY + tapL, 76, 72, 1);
    const solvedR = solveArmIK(shoulderRX, shoulderY + 13, 138, keyTargetY + tapR, 76, 72, 1);
    elbowL = solvedL.elbow;
    handL = solvedL.hand;
    elbowR = solvedR.elbow;
    handR = solvedR.hand;
  } else {
    elbowL = limbEnd(shoulderLX, shoulderY + 13, pose.upperArmL, 72);
    handL = limbEnd(elbowL.x, elbowL.y, pose.forearmL, 66);

    if (action === 'talk_on_phone') {
      const phoneEase = interpolate(frame, [0, 10], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
        easing: Easing.inOut(Easing.cubic),
      });
      const restElbow = limbEnd(shoulderRX, shoulderY + 13, 16, 72);
      const restHand = limbEnd(restElbow.x, restElbow.y, 24, 66);
      const earHandTargetX = 80;
      const earHandTargetY = headY + 24 + (isSpeaking ? Math.sin(frame * 0.16) * 1.5 : 0);
      const tx = interpolate(phoneEase, [0, 1], [restHand.x, earHandTargetX]);
      const ty = interpolate(phoneEase, [0, 1], [restHand.y, earHandTargetY]);
      const solved = solveArmIK(shoulderRX, shoulderY + 13, tx, ty, 76, 72, 1);
      elbowR = solved.elbow;
      handR = solved.hand;
    } else if (action === 'hand_on_chin') {
      const chinEase = interpolate(frame, [0, 10], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
        easing: Easing.inOut(Easing.cubic),
      });
      const restElbow = limbEnd(shoulderRX, shoulderY + 13, 14, 72);
      const restHand = limbEnd(restElbow.x, restElbow.y, 20, 66);
      const tx = interpolate(chinEase, [0, 1], [restHand.x, 14]);
      const ty = interpolate(chinEase, [0, 1], [restHand.y, headY + 75]);
      const solved = solveArmIK(shoulderRX, shoulderY + 13, tx, ty, 76, 72, 1);
      elbowR = solved.elbow;
      handR = solved.hand;
    } else if (action === 'facepalm') {
      const palmEase = interpolate(frame, [0, 10], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
        easing: Easing.inOut(Easing.cubic),
      });
      const restElbow = limbEnd(shoulderRX, shoulderY + 13, 14, 72);
      const restHand = limbEnd(restElbow.x, restElbow.y, 20, 66);
      const tx = interpolate(palmEase, [0, 1], [restHand.x, 28]);
      const ty = interpolate(palmEase, [0, 1], [restHand.y, headY - 28]);
      const solved = solveArmIK(shoulderRX, shoulderY + 13, tx, ty, 76, 72, 1);
      elbowR = solved.elbow;
      handR = solved.hand;
    } else {
      elbowR = limbEnd(shoulderRX, shoulderY + 13, pose.upperArmR, 72);
      handR = limbEnd(elbowR.x, elbowR.y, pose.forearmR, 66);
    }
  }

  // Natural leg geometry for standing vs chair-seated vs sofa-seated
  const hipLX = -17;
  const hipRX = 17;
  const isSofaSeated = seated && seatMode === 'sofa';
  const isChairSeated = seated && seatMode !== 'sofa';

  const kneeLX = isSofaSeated
    ? hipLX + 42
    : isChairSeated
      ? hipLX + 24
      : (hipLX + (-21 - pose.stride * 1.2)) / 2 - pose.stride * 0.2;
  const kneeRX = isSofaSeated
    ? hipRX + 46
    : isChairSeated
      ? hipRX + 28
      : (hipRX + (21 + pose.stride * 1.2)) / 2 + pose.stride * 0.2;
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

  const footLX = isSofaSeated ? kneeLX + 8 : isChairSeated ? kneeLX + 4 : -21 - pose.stride * 1.2;
  const footRX = isSofaSeated ? kneeRX + 10 : isChairSeated ? kneeRX + 4 : 21 + pose.stride * 1.2;
  const footLY = isSofaSeated ? -6 : isChairSeated ? hipY + 115 : -6 - pose.kneeLiftL;
  const footRY = isSofaSeated ? -6 : isChairSeated ? hipY + 115 : -6 - pose.kneeLiftR;

  const propOffset =
    effectiveProp !== 'none'
      ? asset.propAnchors[effectiveProp] ?? PROP_ASSET_REGISTRY[effectiveProp].defaultAnchor
      : { dx: 0, dy: 0, rot: 0 };
  const propAnchor =
    action === 'typing' && effectiveProp === 'laptop'
      ? { x: handL.x + 10, y: handL.y + 8, rot: -2 }
      : {
          x: handR.x + propOffset.dx,
          y: handR.y + propOffset.dy,
          rot:
            action === 'phone_ring'
              ? -4
              : action === 'hold_receipt' && isReactionBeat
                ? propOffset.rot + Math.sin(frame * 0.45) * 4
                : propOffset.rot,
        };

  const hairSway = Math.sin(frame * 0.12) * 2.0 + pose.walkOffsetX * 0.04;

  const renderCartoonHand = (
    hx: number,
    hy: number,
    ex: number,
    ey: number,
    isPointing = false,
    isGrippingProp = false,
    isTypingHand = false
  ) => {
    const angleDeg = isTypingHand
      ? 4
      : (Math.atan2(hy - ey, hx - ex) * 180) / Math.PI;
    // Ensure thumb stays on top when arm reaches backward across the chest
    const flipThumb = Math.cos(degToRad(angleDeg)) < 0 ? -1 : 1;

    return (
      <g transform={`translate(${hx}, ${hy}) rotate(${angleDeg}) scale(1, ${flipThumb})`}>
        {isPointing ? (
          <g>
            <path
              d="M -2 -6.5 L 18.5 -5.5 Q 21 -3 18.5 -0.5 L 8 0.5 Q 11 4.5 7 6.8 L -2 6.5 Z"
              fill={character.skin_tone}
              stroke="#111827"
              strokeWidth={2.8}
              strokeLinejoin="round"
            />
            <path
              d="M 1 -5.5 Q 5 -11 8.5 -7.5"
              fill={character.skin_tone}
              stroke="#111827"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
          </g>
        ) : (
          <g>
            <ellipse
              cx={4.8}
              cy={0}
              rx={8.4}
              ry={6.8}
              fill={character.skin_tone}
              stroke="#111827"
              strokeWidth={2.8}
            />
            <path
              d={
                isGrippingProp
                  ? 'M 1 -5 Q 5 -10.5 9.2 -7 Q 8.8 -3.2 4 -2.8'
                  : 'M 1 -5 Q 4.5 -12.5 9 -9 Q 10.5 -5.5 5.5 -2.8'
              }
              fill={character.skin_tone}
              stroke="#111827"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <line
              x1={6.2}
              y1={-1.2}
              x2={10.5}
              y2={-1.2}
              stroke="#111827"
              strokeWidth={1.5}
              strokeLinecap="round"
              opacity={0.42}
            />
            <line
              x1={5.8}
              y1={2.6}
              x2={9.8}
              y2={2.6}
              stroke="#111827"
              strokeWidth={1.5}
              strokeLinecap="round"
              opacity={0.42}
            />
          </g>
        )}
      </g>
    );
  };

  const renderArm = (
    sx: number,
    sy: number,
    ex: number,
    ey: number,
    hx: number,
    hy: number,
    side: 'L' | 'R'
  ) => {
    const p0 = { x: sx, y: sy };
    const p1 = { x: ex, y: ey };
    const p2 = { x: hx, y: hy };
    const sleeveEnd = lerpPoint(p1, p2, 0.78);
    const wristPt = lerpPoint(p1, p2, 0.89);
    const cuffAngleDeg = (Math.atan2(hy - ey, hx - ex) * 180) / Math.PI;

    const fullPath = `M ${sx} ${sy} L ${ex} ${ey} L ${hx} ${hy}`;
    const sleevePath = `M ${sx} ${sy} L ${ex} ${ey} L ${sleeveEnd.x} ${sleeveEnd.y}`;

    return (
      <g>
        <path
          d={fullPath}
          stroke="#111827"
          strokeWidth={17}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d={fullPath}
          stroke={character.skin_tone}
          strokeWidth={10.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {hasSleeves && (
          <g>
            <path
              d={sleevePath}
              stroke="#111827"
              strokeWidth={22.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d={sleevePath}
              stroke={character.shirt_color}
              strokeWidth={16}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <g transform={`translate(${sleeveEnd.x}, ${sleeveEnd.y}) rotate(${cuffAngleDeg})`}>
              <rect
                x={-3.5}
                y={-9}
                width={7}
                height={18}
                rx={2.5}
                fill={isFormalOutfit ? '#FFFFFF' : shirtShadow}
                stroke="#111827"
                strokeWidth={2.4}
              />
            </g>
          </g>
        )}

        {side === 'R' && isFormalOutfit && (
          <g transform={`translate(${wristPt.x}, ${wristPt.y}) rotate(${cuffAngleDeg})`}>
            <rect
              x={-3}
              y={-6.5}
              width={6}
              height={13}
              rx={2}
              fill="#334155"
              stroke="#111827"
              strokeWidth={1.7}
            />
            <circle cx={0} cy={0} r={3.6} fill="#F8FAFC" stroke="#111827" strokeWidth={1.4} />
          </g>
        )}
        {side === 'R' && isDressOutfit && (
          <g transform={`translate(${wristPt.x}, ${wristPt.y}) rotate(${cuffAngleDeg})`}>
            <rect
              x={-2.2}
              y={-6}
              width={4.4}
              height={12}
              rx={2}
              fill="#FDE68A"
              stroke="#92400E"
              strokeWidth={1.4}
            />
          </g>
        )}
      </g>
    );
  };

  const renderShoe = (fx: number, fy: number) => {
    if (isDressOutfit) {
      return (
        <g>
          <path
            d={`M ${fx - 7} ${fy - 5} L ${fx - 7} ${fy + 8} L ${fx - 1} ${fy + 8} L ${fx + 1} ${fy + 5} L ${fx + 12} ${fy + 5} L ${fx + 14} ${fy + 8} L ${fx + 25} ${fy + 8} Q ${fx + 26} ${fy - 4} ${fx + 6} ${fy - 5} Z`}
            fill="#1E293B"
            stroke="#111827"
            strokeWidth={2.6}
            strokeLinejoin="round"
          />
          <path
            d={`M ${fx + 11} ${fy - 2} Q ${fx + 18} ${fy - 2} ${fx + 21} ${fy + 2}`}
            stroke="#94A3B8"
            strokeWidth={1.8}
            strokeLinecap="round"
            fill="none"
            opacity={0.75}
          />
        </g>
      );
    }

    if (shirtStyle === 'hoodie' || shirtStyle === 'casual') {
      return (
        <g>
          <path
            d={`M ${fx - 9} ${fy - 5} L ${fx - 9} ${fy + 7.5} L ${fx + 26} ${fy + 7.5} Q ${fx + 28} ${fy - 5} ${fx + 8} ${fy - 5} Z`}
            fill="#334155"
            stroke="#111827"
            strokeWidth={2.7}
            strokeLinejoin="round"
          />
          <rect
            x={fx - 9}
            y={fy + 3.2}
            width={35}
            height={4.6}
            rx={2}
            fill="#F8FAFC"
            stroke="#111827"
            strokeWidth={1.8}
          />
          <line
            x1={fx + 5}
            y1={fy - 4}
            x2={fx + 9}
            y2={fy - 1}
            stroke="#E2E8F0"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <line
            x1={fx + 10}
            y1={fy - 3.5}
            x2={fx + 14}
            y2={fy - 0.5}
            stroke="#E2E8F0"
            strokeWidth={2}
            strokeLinecap="round"
          />
        </g>
      );
    }

    return (
      <g>
        <path
          d={`M ${fx - 9} ${fy - 5} L ${fx - 9} ${fy + 8} L ${fx + 26} ${fy + 8} Q ${fx + 27} ${fy - 4} ${fx + 8} ${fy - 5} Z`}
          fill="#1E293B"
          stroke="#111827"
          strokeWidth={2.7}
          strokeLinejoin="round"
        />
        <line x1={fx - 8} y1={fy + 4.5} x2={fx + 24} y2={fy + 4.5} stroke="#0F172A" strokeWidth={2} />
        <path
          d={`M ${fx + 9} ${fy - 2.5} Q ${fx + 17} ${fy - 2.5} ${fx + 21} ${fy + 2}`}
          stroke="#94A3B8"
          strokeWidth={1.8}
          strokeLinecap="round"
          fill="none"
          opacity={0.7}
        />
      </g>
    );
  };

  const renderLegs = () => {
    const legStrokeOuter = isDressOutfit ? 16 : 24;
    const legStrokeInner = isDressOutfit ? 10 : 17;
    const legFill = isDressOutfit ? character.skin_tone : trouserFill;

    const leftPath = `M ${hipLX} ${hipY + 8} L ${kneeLX} ${kneeLY} L ${footLX} ${footLY}`;
    const rightPath = `M ${hipRX} ${hipY + 8} L ${kneeRX} ${kneeRY} L ${footRX} ${footRY}`;

    return (
      <g>
        <path
          d={leftPath}
          stroke="#111827"
          strokeWidth={legStrokeOuter}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d={leftPath}
          stroke={legFill}
          strokeWidth={legStrokeInner}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {!isDressOutfit && (
          <line
            x1={footLX - 7.5}
            y1={footLY - 8}
            x2={footLX + 7.5}
            y2={footLY - 8}
            stroke="#111827"
            strokeWidth={2.2}
            opacity={0.65}
          />
        )}

        <path
          d={rightPath}
          stroke="#111827"
          strokeWidth={legStrokeOuter}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d={rightPath}
          stroke={legFill}
          strokeWidth={legStrokeInner}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {!isDressOutfit && (
          <line
            x1={footRX - 7.5}
            y1={footRY - 8}
            x2={footRX + 7.5}
            y2={footRY - 8}
            stroke="#111827"
            strokeWidth={2.2}
            opacity={0.65}
          />
        )}

        {renderShoe(footLX, footLY)}
        {renderShoe(footRX, footRY)}
      </g>
    );
  };

  const renderEars = () => (
    <g>
      <ellipse
        cx={-81}
        cy={6}
        rx={11}
        ry={14.5}
        fill={character.skin_tone}
        stroke="#111827"
        strokeWidth={3.4}
      />
      <path
        d="M -84 0 Q -78 6 -83 12"
        stroke="#111827"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
        opacity={0.45}
      />
      <ellipse
        cx={81}
        cy={6}
        rx={11}
        ry={14.5}
        fill={character.skin_tone}
        stroke="#111827"
        strokeWidth={3.4}
      />
      <path
        d="M 84 0 Q 78 6 83 12"
        stroke="#111827"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
        opacity={0.45}
      />
      {hasLashes && (
        <>
          <circle cx={-82} cy={18} r={3.8} fill="#FDE68A" stroke="#92400E" strokeWidth={1.4} />
          <circle cx={82} cy={18} r={3.8} fill="#FDE68A" stroke="#92400E" strokeWidth={1.4} />
        </>
      )}
    </g>
  );

  const renderHairBack = () => {
    if (character.hair_style === 'ponytail') {
      return (
        <g transform={`rotate(${hairSway * 0.9}, -60, -20)`}>
          <path
            d="M -56 -24 Q -116 -14 -106 42 Q -100 68 -84 72 Q -68 58 -54 10 Z"
            fill={hairShadow}
            stroke="#111827"
            strokeWidth={3.8}
            strokeLinejoin="round"
          />
          <path
            d="M -86 12 Q -96 34 -88 52"
            stroke={hairHighlight}
            strokeWidth={2.5}
            strokeLinecap="round"
            fill="none"
            opacity={0.45}
          />
          <circle cx={-66} cy={-22} r={9.5} fill="#F43F5E" stroke="#111827" strokeWidth={2.5} />
        </g>
      );
    }
    if (character.hair_style === 'bun') {
      return (
        <g>
          <circle cx={-52} cy={-56} r={30} fill={hairShadow} stroke="#111827" strokeWidth={3.8} />
          <path
            d="M -68 -66 Q -52 -76 -36 -62"
            stroke={hairHighlight}
            strokeWidth={2.4}
            strokeLinecap="round"
            fill="none"
            opacity={0.4}
          />
          <path
            d="M -76 -38 Q -56 -28 -36 -48"
            stroke="#F43F5E"
            strokeWidth={5.5}
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );
    }
    if (character.hair_style === 'wavy_long') {
      return (
        <g>
          <path
            d={`M -85 6 Q -110 48 -98 90 Q -106 124 -74 136 Q -42 132 -28 138 Q -8 130 12 138 Q 42 130 74 134 Q 108 122 96 88 Q 108 48 85 6 Q 85 -88 0 -88 Q -85 -88 -85 6 Z`}
            fill={hairShadow}
            stroke="#111827"
            strokeWidth={3.9}
            strokeLinejoin="round"
          />
          <path
            d="M -90 66 Q -96 90 -84 114"
            stroke={hairHighlight}
            strokeWidth={2.5}
            strokeLinecap="round"
            fill="none"
            opacity={0.38}
          />
          <path
            d="M 90 66 Q 96 90 84 114"
            stroke={hairHighlight}
            strokeWidth={2.5}
            strokeLinecap="round"
            fill="none"
            opacity={0.38}
          />
        </g>
      );
    }
    if (character.hair_style === 'bob_cut') {
      return (
        <g>
          <path
            d={`M -85 8 Q -${97 + hairSway * 0.4} 62 -68 82 Q -46 77 -32 85 Q -10 80 12 85 Q 42 78 68 80 Q ${95 - hairSway * 0.4} 60 85 8 Q 85 -88 0 -88 Q -85 -88 -85 8 Z`}
            fill={hairShadow}
            stroke="#111827"
            strokeWidth={3.9}
            strokeLinejoin="round"
          />
        </g>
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
            d="M -78 -12 C -86 -46 -72 -78 -50 -86 C -32 -100 -10 -102 6 -98 C 30 -102 56 -90 68 -74 C 84 -62 84 -32 76 -14 Q 60 -42 34 -46 Q 10 -34 -18 -46 Q -52 -42 -78 -12 Z"
            fill={hc}
            stroke="#111827"
            strokeWidth={3.8}
            strokeLinejoin="round"
          />
          <path
            d="M -42 -72 Q -18 -84 8 -74 Q 32 -84 52 -66"
            stroke={hairHighlight}
            strokeWidth={2.8}
            strokeLinecap="round"
            fill="none"
            opacity={0.46}
          />
        </g>
      );
    }
    if (character.hair_style === 'slick_part') {
      return (
        <g>
          <path
            d="M -82 -6 Q -84 -62 -45 -86 Q 0 -100 45 -88 Q 84 -68 81 -8 Q 66 -40 42 -48 Q 14 -55 -20 -42 Q -56 -36 -82 -6 Z"
            fill={hc}
            stroke="#111827"
            strokeWidth={3.8}
            strokeLinejoin="round"
          />
          <path
            d="M -28 -68 Q 8 -54 40 -56"
            stroke="#111827"
            strokeWidth={2.4}
            strokeLinecap="round"
            fill="none"
            opacity={0.48}
          />
          <path
            d="M -18 -79 Q 18 -84 48 -67"
            stroke={hairHighlight}
            strokeWidth={2.6}
            strokeLinecap="round"
            fill="none"
            opacity={0.48}
          />
        </g>
      );
    }
    if (character.hair_style === 'ponytail' || character.hair_style === 'bun') {
      return (
        <g>
          <path
            d="M -82 -4 Q -84 -88 0 -88 Q 84 -88 82 -4 Q 68 -42 36 -56 Q 2 -46 -32 -44 Q -62 -40 -76 -4 Z"
            fill={hc}
            stroke="#111827"
            strokeWidth={3.8}
            strokeLinejoin="round"
          />
          <path
            d="M -42 -68 Q 0 -82 36 -66"
            stroke={hairHighlight}
            strokeWidth={2.6}
            strokeLinecap="round"
            fill="none"
            opacity={0.45}
          />
        </g>
      );
    }
    return (
      <g>
        <path
          d="M -85 -6 Q -85 -88 0 -88 Q 85 -88 85 -6 Q 76 -42 46 -62 Q 16 -42 -18 -44 Q -54 -40 -68 20 Q -80 6 -85 -6 Z"
          fill={hc}
          stroke="#111827"
          strokeWidth={3.9}
          strokeLinejoin="round"
        />
        <path
          d="M -16 -72 Q 16 -56 46 -62"
          stroke="#111827"
          strokeWidth={2.4}
          strokeLinecap="round"
          fill="none"
          opacity={0.48}
        />
        <path
          d="M -44 -68 Q -4 -82 34 -70"
          stroke={hairHighlight}
          strokeWidth={2.8}
          strokeLinecap="round"
          fill="none"
          opacity={0.45}
        />
      </g>
    );
  };

  const renderClothing = () => {
    if (shirtStyle === 'dress') {
      return (
        <g>
          <path
            d={`M -28 ${shoulderY + 2} Q 0 ${shoulderY - 5} 28 ${shoulderY + 2} L 47 ${hipY + 22} Q 0 ${hipY + 28} -47 ${hipY + 22} Z`}
            fill={character.shirt_color}
            stroke="#111827"
            strokeWidth={3.8}
            strokeLinejoin="round"
          />
          <path
            d={`M -28 ${shoulderY + 2} L -47 ${hipY + 22} Q -25 ${hipY + 24} -14 ${hipY + 22} L -10 ${shoulderY + 4} Z`}
            fill={shirtShadow}
            opacity={0.42}
          />
          <path
            d={`M -34 ${hipY - 22} Q 0 ${hipY - 17} 34 ${hipY - 22}`}
            fill="none"
            stroke={shirtShadow}
            strokeWidth={2.4}
          />
          <path
            d={`M -13 ${shoulderY + 1} Q 0 ${shoulderY + 14} 13 ${shoulderY + 1}`}
            fill={character.skin_tone}
            stroke="#111827"
            strokeWidth={2.4}
          />
          {character.accessory !== 'name_badge' && (
            <g>
              <path
                d={`M -10 ${shoulderY + 2} Q 0 ${shoulderY + 19} 10 ${shoulderY + 2}`}
                fill="none"
                stroke="#D97706"
                strokeWidth={1.6}
              />
              <circle cx={0} cy={shoulderY + 14} r={3.2} fill="#FDE68A" stroke="#92400E" strokeWidth={1.2} />
            </g>
          )}
          {character.accessory === 'name_badge' && (
            <g>
              <path
                d={`M -12 ${shoulderY + 1} L 0 ${shoulderY + 48} L 12 ${shoulderY + 1}`}
                fill="none"
                stroke="#1E293B"
                strokeWidth={2.4}
              />
              <rect
                x={-8.5}
                y={shoulderY + 48}
                width={17}
                height={23}
                rx={2.8}
                fill="#FFFFFF"
                stroke="#111827"
                strokeWidth={2}
              />
              <rect x={-4} y={shoulderY + 53} width={8} height={5} rx={1} fill={asset.lapelAccentColor} />
            </g>
          )}
        </g>
      );
    }

    return (
      <g>
        <path
          d={`M -29 ${shoulderY + 2} Q 0 ${shoulderY - 6} 29 ${shoulderY + 2} L 42 ${hipY + 14} Q 0 ${hipY + 18} -42 ${hipY + 14} Z`}
          fill={character.shirt_color}
          stroke="#111827"
          strokeWidth={3.8}
          strokeLinejoin="round"
        />
        <path
          d={`M -29 ${shoulderY + 2} L -42 ${hipY + 14} L -18 ${hipY + 15} L -14 ${shoulderY + 4} Z`}
          fill={shirtShadow}
          opacity={0.35}
        />

        {shirtStyle === 'blazer' && (
          <g>
            <polygon
              points={`-12,${shoulderY} 12,${shoulderY} 0,${shoulderY + 46}`}
              fill="#FFFFFF"
              stroke="#111827"
              strokeWidth={2.3}
            />
            <path
              d={`M -14 ${shoulderY} L -3 ${shoulderY + 46} L -20 ${shoulderY + 33} Z`}
              fill={shirtHighlight}
              stroke="#111827"
              strokeWidth={2.1}
            />
            <path
              d={`M 14 ${shoulderY} L 3 ${shoulderY + 46} L 20 ${shoulderY + 33} Z`}
              fill={shirtHighlight}
              stroke="#111827"
              strokeWidth={2.1}
            />
            <circle cx={0} cy={shoulderY + 72} r={2.8} fill="#1E293B" />
            <circle cx={0} cy={shoulderY + 98} r={2.8} fill="#1E293B" />
            {character.accessory === 'name_badge' && (
              <g>
                <path
                  d={`M -10 ${shoulderY + 2} L 0 ${shoulderY + 54} L 10 ${shoulderY + 2}`}
                  fill="none"
                  stroke="#1E293B"
                  strokeWidth={2.2}
                />
                <rect
                  x={-7.5}
                  y={shoulderY + 54}
                  width={16}
                  height={22}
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
              points={`-13,${shoulderY} 13,${shoulderY} 0,${shoulderY + 54}`}
              fill="#FFFFFF"
              stroke="#111827"
              strokeWidth={2.2}
            />
            <polygon
              points={`-4,${shoulderY + 1} 4,${shoulderY + 1} 3,${shoulderY + 9} -3,${shoulderY + 9}`}
              fill={asset.tieColor}
              stroke="#111827"
              strokeWidth={1.7}
            />
            <polygon
              points={`-3.2,${shoulderY + 9} 3.2,${shoulderY + 9} 6,${shoulderY + 64} 0,${shoulderY + 75} -6,${shoulderY + 64}`}
              fill={asset.tieColor}
              stroke="#111827"
              strokeWidth={2.0}
            />
            <path
              d={`M -14 ${shoulderY} L -3 ${shoulderY + 52} L -20 ${shoulderY + 34} Z`}
              fill={shirtShadow}
              stroke="#111827"
              strokeWidth={2.0}
            />
            <path
              d={`M 14 ${shoulderY} L 3 ${shoulderY + 52} L 20 ${shoulderY + 34} Z`}
              fill={shirtShadow}
              stroke="#111827"
              strokeWidth={2.0}
            />
            <polygon
              points={`15,${shoulderY + 40} 26,${shoulderY + 36} 27,${shoulderY + 44} 15,${shoulderY + 44}`}
              fill="#FFFFFF"
              stroke="#111827"
              strokeWidth={1.5}
            />
            <circle cx={0} cy={shoulderY + 88} r={2.8} fill="#1E293B" />
          </g>
        )}

        {shirtStyle === 'cardigan' && (
          <g>
            <polygon
              points={`-11,${shoulderY} 11,${shoulderY} 0,${shoulderY + 36}`}
              fill="#FFFFFF"
              stroke="#111827"
              strokeWidth={2.1}
            />
            <line
              x1={0}
              y1={shoulderY + 36}
              x2={0}
              y2={hipY + 12}
              stroke="#111827"
              strokeWidth={2.4}
            />
            <circle cx={-6} cy={shoulderY + 56} r={2.8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.5} />
            <circle cx={-6} cy={shoulderY + 84} r={2.8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.5} />
            <circle cx={-6} cy={shoulderY + 112} r={2.8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.5} />
          </g>
        )}

        {shirtStyle === 'hoodie' && (
          <g>
            <path
              d={`M -21 ${shoulderY + 1} Q 0 ${shoulderY + 25} 21 ${shoulderY + 1}`}
              fill={shirtShadow}
              stroke="#111827"
              strokeWidth={2.5}
            />
            <line
              x1={-7}
              y1={shoulderY + 14}
              x2={-7}
              y2={shoulderY + 48}
              stroke="#FFFFFF"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            <line
              x1={7}
              y1={shoulderY + 14}
              x2={7}
              y2={shoulderY + 48}
              stroke="#FFFFFF"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            <path
              d={`M -25 ${hipY - 34} L 25 ${hipY - 34} L 31 ${hipY + 5} L -31 ${hipY + 5} Z`}
              fill={shirtShadow}
              stroke="#111827"
              strokeWidth={2.2}
              opacity={0.72}
            />
          </g>
        )}

        {shirtStyle === 'casual' && (
          <g>
            <path
              d={`M -12 ${shoulderY + 1} Q 0 ${shoulderY + 14} 12 ${shoulderY + 1}`}
              fill={character.skin_tone}
              stroke="#111827"
              strokeWidth={2.4}
            />
            <rect
              x={11}
              y={shoulderY + 34}
              width={14}
              height={16}
              rx={2}
              fill={shirtShadow}
              stroke="#111827"
              strokeWidth={1.8}
              opacity={0.75}
            />
          </g>
        )}
      </g>
    );
  };

  const isCrossedArms = action === 'arms_crossed';

  return (
    <g
      transform={`translate(${x + pose.walkOffsetX * facing}, ${y}) scale(${effectiveScale * facing}, ${effectiveScale})`}
    >
      <defs>
        <radialGradient id={gradId} cx="42%" cy="34%" r="68%">
          <stop offset="0%" stopColor={character.skin_tone} />
          <stop offset="78%" stopColor={character.skin_tone} />
          <stop offset="100%" stopColor={skinShadow} />
        </radialGradient>
        <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(15, 23, 42, 0.24)" />
          <stop offset="70%" stopColor="rgba(15, 23, 42, 0.09)" />
          <stop offset="100%" stopColor="rgba(15, 23, 42, 0)" />
        </radialGradient>
        <clipPath id={headClipId}>
          <circle cx={0} cy={0} r={asset.headRadius} />
        </clipPath>
      </defs>

      {!seated && <ellipse cx={0} cy={6} rx={62} ry={13} fill={`url(#${shadowGradId})`} />}

      <g transform={`rotate(${pose.bodyLean}, 0, ${hipY})`}>
        {!isCrossedArms && (
          <g>
            {renderArm(shoulderLX, shoulderY + 13, elbowL.x, elbowL.y, handL.x, handL.y, 'L')}
            {renderCartoonHand(
              handL.x,
              handL.y,
              elbowL.x,
              elbowL.y,
              false,
              action === 'typing' && effectiveProp === 'laptop',
              action === 'typing'
            )}
          </g>
        )}

        {renderLegs()}
        {renderClothing()}

        {/* Clean Skin-Toned Neck + Chin Cast Shadow */}
        <g>
          <rect
            x={-11}
            y={headY + 60}
            width={22}
            height={Math.max(26, shoulderY + 12 - (headY + 60))}
            rx={8}
            fill={character.skin_tone}
            stroke="#111827"
            strokeWidth={3.2}
          />
          <ellipse cx={0} cy={headY + 77} rx={9.5} ry={5.5} fill={skinShadow} opacity={0.78} />
        </g>

        {/* Clean Crisp Round Cartoon Head */}
        <g transform={`translate(0, ${headY}) rotate(${pose.headTilt})`}>
          {renderHairBack()}
          {renderEars()}
          <circle cx={0} cy={0} r={asset.headRadius} fill={`url(#${gradId})`} />
          <g clipPath={`url(#${headClipId})`}>
            <path
              d="M -82 0 A 82 82 0 0 0 0 82 C -32 72 -62 42 -64 0 C -64 -42 -32 -72 0 -82 A 82 82 0 0 0 -82 0 Z"
              fill={skinShadow}
              opacity={0.44}
            />
            <ellipse cx={24} cy={-48} rx={22} ry={11} fill="#FFFFFF" opacity={0.2} />
          </g>
          <circle cx={0} cy={0} r={asset.headRadius} fill="none" stroke="#111827" strokeWidth={4.0} />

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
                d="M -78 -34 Q -68 -98 0 -98 Q 68 -98 78 -34 Z"
                fill={character.shirt_color}
                stroke="#111827"
                strokeWidth={3.8}
              />
              <path
                d="M 14 -35 L 98 -24 Q 100 -13 16 -20 Z"
                fill="#1E293B"
                stroke="#111827"
                strokeWidth={3.2}
              />
            </g>
          )}
        </g>

        {isCrossedArms && (
          <g>
            {renderArm(shoulderLX, shoulderY + 13, elbowL.x, elbowL.y, handL.x, handL.y, 'L')}
            {renderCartoonHand(handL.x, handL.y, elbowL.x, elbowL.y)}
          </g>
        )}

        {/* Front Arm (Right) + Prop */}
        <g>
          {renderArm(shoulderRX, shoulderY + 13, elbowR.x, elbowR.y, handR.x, handR.y, 'R')}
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
          {renderCartoonHand(
            handR.x,
            handR.y,
            elbowR.x,
            elbowR.y,
            action === 'point',
            effectiveProp !== 'none',
            action === 'typing'
          )}
        </g>
      </g>
    </g>
  );
};

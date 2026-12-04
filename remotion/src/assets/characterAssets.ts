import type { CharacterAction, CharacterAppearance, CharacterEmotion, PropId } from '@stickman/shared';

export interface CharacterPosePreset {
  headTiltBias?: number;
  bodyLeanBias?: number;
  gestureScale?: number;
}

export interface CharacterAssetConfig {
  id: string;
  headRadius: number;
  limbStrokeWidth: number;
  hasLashes: boolean;
  tieColor: string;
  lapelAccentColor: string;
  posePresets: Partial<Record<CharacterAction, CharacterPosePreset>>;
  propAnchors: Partial<Record<Exclude<PropId, 'none'>, { dx: number; dy: number; rot: number }>>;
}

const DEFAULT_PROP_ANCHORS: CharacterAssetConfig['propAnchors'] = {
  phone: { dx: 2, dy: -2, rot: -12 },
  coffee: { dx: 2, dy: -4, rot: 0 },
  check_receipt: { dx: -2, dy: -2, rot: -8 },
  folder: { dx: -1, dy: -1, rot: 0 },
};

export const CHARACTER_ASSET_REGISTRY: Record<string, Partial<CharacterAssetConfig>> = {
  char_maya: {
    id: 'char_maya',
    headRadius: 80,
    limbStrokeWidth: 6.0,
    hasLashes: true,
    lapelAccentColor: '#3B82F6',
    posePresets: {
      hold_receipt: { headTiltBias: 1.8, gestureScale: 1.04 },
      point: { headTiltBias: 2.5, bodyLeanBias: 1.8, gestureScale: 1.08 },
      typing: { headTiltBias: 2.0, bodyLeanBias: 2.5, gestureScale: 0.85 },
    },
  },
  char_greg: {
    id: 'char_greg',
    headRadius: 80,
    limbStrokeWidth: 6.4,
    hasLashes: false,
    tieColor: '#2563EB',
    posePresets: {
      shrug: { headTiltBias: 3.5, gestureScale: 0.92 },
      talk_on_phone: { headTiltBias: -2.4, gestureScale: 0.9 },
    },
  },
  char_evelyn: {
    id: 'char_evelyn',
    headRadius: 79,
    limbStrokeWidth: 6.0,
    hasLashes: true,
    posePresets: {
      nod: { headTiltBias: 1.4, gestureScale: 0.95 },
      idle: { headTiltBias: 1.0, gestureScale: 0.92 },
      hand_on_chin: { headTiltBias: -2.2, gestureScale: 0.9 },
    },
  },
  char_claire: {
    id: 'char_claire',
    headRadius: 80,
    limbStrokeWidth: 6.0,
    hasLashes: true,
    tieColor: '#1D4ED8',
    posePresets: {
      talk_on_phone: { headTiltBias: -1.8, gestureScale: 0.98 },
      hold_receipt: { headTiltBias: 1.5, gestureScale: 1.0 },
    },
  },
  char_devon: {
    id: 'char_devon',
    headRadius: 80,
    limbStrokeWidth: 6.4,
    hasLashes: false,
    posePresets: {
      walk_in: { gestureScale: 1.08 },
      point: { bodyLeanBias: 2.2, gestureScale: 1.06 },
    },
  },
};

export function getCharacterAssetConfig(character: CharacterAppearance): CharacterAssetConfig {
  const override = CHARACTER_ASSET_REGISTRY[character.id] ?? {};
  const inferredLashes =
    character.hair_style === 'bob_cut' ||
    character.hair_style === 'ponytail' ||
    character.hair_style === 'bun' ||
    character.hair_style === 'wavy_long';

  return {
    id: character.id,
    headRadius: override.headRadius ?? 80,
    limbStrokeWidth: override.limbStrokeWidth ?? 6.0,
    hasLashes: override.hasLashes ?? inferredLashes,
    tieColor: override.tieColor ?? '#2563EB',
    lapelAccentColor: override.lapelAccentColor ?? '#3B82F6',
    posePresets: override.posePresets ?? {},
    propAnchors: {
      ...DEFAULT_PROP_ANCHORS,
      ...(override.propAnchors ?? {}),
    },
  };
}

export function getListenerReactionEmotion(speakerEmotion: CharacterEmotion): CharacterEmotion {
  if (speakerEmotion === 'smug') return 'skeptical';
  if (speakerEmotion === 'angry') return 'worried';
  if (speakerEmotion === 'shocked') return 'skeptical';
  if (speakerEmotion === 'worried') return 'skeptical';
  if (speakerEmotion === 'skeptical') return 'annoyed';
  return 'neutral';
}

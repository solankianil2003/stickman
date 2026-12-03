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
  /**
   * Optional prop anchor tweaks so swapping character rig proportions never clips props.
   */
  propAnchors: Partial<Record<Exclude<PropId, 'none'>, { dx: number; dy: number; rot: number }>>;
}

const DEFAULT_PROP_ANCHORS: CharacterAssetConfig['propAnchors'] = {
  phone: { dx: 1, dy: -2, rot: -18 },
  coffee: { dx: 2, dy: -4, rot: 0 },
  check_receipt: { dx: -1, dy: -1, rot: -8 },
  folder: { dx: -1, dy: -1, rot: 0 },
};

/**
 * Modular per-character visual & pose asset registry.
 * Add or swap entries keyed by `CharacterAppearance.id` (`char_maya`, `char_greg`, etc.)
 * without modifying IK joints or lip-sync rendering.
 */
export const CHARACTER_ASSET_REGISTRY: Record<string, Partial<CharacterAssetConfig>> = {
  char_maya: {
    id: 'char_maya',
    headRadius: 78,
    limbStrokeWidth: 7,
    hasLashes: true,
    lapelAccentColor: '#E2E8F0',
    posePresets: {
      hold_receipt: { headTiltBias: 2.2, gestureScale: 1.05 },
      point: { headTiltBias: 3.0, bodyLeanBias: 2.2, gestureScale: 1.1 },
    },
  },
  char_greg: {
    id: 'char_greg',
    headRadius: 79,
    limbStrokeWidth: 7.2,
    hasLashes: false,
    tieColor: '#3B82F6',
    posePresets: {
      shrug: { headTiltBias: 4.5, gestureScale: 0.92 },
      talk_on_phone: { headTiltBias: -2.8, gestureScale: 0.9 },
    },
  },
  char_evelyn: {
    id: 'char_evelyn',
    headRadius: 77,
    limbStrokeWidth: 6.8,
    hasLashes: true,
    posePresets: {
      nod: { headTiltBias: 1.5, gestureScale: 0.95 },
      idle: { headTiltBias: 1.2, gestureScale: 0.9 },
    },
  },
  char_devon: {
    id: 'char_devon',
    headRadius: 78,
    limbStrokeWidth: 7.2,
    hasLashes: false,
    posePresets: {
      walk_in: { gestureScale: 1.12 },
      point: { bodyLeanBias: 2.8, gestureScale: 1.1 },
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
    headRadius: override.headRadius ?? 78,
    limbStrokeWidth: override.limbStrokeWidth ?? 7,
    hasLashes: override.hasLashes ?? inferredLashes,
    tieColor: override.tieColor ?? '#3B82F6',
    lapelAccentColor: override.lapelAccentColor ?? '#E2E8F0',
    posePresets: override.posePresets ?? {},
    propAnchors: {
      ...DEFAULT_PROP_ANCHORS,
      ...(override.propAnchors ?? {}),
    },
  };
}

export function getListenerReactionEmotion(speakerEmotion: CharacterEmotion): CharacterEmotion {
  if (speakerEmotion === 'smug') return 'annoyed';
  if (speakerEmotion === 'angry') return 'worried';
  if (speakerEmotion === 'shocked') return 'worried';
  return 'annoyed';
}

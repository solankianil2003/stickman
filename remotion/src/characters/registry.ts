import type { CharacterAppearance } from '@stickman/shared';

export const CHARACTER_REGISTRY: CharacterAppearance[] = [
  {
    id: 'char_maya',
    name: 'Maya',
    role: 'Leasing Agent / Protagonist (Blonde in Light-Blue Dress)',
    voice_id: 'en-US-AvaMultilingualNeural',
    hair_style: 'bob_cut',
    hair_color: '#F2DE7E',
    skin_tone: '#FAF5E6',
    shirt_color: '#93C5FD',
    shirt_style: 'dress',
    pants_color: '#111827',
    glasses: false,
    accessory: 'name_badge',
    personality: 'Sharp, observant, composed until she catches someone lying',
  },
  {
    id: 'char_evelyn',
    name: 'Evelyn',
    role: 'Resident / Neighbor (Silver-Haired Woman with Glasses in Mint Dress)',
    voice_id: 'en-US-JennyNeural',
    hair_style: 'bob_cut',
    hair_color: '#CBD5E1',
    skin_tone: '#FAF5E6',
    shirt_color: '#A7F3D0',
    shirt_style: 'dress',
    pants_color: '#111827',
    glasses: true,
    glasses_style: 'round',
    accessory: 'none',
    personality: 'Detail-oriented resident who saves every printed receipt',
  },
  {
    id: 'char_claire',
    name: 'Claire',
    role: 'Regional Manager / Colleague (Brunette in Rose Dress or Shirt & Tie)',
    voice_id: 'en-US-AriaNeural',
    hair_style: 'wavy_long',
    hair_color: '#6B3E26',
    skin_tone: '#FAF5E6',
    shirt_color: '#F4A6C1',
    shirt_style: 'dress',
    pants_color: '#111827',
    glasses: false,
    accessory: 'none',
    personality: 'Direct corporate manager who checks audit logs immediately',
  },
  {
    id: 'char_greg',
    name: 'Greg',
    role: 'Property Manager / Boss (Suit & Tie with Glasses)',
    voice_id: 'en-US-AndrewMultilingualNeural',
    hair_style: 'slick_part',
    hair_color: '#475569',
    skin_tone: '#FAF5E6',
    shirt_color: '#93C5FD',
    shirt_style: 'suit_tie',
    pants_color: '#111827',
    glasses: true,
    glasses_style: 'rectangular',
    accessory: 'name_badge',
    personality: 'Smug manager who hides behind policy until caught on camera',
  },
  {
    id: 'char_devon',
    name: 'Devon',
    role: 'Office Witness / Tech Friend (Casual Hoodie)',
    voice_id: 'en-US-BrianMultilingualNeural',
    hair_style: 'curly_fade',
    hair_color: '#27272A',
    skin_tone: '#E6B89C',
    shirt_color: '#34D399',
    shirt_style: 'hoodie',
    pants_color: '#111827',
    glasses: false,
    accessory: 'cap',
    personality: 'Loyal, quick-witted, keeps timestamped camera footage',
  },
];

const FALLBACK_COLORS = [
  '#93C5FD',
  '#A7F3D0',
  '#F4A6C1',
  '#FDE68A',
  '#C4B5FD',
  '#FCA5A5',
  '#6EE7B7',
  '#FDBA74',
  '#7DD3FC',
  '#F9A8D4',
];
const FALLBACK_HAIR_STYLES = ['bob_cut', 'ponytail', 'bun', 'wavy_long', 'slick_part', 'curly_fade'];
const FALLBACK_HAIR_COLORS = ['#6B3E26', '#F2DE7E', '#334155', '#1F2937', '#92400E', '#CBD5E1'];
const FALLBACK_SKIN_TONES = ['#FAF5E6', '#F7E7D5', '#E6B89C', '#C68B59'];
const FALLBACK_VOICES = [
  'en-US-AvaMultilingualNeural',
  'en-US-AndrewMultilingualNeural',
  'en-US-JennyNeural',
  'en-US-GuyNeural',
  'en-US-AriaNeural',
  'en-US-BrianMultilingualNeural',
  'en-US-EmmaMultilingualNeural',
  'en-US-SteffanNeural',
  'en-US-MichelleNeural',
  'en-US-EricNeural',
];

function inferShirtStyle(char: CharacterAppearance): CharacterAppearance['shirt_style'] {
  if (char.shirt_style) return char.shirt_style;
  const role = (char.role || '').toLowerCase();
  const full = `${char.name} ${role}`.toLowerCase();
  const isFemale =
    char.hair_style === 'bob_cut' ||
    char.hair_style === 'ponytail' ||
    char.hair_style === 'bun' ||
    char.hair_style === 'wavy_long' ||
    /woman|lady|ms|mrs|mom|sister|maya|claire|evelyn|amanda|amber|jessica|sarah|lilly/.test(full);

  if (isFemale) {
    if (/agent|desk|office|corporate|coordinator|colleague|hr|attorney|lawyer/.test(role)) {
      return 'blazer';
    }
    return 'dress';
  }
  if (/president|boss|manager|attorney|lawyer|director|landlord|inspector|judge|ceo/.test(role)) {
    return 'suit_tie';
  }
  if (/roommate|tech|friend|delivery|tenant|worker|devon|neighbor|driver/.test(role)) {
    return 'hoodie';
  }
  return 'casual';
}

function inferGlassesStyle(char: CharacterAppearance): CharacterAppearance['glasses_style'] {
  if (char.glasses_style) return char.glasses_style;
  const role = (char.role || '').toLowerCase();
  return /neighbor|witness|resident|teacher|aunt|elder|evelyn|clerk/.test(role) ? 'round' : 'rectangular';
}

export function resolveCharacter(
  nameOrId: string,
  customList: CharacterAppearance[] = []
): CharacterAppearance {
  const needle = nameOrId.trim().toLowerCase();

  const customMatch = customList.find(
    (c) => c.id.toLowerCase() === needle || c.name.toLowerCase() === needle
  );
  if (customMatch) {
    return {
      ...customMatch,
      shirt_style: inferShirtStyle(customMatch),
      glasses_style: inferGlassesStyle(customMatch),
    };
  }

  const registryMatch = CHARACTER_REGISTRY.find(
    (c) => c.id.toLowerCase() === needle || c.name.toLowerCase() === needle
  );
  if (registryMatch) {
    return registryMatch;
  }

  let hash = 0;
  for (let i = 0; i < needle.length; i++) {
    hash = (hash * 31 + needle.charCodeAt(i)) | 0;
  }
  const abs = Math.abs(hash);
  const hairStyle = FALLBACK_HAIR_STYLES[abs % FALLBACK_HAIR_STYLES.length];
  const isMaleStyle = hairStyle === 'slick_part' || hairStyle === 'curly_fade';

  return {
    id: `char_${needle.replace(/[^a-z0-9]/g, '_')}`,
    name: nameOrId,
    role: 'Supporting Character',
    voice_id: FALLBACK_VOICES[abs % FALLBACK_VOICES.length],
    hair_style: hairStyle,
    hair_color: FALLBACK_HAIR_COLORS[abs % FALLBACK_HAIR_COLORS.length],
    skin_tone: FALLBACK_SKIN_TONES[abs % FALLBACK_SKIN_TONES.length],
    shirt_color: FALLBACK_COLORS[abs % FALLBACK_COLORS.length],
    shirt_style: isMaleStyle ? 'casual' : 'dress',
    pants_color: '#111827',
    glasses: abs % 3 === 0,
    glasses_style: abs % 2 === 0 ? 'rectangular' : 'round',
    accessory: abs % 4 === 0 ? 'name_badge' : 'none',
  };
}

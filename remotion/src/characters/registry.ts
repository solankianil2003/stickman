import type { CharacterAppearance } from '@stickman/shared';

export const CHARACTER_REGISTRY: CharacterAppearance[] = [
  {
    id: 'char_maya',
    name: 'Maya',
    role: 'Protagonist (Blonde Woman in Blue Blazer)',
    voice_id: 'en-US-JennyNeural',
    hair_style: 'bob_cut',
    hair_color: '#F3E38B',
    skin_tone: '#FAF6E8',
    shirt_color: '#60A5FA',
    shirt_style: 'blazer',
    pants_color: '#1E293B',
    glasses: false,
    accessory: 'name_badge',
    personality: 'Sharp, prepared, calm until pushed too far',
  },
  {
    id: 'char_evelyn',
    name: 'Evelyn',
    role: 'Neighbor / Witness (Grey-Haired Woman with Glasses & Cardigan)',
    voice_id: 'en-US-AriaNeural',
    hair_style: 'bob_cut',
    hair_color: '#D1D5DB',
    skin_tone: '#FAF6E8',
    shirt_color: '#A7F3D0',
    shirt_style: 'cardigan',
    pants_color: '#1E293B',
    glasses: true,
    glasses_style: 'round',
    accessory: 'coffee_cup',
    personality: 'Observant, warm, secretly keeps receipts on everyone',
  },
  {
    id: 'char_greg',
    name: 'Greg',
    role: 'Property Manager / Boss (Suit Man with Glasses)',
    voice_id: 'en-US-GuyNeural',
    hair_style: 'slick_part',
    hair_color: '#4B5563',
    skin_tone: '#FAF6E8',
    shirt_color: '#334155',
    shirt_style: 'suit_tie',
    pants_color: '#111827',
    glasses: true,
    glasses_style: 'rectangular',
    accessory: 'name_badge',
    personality: 'Smug corporate manager who hides behind fine print',
  },
  {
    id: 'char_devon',
    name: 'Devon',
    role: 'Roommate / Tech Friend (Relatable Casual Character)',
    voice_id: 'en-US-ChristopherNeural',
    hair_style: 'curly_fade',
    hair_color: '#27272A',
    skin_tone: '#E6B89C',
    shirt_color: '#34D399',
    shirt_style: 'hoodie',
    pants_color: '#1E293B',
    glasses: false,
    accessory: 'cap',
    personality: 'Loyal, quick-witted, always has video proof',
  },
  {
    id: 'char_claire',
    name: 'Claire',
    role: 'Legal Aid Friend',
    voice_id: 'en-US-AriaNeural',
    hair_style: 'bob_cut',
    hair_color: '#6B3E26',
    skin_tone: '#FAF6E8',
    shirt_color: '#93C5FD',
    shirt_style: 'suit_tie',
    pants_color: '#1E293B',
    glasses: false,
    accessory: 'coffee_cup',
    personality: 'Quick-witted friend who knows tenant law cold',
  },
];

const FALLBACK_COLORS = ['#60A5FA', '#A7F3D0', '#FDE68A', '#C4B5FD'];

function inferShirtStyle(char: CharacterAppearance): CharacterAppearance['shirt_style'] {
  if (char.shirt_style) return char.shirt_style;
  const role = (char.role || '').toLowerCase();
  if (/president|boss|manager|attorney|lawyer|director|landlord|inspector/.test(role)) {
    return /woman|lady|ms|mrs|mom|sister|claire|brenda|elena|maya/.test(`${char.name} ${role}`.toLowerCase())
      ? 'blazer'
      : 'suit_tie';
  }
  if (/neighbor|witness|grandma|elder|aunt|evelyn/.test(role)) {
    return 'cardigan';
  }
  if (/roommate|tech|friend|delivery|tenant|worker|devon/.test(role)) {
    return 'hoodie';
  }
  return 'blazer';
}

function inferGlassesStyle(char: CharacterAppearance): CharacterAppearance['glasses_style'] {
  if (char.glasses_style) return char.glasses_style;
  const role = (char.role || '').toLowerCase();
  return /neighbor|witness|teacher|aunt|elder/.test(role) ? 'round' : 'rectangular';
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
  const color = FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];

  return {
    id: `char_${needle.replace(/[^a-z0-9]/g, '_')}`,
    name: nameOrId,
    role: 'Supporting Character',
    voice_id: 'en-US-JennyNeural',
    hair_style: 'slick_part',
    hair_color: '#4B5563',
    skin_tone: '#FAF6E8',
    shirt_color: color,
    shirt_style: 'casual',
    pants_color: '#1E293B',
    glasses: false,
    glasses_style: 'rectangular',
    accessory: 'none',
  };
}

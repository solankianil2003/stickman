import type { EpisodeMetadata, ShortsSeoScore } from '@stickman/shared';

export interface SeoOptimizationContext {
  seriesTitle: string;
  episodeTitle: string;
  partNumber: number;
  isFinalPart: boolean;
  hook: string;
  povHeader: string;
  cliffhanger: string;
  commentHook?: string;
  dialoguePreview?: string[];
}

const HIGH_VOLUME_US_SHORTS_TAGS = [
  'storytime shorts',
  'animated storytime',
  'stickman story',
  'reddit stories animated',
  'petty revenge story',
  'karma storytime',
  'caught lying',
  'usa drama shorts',
  'pov storytime',
  'plot twist shorts',
  'binge worthy shorts',
  'short drama series',
  'youtube shorts story',
  'relatable drama',
  'instant karma',
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'you', 'what', 'when', 'where',
  'they', 'them', 'their', 'have', 'has', 'had', 'were', 'was', 'are', 'but', 'not', 'just',
  'into', 'about', 'until', 'wait', 'part', 'shorts', 'final', 'pov', 'she', 'her', 'his', 'him',
  'who', 'why', 'how', 'one', 'two', 'out', 'all', 'over', 'back',
]);

function extractTopicTerms(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9$\s-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return Array.from(new Set(words));
}

function normalizeHashtag(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_]/g, '');
  return cleaned ? `#${cleaned}` : '';
}

export function scoreShortsMetadata(
  metadata: EpisodeMetadata,
  context?: Partial<SeoOptimizationContext>
): ShortsSeoScore {
  const title = (metadata.title || '').trim();
  const desc = (metadata.description || '').trim();
  const tags = (metadata.tags || []).map((t) => t.trim()).filter(Boolean);
  const hashtags = (metadata.hashtags || []).map((h) => h.trim()).filter(Boolean);
  const checks: string[] = [];

  // 1. Title score (0-100)
  let titleScore = 0;
  if (title.length >= 38 && title.length <= 98) {
    titleScore += 25;
  } else if (title.length >= 20) {
    titleScore += 15;
    checks.push('Aim for 40-92 characters in title');
  } else {
    checks.push('Title is too short for Shorts CTR');
  }

  if (/[?!$]|caught|exposed|secret|lied|trap|proof|camera|fired|stole|revenge|karma|twist|shocking|wrong/i.test(title)) {
    titleScore += 25;
  } else {
    checks.push('Add high-curiosity stakes or emotional trigger in title');
  }

  if (/\bpart\s*\d+/i.test(title) || /\bfinal\s*part\b/i.test(title)) {
    titleScore += 25;
  } else {
    checks.push('Include Part number (or Final Part) in title');
  }

  if (/#shorts/i.test(title)) {
    titleScore += 25;
  } else {
    checks.push('Include #Shorts in title for Shorts Feed indexing');
  }

  // 2. Description score (0-100)
  let descriptionScore = 0;
  const first140 = desc.slice(0, 140);
  if (first140.length >= 45) {
    descriptionScore += 25;
  } else {
    checks.push('Strengthen opening hook in first 2 lines of description');
  }

  if (/part\s*\d+|follow|subscribe|next part|final part|karma|twist|watch/i.test(desc)) {
    descriptionScore += 25;
  } else {
    checks.push('Add next-part / binge CTA in description');
  }

  if (desc.length >= 190 && desc.length <= 1600) {
    descriptionScore += 25;
  } else if (desc.length >= 110) {
    descriptionScore += 15;
    checks.push('Expand description slightly (200+ chars) with story context');
  } else {
    checks.push('Description needs 200+ chars for semantic Shorts indexing');
  }

  const descLower = desc.toLowerCase();
  const matchedTagsInDesc = tags.filter((t) => descLower.includes(t.toLowerCase())).length;
  const hasDescHashtags = /#[a-z0-9_]+/i.test(desc) || hashtags.length >= 3;
  if ((matchedTagsInDesc >= 2 || (context?.seriesTitle && descLower.includes(context.seriesTitle.toLowerCase().split(' ')[0] || ''))) && hasDescHashtags) {
    descriptionScore += 25;
  } else {
    descriptionScore += 15;
    checks.push('Blend top keywords + hashtags into description');
  }

  // 3. Tags score (0-100)
  let tagsScore = 0;
  const totalTagChars = tags.reduce((acc, t) => acc + t.length + 2, 0);
  const longTailCount = tags.filter((t) => t.includes(' ')).length;

  if (tags.length >= 12) {
    tagsScore += 40;
  } else if (tags.length >= 8) {
    tagsScore += 30;
    checks.push('Add 12-18 tags for full tag score');
  } else {
    tagsScore += Math.min(25, tags.length * 4);
    checks.push('Too few tags (target 12-18 tags)');
  }

  if (totalTagChars >= 220 && totalTagChars <= 490) {
    tagsScore += 30;
  } else if (totalTagChars >= 140 && totalTagChars <= 500) {
    tagsScore += 20;
  } else {
    tagsScore += 10;
    checks.push('Optimize combined tag length (240-460 chars)');
  }

  if (longTailCount >= 7) {
    tagsScore += 30;
  } else {
    tagsScore += Math.min(24, longTailCount * 4);
    checks.push('Include more 2-3 word US search phrases in tags');
  }

  // 4. Hashtags score (0-100)
  let hashtagsScore = 0;
  const hasShortsTag = hashtags.some((h) => h.toLowerCase() === '#shorts');
  if (hashtags.length >= 4 && hashtags.length <= 7 && hasShortsTag) {
    hashtagsScore = 100;
  } else {
    hashtagsScore = Math.min(90, (hasShortsTag ? 40 : 15) + Math.min(4, hashtags.length) * 15);
    if (!hasShortsTag) checks.push('Include #Shorts hashtag');
  }

  const overall = Math.round(
    titleScore * 0.32 + descriptionScore * 0.3 + tagsScore * 0.28 + hashtagsScore * 0.1
  );

  return {
    overall: Math.min(100, overall),
    titleScore: Math.min(100, titleScore),
    descriptionScore: Math.min(100, descriptionScore),
    tagsScore: Math.min(100, tagsScore),
    hashtagsScore: Math.min(100, hashtagsScore),
    keywordCount: tags.length + hashtags.length,
    checks,
  };
}

export function optimizeShortsMetadata(
  raw: Partial<EpisodeMetadata>,
  context: SeoOptimizationContext
): EpisodeMetadata {
  const partLabel = context.isFinalPart
    ? `Part ${context.partNumber} (Final Part)`
    : `Part ${context.partNumber}`;

  // Build crisp, high-CTR title (45-95 chars) with Part X / Final Part & #Shorts
  let title = (raw.title || context.episodeTitle || context.seriesTitle).trim();
  title = title.replace(/#shorts\b/gi, '').trim();
  if (!/\bpart\s*\d+/i.test(title)) {
    title = `${title} — ${partLabel}`;
  } else if (context.isFinalPart && !/final\s*part/i.test(title)) {
    title = `${title} (Final Part)`;
  }

  // Ensure curiosity punch if missing
  if (!/[?!$]|caught|exposed|secret|lied|trap|proof|fired|stole|revenge|karma|twist|shocking|wrong/i.test(title)) {
    title = `${title} — Caught On Camera!`;
  }

  // Ensure high-CTR length (40-90 chars before #Shorts)
  if (title.length < 40 && context.seriesTitle && !title.toLowerCase().includes(context.seriesTitle.toLowerCase().slice(0, 12))) {
    title = `${context.seriesTitle.trim()} — ${title}`;
  }
  if (title.length > 89) {
    title = title.slice(0, 86).trimEnd();
  }
  const finalTitle = `${title} #Shorts`.slice(0, 100);

  // Build rich, high-intent US tags (target 14-16 tags, 260-455 chars)
  const topicText = `${context.seriesTitle} ${context.episodeTitle} ${context.hook} ${context.povHeader} ${(context.dialoguePreview || []).join(' ')}`;
  const topicTerms = extractTopicTerms(topicText);
  const dynamicPhrases: string[] = [];
  if (topicTerms.length >= 2) {
    dynamicPhrases.push(`${topicTerms[0]} ${topicTerms[1]} story`);
    dynamicPhrases.push(`${topicTerms[0]} drama shorts`);
  }
  if (topicTerms.length >= 3) {
    dynamicPhrases.push(`${topicTerms[1]} ${topicTerms[2]} exposed`);
  }
  dynamicPhrases.push(
    context.isFinalPart ? 'final part karma payoff' : `part ${context.partNumber} cliffhanger`,
    context.seriesTitle.toLowerCase().replace(/[^a-z0-9\s$]/g, '').trim()
  );

  const candidateTags = [
    ...(raw.tags || []),
    ...dynamicPhrases,
    ...topicTerms.slice(0, 5).map((t) => `${t} storytime`),
    ...HIGH_VOLUME_US_SHORTS_TAGS,
  ];

  const tags: string[] = [];
  let charBudget = 0;
  for (const rawTag of candidateTags) {
    const clean = String(rawTag).trim().toLowerCase().replace(/^#/, '');
    if (!clean || clean.length < 3 || tags.includes(clean)) continue;
    if (tags.length >= 16 || charBudget + clean.length + 2 > 455) break;
    tags.push(clean);
    charBudget += clean.length + 2;
  }

  // Build hashtags (4-6)
  const topicHashtags = topicTerms
    .slice(0, 3)
    .map((t) => normalizeHashtag(t.replace(/\$/g, '')))
    .filter((h) => h.length > 3);

  const rawHashtags = (raw.hashtags || []).map((h) => normalizeHashtag(h)).filter(Boolean);
  const hashtags = Array.from(
    new Set([
      '#Shorts',
      '#Storytime',
      '#AnimatedStory',
      '#USADrama',
      ...rawHashtags,
      ...topicHashtags,
      context.isFinalPart ? '#FinalPart' : '#PlotTwist',
    ])
  ).slice(0, 6);

  // Build SEO-rich description (hook -> stakes/keywords -> cliffhanger CTA -> hashtags)
  const cleanRawDesc = (raw.description || '').replace(/(?:#[a-zA-Z0-9_]+\s*)+$/g, '').trim();
  const hookLine = (context.hook || context.povHeader || context.episodeTitle).trim();
  const ctaLine = context.isFinalPart
    ? `Watch ${partLabel} to see the ultimate karma payoff and how everything gets exposed!`
    : `Wait for the ending twist! Follow & subscribe right now for Part ${context.partNumber + 1}!`;

  const keywordSentence = `Story topics: ${tags.slice(0, 4).join(', ')} — ${context.povHeader || context.seriesTitle}.`;
  let baseDesc = cleanRawDesc;
  if (baseDesc.length < 120) {
    baseDesc = `${hookLine}\n\n${context.cliffhanger || ''}`.trim();
  }
  if (!/follow|subscribe|part\s*\d+|final\s*part/i.test(baseDesc)) {
    baseDesc = `${baseDesc}\n\n${ctaLine}`;
  }
  const matchedInDesc = tags.filter((t) => baseDesc.toLowerCase().includes(t.toLowerCase())).length;
  if (baseDesc.length < 210 || matchedInDesc < 2) {
    baseDesc = `${baseDesc}\n\n${keywordSentence}`;
  }
  const commentHook = (raw.comment_hook || context.commentHook || '').trim();
  if (commentHook && !baseDesc.toLowerCase().includes(commentHook.toLowerCase().slice(0, 18))) {
    baseDesc = `${baseDesc}\n\n💬 ${commentHook}`;
  }
  const finalDescription = `${baseDesc}\n\n${hashtags.join(' ')}`.trim().slice(0, 2000);

  const keywords = Array.from(new Set([...dynamicPhrases, ...topicTerms.slice(0, 6)])).slice(0, 10);

  const enriched: EpisodeMetadata = {
    title: finalTitle,
    description: finalDescription,
    hashtags,
    tags,
    keywords,
    ...(commentHook ? { comment_hook: commentHook } : {}),
  };

  enriched.seo = scoreShortsMetadata(enriched, context);
  return enriched;
}

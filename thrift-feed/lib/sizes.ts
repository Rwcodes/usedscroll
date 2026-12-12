const MAP: Record<string, string> = {
  xxs: 'XXS', xs: 'XS', 'x-small': 'XS', xsmall: 'XS',
  s: 'S', small: 'S', sm: 'S',
  m: 'M', medium: 'M', med: 'M', md: 'M',
  l: 'L', large: 'L', lg: 'L',
  xl: 'XL', 'x-large': 'XL', xlarge: 'XL',
  xxl: 'XXL', '2xl': 'XXL',
};

/** "S/M", "Small", "size M" -> ["S","M"] */
export function normalizeSize(raw: string): string[] {
  const out = new Set<string>();
  for (const part of raw.toLowerCase().split(/[\/,&|]|\bor\b|\band\b/)) {
    const t = part.trim().replace(/^(?:size|us|uk|eu)\s*/, '').trim();
    if (MAP[t]) out.add(MAP[t]);
  }
  return [...out];
}

const WORDS = 'xxs|xxl|xs|xl|small|medium|large|s|m|l';
const LETTERS = 'xxs|xxl|xs|xl|s|m|l';

const EXPLICIT = new RegExp(
  `\\bsizes?\\s*[:\\-]?\\s*((?:${WORDS})(?:\\s*[\\/,&]\\s*(?:${WORDS}))*)(?![\\w'’])`,
  'i',
);
// Standalone letter sizes in a title. The lookbehind stops "women's" matching as size S.
const LOOSE = new RegExp(`(?<![\\w'’-])(${LETTERS})(?![\\w'’-])`, 'gi');

/** Best-effort size detection from free text. Returns [] when unsure. */
export function extractSizes(text: string): string[] {
  const m = text.match(EXPLICIT);
  if (m) return normalizeSize(m[1]);
  const found = new Set<string>();
  for (const x of text.matchAll(LOOSE)) normalizeSize(x[1]).forEach((s) => found.add(s));
  return [...found];
}

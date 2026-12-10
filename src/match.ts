/** Text matching shared by the pipeline and the board. No imports, so it runs anywhere. */

/** Normalization used only for comparing a quote against posting text. */
export function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Whole-word, case-insensitive match. Plain substring matching let "Ruby on Rails" match "ai" (r-ai-ls). */
export function wordMatch(haystack: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9#.])${escaped}($|[^a-z0-9#])`, 'i').test(haystack);
}

/** The fields a quote may come from: the posting text and its header fields. */
export interface QuoteSource {
  companyName?: string;
  title: string;
  location: string;
  workplace: string | null;
  comp: string | null;
  text: string;
}

/**
 * The header lines the model sees above the posting text. Shared with the prompt (src/extract.ts) so a quote of a
 * header line, labels included, verifies: the model quoted "Workplace (from the job board): Hybrid" on a real run.
 */
export function postingHeader(p: QuoteSource): string[] {
  return [
    p.companyName ? `Company: ${p.companyName}` : '',
    `Title: ${p.title}`,
    `Location: ${p.location}`,
    p.workplace ? `Workplace (from the job board): ${p.workplace}` : '',
    p.comp ? `Compensation (from the job board): ${p.comp}` : '',
  ].filter((line) => line !== '');
}

const haystackOf = (p: QuoteSource) => normalizeForMatch([...postingHeader(p), p.text].join('\n'));

/** A quote counts only if it appears in the posting (or its header fields) after whitespace/punctuation normalization. */
export function quoteVerified(quote: string | null, p: QuoteSource): boolean {
  return !!quote && haystackOf(p).includes(normalizeForMatch(quote));
}

/** Every quote in an extraction (any `quote` or `*_quote` field, at any depth). */
export function quotesIn(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(quotesIn);
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([k, v]) =>
    (k === 'quote' || k.endsWith('_quote')) && typeof v === 'string' ? [v] : quotesIn(v),
  );
}

/**
 * The quotes of an extraction that really are in the posting, plus the title (which level rules quote).
 * The pipeline stores this next to the extraction, so the board screens without the full posting text.
 */
export function verifiedQuotes(extraction: unknown, p: QuoteSource): string[] {
  const haystack = haystackOf(p);
  return [...new Set([p.title, ...quotesIn(extraction)])].filter((q) => q && haystack.includes(normalizeForMatch(q)));
}

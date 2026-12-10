import { decodeHTML } from 'entities';

/** HTML (possibly entity-escaped, as Greenhouse returns it) to readable plain text. */
export function htmlToText(html: string): string {
  let s = decodeHTML(html); // Greenhouse escapes the HTML itself, so decode once to get tags back
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '');
  s = s.replace(/<li[^>]*>/gi, '\n- ');
  s = s.replace(/<\/(p|div|h[1-6]|li|ul|ol|tr)>|<br\s*\/?>/gi, '\n');
  s = s.replace(/<[^>]+>/g, '');
  s = decodeHTML(s);
  return s
    .split('\n')
    .map((line) => line.replace(/[ \t ]+/g, ' ').trim())
    .filter((line, i, lines) => line !== '' || (i > 0 && lines[i - 1] !== ''))
    .join('\n')
    .trim();
}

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

export function sha256(s: string): string {
  return new Bun.CryptoHasher('sha256').update(s).digest('hex');
}

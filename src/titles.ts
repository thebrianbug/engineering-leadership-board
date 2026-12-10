/**
 * Free first pass on titles, before any AI cost. Deliberately loose on what counts as
 * engineering leadership (the AI screen is the real judge), strict on obvious non-matches.
 */

const LEADERSHIP =
  /\b(vp|svp|vice president|head of|director|cto|chief technology officer|engineering manager|manager,? (software )?engineering|software (development|engineering) manager)\b/i;

const ENGINEERING =
  /\b(engineering|engineer|software|platform|technology|infrastructure|development|developer|technical|tech|ai|ml|data|devex|developer experience|reliability|security)\b/i;

/** Titles that mention engineering words but aren't engineering leadership. */
const EXCLUDE =
  /\b(assistant|corporate development|professional services|sourcing|procurement|gtm|go-to-market|product manag\w*|program manag\w*|project manag\w*|hr|human resources|people|talent|recruit\w*|sales|account|marketing|finance|legal|business partner|customer success|solutions? engineer\w*|sales engineer\w*|field|mechanical|electrical|civil|structural|chemical|manufacturing|supply chain|hardware|construction|facilities|process engineer\w*|quality assurance manager)\b/i;

/** Engineering leadership role families that don't read as classic leadership titles. */
const TARGET_FAMILIES =
  /\b(developer (productivity|experience)|devex|engineering (effectiveness|excellence|enablement)|ai enablement|flow engineer\w*|(director|head) of (agile|delivery|engineering operations))\b/i;

export function isLeadershipTitle(title: string): boolean {
  if (EXCLUDE.test(title)) return false;
  if (TARGET_FAMILIES.test(title)) return true;
  if (/\b(cto|chief technology officer)\b/i.test(title)) return true;
  return LEADERSHIP.test(title) && ENGINEERING.test(title);
}

export type TitleLevel = 'em' | 'director' | 'head' | 'vp' | 'cto' | 'other';

export function titleLevel(title: string): TitleLevel {
  if (/\b(cto|chief technology officer)\b/i.test(title)) return 'cto';
  if (/\b(vp|svp|vice president)\b/i.test(title)) return 'vp';
  if (/\bhead of\b/i.test(title)) return 'head';
  if (/\bdirector\b/i.test(title)) return 'director';
  if (/\bmanager\b/i.test(title)) return 'em';
  return 'other';
}

/**
 * Skip the AI screen when the ATS's own structured field already rules the role out.
 * Only structured fields: Greenhouse has none, and its location text ("US or Canada")
 * often omits "remote" even for remote roles (seen on live boards, 2026-12-09).
 */
export function obviouslyNotRemote(workplace: string | null): boolean {
  return workplace !== null && /^(on-?site|hybrid)$/i.test(workplace.trim());
}

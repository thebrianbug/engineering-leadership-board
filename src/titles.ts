/**
 * Free first pass on titles, before any AI cost. Deliberately loose on what counts as
 * engineering leadership (the AI screen is the real judge), strict on obvious non-matches.
 */
import { wordMatch } from './text.ts';

const LEADERSHIP =
  /\b(vp|svp|vice president|head of|director|cto|chief technology officer|engineering manager|manager,? (software )?engineering|software (development|engineering) manager)\b/i;

const ENGINEERING =
  /\b(engineering|engineer|software|platform|technology|infrastructure|development|developer|technical|tech|ai|ml|data|devex|developer experience|reliability|security)\b/i;

/** Titles that mention engineering words but aren't engineering leadership. */
const EXCLUDE =
  /\b(assistant|corporate development|professional services|sourcing|procurement|gtm|go-to-market|product manag\w*|product design\w*|program manag\w*|project manag\w*|hr|human resources|people|talent|recruit\w*|sales|account|marketing|finance|legal|business partner|customer success|solutions? engineer\w*|sales engineer\w*|field|mechanical|electrical|civil|structural|chemical|manufacturing|supply chain|hardware|construction|facilities|process engineer\w*|quality assurance manager)\b/i;

/**
 * Engineering leadership role families that don't read as classic leadership titles. A reader adds their own
 * (e.g. "Reliability Manager") with `extraTitleFamilies` in the profile.
 */
const ROLE_FAMILIES =
  /\b(developer (productivity|experience)|devex|engineering (effectiveness|excellence|enablement)|(director|head) of engineering operations)\b/i;

/** Individual-contributor engineer titles; a role family in one ("Software Engineer - Developer Productivity") isn't leadership. */
const IC_ENGINEER =
  /\b(software|backend|back-end|frontend|front-end|full[- ]?stack|mobile|ios|android|data|ml|machine learning|platform|infrastructure|site reliability|devops|security|qa|test)\s+engineer\b/i;

export function isLeadershipTitle(title: string, extraFamilies: string[] = []): boolean {
  if (EXCLUDE.test(title)) return false;
  const family = ROLE_FAMILIES.test(title) || extraFamilies.some((f) => wordMatch(title, f));
  if (family && !IC_ENGINEER.test(title)) return true;
  if (/\b(cto|chief technology officer)\b/i.test(title)) return true;
  return LEADERSHIP.test(title) && ENGINEERING.test(title);
}

/**
 * Skip the AI screen when the ATS's own structured field already rules the role out.
 * Only structured fields: Greenhouse has none, and its location text ("US or Canada")
 * often omits "remote" even for remote roles (seen on live boards, 2026-12-09).
 */
export function obviouslyNotRemote(workplace: string | null): boolean {
  return workplace !== null && /^(on-?site|hybrid)$/i.test(workplace.trim());
}

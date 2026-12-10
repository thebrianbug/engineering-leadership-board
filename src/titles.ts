/**
 * Free first pass on titles, before any AI cost. Deliberately loose on what counts as
 * engineering leadership (the AI screen is the real judge), strict on obvious non-matches.
 */
import { wordMatch } from './match.ts';

const LEADERSHIP =
  /\b(vp|svp|vice president|head of|director|cto|chief technology officer|engineering manager|manager,? (software )?engineering|software (development|engineering) manager)\b/i;

const ENGINEERING =
  /\b(engineering|engineer|software|platform|technology|infrastructure|development|developer|technical|tech|ai|ml|data|devex|developer experience|reliability|security)\b/i;

/** Titles that mention engineering words but aren't engineering leadership. */
const EXCLUDE =
  /\b(assistant|corporate development|professional services|sourcing|procurement|gtm|go-to-market|product manag\w*|product design\w*|program manag\w*|project manag\w*|hr|human resources|people|talent|recruit\w*|sales|account|marketing|finance|legal|business partner|customer success|solutions? engineer\w*|sales engineer\w*|field|mechanical|electrical|civil|structural|chemical|manufacturing|supply chain|hardware|construction|facilities|process engineer\w*|quality assurance manager|investment banking|banking|m&a|advisory|freelance|ai trainer|intern|internship|product (director|lead)|business development|data protection|dpo|privacy officer|partnerships?|member of technical staff)\b/i;

/**
 * Engineering leadership role families that don't read as classic leadership titles. A reader adds their own
 * (e.g. "Reliability Manager") with the EXTRA_TITLE_FAMILIES environment variable, comma-separated.
 */
const ROLE_FAMILIES =
  /\b(developer (productivity|experience)|devex|engineering (effectiveness|excellence|enablement)|(director|head) of engineering operations)\b/i;

/** Individual-contributor engineer titles; a role family in one ("Software Engineer - Developer Productivity") isn't leadership. */
const IC_ENGINEER =
  /\b(software|backend|back-end|frontend|front-end|full[- ]?stack|mobile|ios|android|data|ml|machine learning|platform|infrastructure|site reliability|devops|security|qa|test)\s+engineer\b/i;

export function isLeadershipTitle(title: string, extraFamilies: string[] = []): boolean {
  if (EXCLUDE.test(title)) return false;
  // Data science leadership is out of scope, data and ML engineering leadership is in.
  if (/\bdata science\b/i.test(title) && !/\bengineering\b/i.test(title)) return false;
  const family = ROLE_FAMILIES.test(title) || extraFamilies.some((f) => wordMatch(title, f));
  if (family && !IC_ENGINEER.test(title)) return true;
  if (/\b(cto|chief technology officer)\b/i.test(title)) return true;
  return LEADERSHIP.test(title) && ENGINEERING.test(title);
}


/** Title words that mean another function even next to "engineering" ("Analytics Engineering", "Support Engineer"). */
const OTHER_TITLE =
  /\b(data science|analytics|sales|solutions|design|marketing|advertising|recruit\w*|account executive|customer success|support engineer\w*|business development|banking|advisory|product (director|manager|management|lead)|(head|director|vp|vice president) of product)\b/i;
const ENGINEERING_TITLE = /\b(engineering|engineer|software)\b/i;
/** Departments of other work. Weaker than the title: "Director of Engineering - Customer Workflows" is engineering. */
const OTHER_FUNCTION =
  /\b(sales|account|customer|support|success|marketing|advertising|design|data science|analytics|people|talent|recruit\w*|finance|legal|administrative|solutions)\b/i;
const ENGINEERING_FUNCTION = /\b(engineering|engineer|software|dev|developer|platform|infrastructure|r&d|security|sre|devops)\b/i;

/**
 * A cheap guess at a posting's function from its title and the job board's department, used only to order which
 * postings the model reads first. The model's reading is still the judge: this never fails or hides a role.
 * The title decides first; the department only when the title doesn't say.
 */
export function roleFunction(title: string, department: string | null): 'engineering' | 'other' | 'unknown' {
  if (OTHER_TITLE.test(title)) return 'other';
  if (ENGINEERING_TITLE.test(title)) return 'engineering';
  if (department && OTHER_FUNCTION.test(department)) return 'other';
  if (ENGINEERING_FUNCTION.test(department ?? '') || ENGINEERING_FUNCTION.test(title)) return 'engineering';
  if (OTHER_FUNCTION.test(title)) return 'other';
  return 'unknown';
}

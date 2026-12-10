/**
 * A reader's screen, as data. Each reader keeps their own in config/profile.json (gitignored);
 * config/profile.example.json shows the shape and is used when no personal profile exists.
 * In GitHub Actions, the PROFILE_JSON secret is written to config/profile.json before the run.
 *
 * Scope: the board covers remote roles. Postings the job board marks on-site or hybrid are skipped before
 * extraction, and a posting whose text requires office days fails.
 */
import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';

export const ORG_SIZES = {
  team: { label: 'one team (up to 15 engineers)', maxEngineers: 15 },
  multi_team: { label: 'several teams (16-50 engineers)', maxEngineers: 50 },
  org: { label: 'an org (51-150 engineers)', maxEngineers: 150 },
  large_org: { label: 'a large org (150+ engineers)', maxEngineers: Infinity },
} as const;
export type OrgSize = keyof typeof ORG_SIZES;
const OrgSizeSchema = z.enum(['team', 'multi_team', 'org', 'large_org']);

export function orgSizeFromCount(n: number): OrgSize {
  return (Object.keys(ORG_SIZES) as OrgSize[]).find((k) => n <= ORG_SIZES[k].maxEngineers)!;
}

export const STAGES = ['early', 'growth', 'late', 'public', 'unknown'] as const;
export const LEVELS = ['em', 'senior_em', 'director', 'senior_director', 'head', 'vp', 'svp', 'cto', 'other'] as const;

/** `.strict()` rejects unknown keys, so a typo in the profile fails loudly instead of loosening the screen. */
export const ProfileSchema = z
  .object({
    /** Years leading engineering teams, as a recruiter counts them. Postings asking up to 1.5 more pass, up to 3.5 more stretch. */
    leadershipYears: z.number(),
    totalYears: z.number(),
    managesManagers: z.boolean(),
    /** Countries and regions you can be hired in, as postings write them (e.g. "US", "North America"). "Anywhere" always counts. */
    countries: z.array(z.string()).min(1),
    /** Stacks shipped in production; a role whose main deliverable centers on anything else fails. */
    knownStack: z.array(z.string()),
    /** Specialist areas actually practiced; a role requiring any other deep specialty fails. */
    knownSpecialties: z.array(z.string()),
    /** When true, contract, fractional, and part-time roles fail. Either way they get a label in the digest. */
    fullTimeOnly: z.boolean(),
    /** Most travel acceptable, in percent; above it fails. */
    maxTravelPercent: z.number(),
    /** The largest org size that fits; anything bigger is a stretch. Null = only label the org size. */
    orgSizeMax: OrgSizeSchema.nullable(),
    /** Levels that fail outright (e.g. svp). */
    rejectedLevels: z.array(z.enum(LEVELS)),
    /** Company stages where Head, VP, and CTO roles pass or stretch; any other stage fails. EM and Director roles pass at any stage. */
    executiveStages: z.object({ pass: z.array(z.enum(STAGES)), stretch: z.array(z.enum(STAGES)) }),
    /** Role focuses that fail outright (e.g. agile_ceremony). */
    rejectedFocus: z.array(z.string()),
    /** Sorting only: product domains that rank higher (matched as whole words against the posting's domain). */
    niches: z.array(z.string()),
    /** When true, a niche only counts if the product is AI. */
    nicheAiOnly: z.boolean(),
    /** Sorting only: spoken languages; a posting asking for one ranks higher. */
    languages: z.array(z.string()),
    /** Currency of targetComp and minComp (e.g. USD). Pay posted in another currency is shown but not compared. */
    currency: z.string().length(3),
    /** Sorting only: posted max pay at or above this ranks higher. */
    targetComp: z.number(),
    /** A posted max below this is a stretch. Null = pay only affects ranking. */
    minComp: z.number().nullable(),
    /**
     * Extra title phrases the free title prefilter should keep, for role families that don't read as leadership
     * titles (e.g. "Reliability Manager"). Matched as whole words; individual-contributor engineer titles never match.
     */
    extraTitleFamilies: z.array(z.string()),
  })
  .strict();
export type Profile = z.infer<typeof ProfileSchema>;

export const PROFILE_PATH = new URL('../config/profile.json', import.meta.url);
export const EXAMPLE_PROFILE_PATH = new URL('../config/profile.example.json', import.meta.url);

export function readProfile(path: URL): Profile {
  const parsed = ProfileSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')));
  if (!parsed.success) throw new Error(`${path.pathname} is invalid:\n${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

/** The reader's profile, or the example with a warning when none is set up. */
export function loadProfile(): Profile {
  if (existsSync(PROFILE_PATH)) return readProfile(PROFILE_PATH);
  console.warn('config/profile.json not found; screening with config/profile.example.json');
  return readProfile(EXAMPLE_PROFILE_PATH);
}

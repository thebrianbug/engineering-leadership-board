/**
 * A reader's screen, as data. The board keeps it in the reader's browser and screens every role against it there;
 * nothing about a reader is stored on the server. Imports only zod, so it runs in the browser.
 *
 * Scope: remote roles by default. Hybrid and on-site roles are read too, and pass only when the reader allows them
 * (`workplaces`) and, if the reader gives a home, an office is within `maxMiles` of it.
 */
import { z } from 'zod';
import { FOCUSES, LEVELS, STAGES } from './extraction.ts';

export { FOCUSES, LEVELS, STAGES };

/** Ways of working a reader will take. */
export const WORKPLACES = ['remote', 'hybrid', 'onsite'] as const;

export const ORG_SIZES = {
  team: { label: 'one team (up to 15 engineers)', maxEngineers: 15 },
  multi_team: { label: 'several teams (16-50 engineers)', maxEngineers: 50 },
  org: { label: 'an org (51-150 engineers)', maxEngineers: 150 },
  large_org: { label: 'a large org (150+ engineers)', maxEngineers: Infinity },
} as const;
export type OrgSize = keyof typeof ORG_SIZES;

export function orgSizeFromCount(n: number): OrgSize {
  return (Object.keys(ORG_SIZES) as OrgSize[]).find((k) => n <= ORG_SIZES[k].maxEngineers)!;
}

/** `.strict()` rejects unknown keys, so settings saved by an older version fall back to the defaults instead of half-applying. */
export const ProfileSchema = z
  .object({
    /** Years leading engineering teams, as a recruiter counts them. Postings asking up to 1.5 more pass, up to 3.5 more stretch. */
    leadershipYears: z.number().min(0),
    managesManagers: z.boolean(),
    /** Fail roles that aren't software engineering leadership (hardware, manufacturing, a non-engineering role with a tech title). */
    softwareOnly: z.boolean(),
    /** Fail roles that require a certification, license, or regulatory approval. Off: shown as a note. */
    rejectCertifications: z.boolean(),
    /** Fail roles that require a security clearance or government background investigation. Off: shown as a note. */
    rejectClearances: z.boolean(),
    /** Remote, hybrid, on-site: any combination. A role of a kind not picked fails. Empty = don't check. */
    workplaces: z.array(z.enum(WORKPLACES)),
    /** For hybrid and on-site roles: where you live (looked up from a ZIP or city in the browser) and how far you'd commute. Null = don't check. */
    home: z.object({ label: z.string(), lat: z.number(), lon: z.number() }).nullable(),
    maxMiles: z.number().positive(),
    /** Countries and regions you can be hired in, as postings write them (e.g. "US", "North America"). Empty = don't check. */
    countries: z.array(z.string()),
    /** Stacks shipped in production; a role whose main deliverable centers on anything else fails. Empty = don't check. */
    knownStack: z.array(z.string()),
    /** Specialist areas actually practiced; a role requiring any other deep specialty fails. Empty = don't check. */
    knownSpecialties: z.array(z.string()),
    /** Most travel acceptable, in percent; above it fails. */
    maxTravelPercent: z.number().min(0).max(100),
    /** Levels that fail outright (e.g. svp). */
    rejectedLevels: z.array(z.enum(LEVELS)),
    /** Company stages where Head, VP, and CTO roles pass or stretch; any other stage fails. EM and Director roles pass at any stage. */
    executiveStages: z.object({ pass: z.array(z.enum(STAGES)), stretch: z.array(z.enum(STAGES)) }),
    /** Role focuses that fail outright (e.g. agile_ceremony). */
    rejectedFocus: z.array(z.enum(FOCUSES)),
    /** Ranking only: product domains that rank higher (matched as whole words against the posting's domain). */
    niches: z.array(z.string()),
    /** When true, a niche only counts if the product is AI. */
    nicheAiOnly: z.boolean(),
    /** Currency of minComp (e.g. USD), set by the board's location choice. Pay posted in another currency isn't compared. */
    currency: z.string().length(3),
    /** A posted max below this is a stretch. Null = don't compare pay. */
    minComp: z.number().nullable(),
  })
  .strict();
export type Profile = z.infer<typeof ProfileSchema>;

/**
 * A first visit's settings: permissive, so nothing is hidden until the reader says what doesn't fit. The exceptions are the
 * board's scope (remote, software engineering leadership) and required certifications, which few readers hold; each
 * is a filter the reader can turn off.
 */
export const DEFAULT_PROFILE: Profile = {
  leadershipYears: 5,
  managesManagers: true,
  softwareOnly: true,
  rejectCertifications: true,
  rejectClearances: false,
  workplaces: ['remote'],
  home: null,
  maxMiles: 25,
  countries: [],
  knownStack: [],
  knownSpecialties: [],
  maxTravelPercent: 25,
  rejectedLevels: [],
  executiveStages: { pass: ['early', 'growth', 'late', 'public'], stretch: ['unknown'] },
  rejectedFocus: [],
  niches: [],
  nicheAiOnly: false,
  currency: 'USD',
  minComp: null,
};

/**
 * Settings saved by an earlier version of the board, brought up to date: each saved value that still fits is kept,
 * a setting added since takes its default, and a setting since removed is dropped. Adding a filter never wipes a
 * reader's others.
 */
export function upgradeProfile(saved: unknown): Profile {
  const base: Profile = structuredClone(DEFAULT_PROFILE);
  if (saved === null || typeof saved !== 'object' || Array.isArray(saved)) return base;
  const shape = ProfileSchema.shape;
  for (const key of Object.keys(shape) as (keyof Profile)[]) {
    if (!(key in saved)) continue;
    const field = shape[key].safeParse((saved as Record<string, unknown>)[key]);
    if (field.success) (base as Record<string, unknown>)[key] = field.data;
  }
  return base;
}

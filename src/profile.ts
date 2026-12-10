/**
 * A reader's screen, as data. Each reader keeps their own in config/profile.json (gitignored);
 * config/profile.example.json shows the shape and is used when no personal profile exists.
 * In GitHub Actions, the PROFILE_JSON secret is written to config/profile.json before the run.
 */
import { existsSync, readFileSync } from 'node:fs';

export type OrgSize = 'team' | 'multi_team' | 'org' | 'large_org';

export const ORG_SIZES: Record<OrgSize, { label: string; maxEngineers: number }> = {
  team: { label: 'one team (up to 15 engineers)', maxEngineers: 15 },
  multi_team: { label: 'several teams (16-50 engineers)', maxEngineers: 50 },
  org: { label: 'an org (51-150 engineers)', maxEngineers: 150 },
  large_org: { label: 'a large org (150+ engineers)', maxEngineers: Infinity },
};

export function orgSizeFromCount(n: number): OrgSize {
  return (Object.keys(ORG_SIZES) as OrgSize[]).find((k) => n <= ORG_SIZES[k].maxEngineers)!;
}

export interface Profile {
  /** Years leading engineering teams, as a recruiter counts them. */
  leadershipYears: number;
  totalYears: number;
  managesManagers: boolean;
  remoteOnly: boolean;
  /** Where the hire would live; a posting limited to other countries fails. */
  country: string;
  /** Stacks shipped in production; a role whose main deliverable centers on anything else fails. */
  knownStack: string[];
  /** Specialist areas actually practiced; a role requiring any other deep specialty fails. */
  knownSpecialties: string[];
  /** Optional filter: when true, contract, fractional, and part-time roles fail. Either way they get a label in the digest. */
  fullTimeOnly: boolean;
  /** Most travel acceptable, in percent; above it fails. */
  maxTravelPercent: number;
  /** Optional filter: the largest org size that fits; anything bigger is a stretch. Null = only label the org size. */
  orgSizeMax: OrgSize | null;
  /** Role focuses that fail outright (e.g. Scrum/SAFe ceremony roles). */
  rejectedFocus: string[];
  /** Spoken languages; a posting asking for one is a sorting bonus. */
  languages: string[];
  /** Sorting only: posted max pay at or above this ranks higher. */
  targetComp: number;
  /** Optional: a posted max below this is a stretch. Null until a walk-away number is set. */
  minComp: number | null;
}

export const PROFILE_PATH = new URL('../config/profile.json', import.meta.url);
export const EXAMPLE_PROFILE_PATH = new URL('../config/profile.example.json', import.meta.url);

/** Reads a profile file and checks it has every field, so a typo can't silently loosen the screen. */
export function readProfile(path: URL): Profile {
  const p = JSON.parse(readFileSync(path, 'utf8')) as Profile;
  const required: (keyof Profile)[] = [
    'leadershipYears', 'totalYears', 'managesManagers', 'remoteOnly', 'country', 'knownStack', 'knownSpecialties',
    'fullTimeOnly', 'maxTravelPercent', 'orgSizeMax', 'rejectedFocus', 'languages', 'targetComp', 'minComp',
  ];
  const missing = required.filter((k) => !(k in p));
  if (missing.length) throw new Error(`${path.pathname} is missing: ${missing.join(', ')}`);
  if (p.orgSizeMax !== null && !(p.orgSizeMax in ORG_SIZES)) throw new Error(`orgSizeMax must be one of ${Object.keys(ORG_SIZES).join(', ')} or null`);
  return p;
}

/** The reader's profile, or the example with a warning when none is set up. */
export function loadProfile(): Profile {
  if (existsSync(PROFILE_PATH)) return readProfile(PROFILE_PATH);
  console.warn('config/profile.json not found; screening with config/profile.example.json');
  return readProfile(EXAMPLE_PROFILE_PATH);
}

/**
 * The profile tests screen with. Kept separate from the board's defaults, so those can change freely; each test
 * overrides only the fields it's about. Parsed through the schema so it stays valid.
 */
import { ProfileSchema, type Profile } from '../src/profile.ts';

export const reader: Profile = ProfileSchema.parse({
  leadershipYears: 4,
  managesManagers: false,
  softwareOnly: true,
  rejectCertifications: true,
  rejectClearances: false,
  workplaces: ['remote'],
  home: null,
  maxMiles: 25,
  countries: ['United States', 'US', 'USA', 'U.S.', 'North America', 'Americas'],
  // "ai" stays in the stack for the "Ruby on Rails" whole-word regression test.
  knownStack: ['go', 'typescript', 'node', 'aws', 'lambda', 'kubernetes', 'postgres', 'ai'],
  knownSpecialties: ['platform', 'developer experience', 'data infrastructure'],
  maxTravelPercent: 20,
  rejectedLevels: ['svp'],
  executiveStages: { pass: ['early'], stretch: ['growth', 'unknown'] },
  rejectedFocus: [],
  niches: ['logistics'],
  nicheAiOnly: false,
  currency: 'USD',
  minComp: null,
});

/**
 * The profile tests screen with. Kept here rather than reusing config/profile.example.json, so the example can
 * change freely; each test overrides only the fields it's about. Parsed through the schema so it stays valid.
 */
import { ProfileSchema, type Profile } from '../src/profile.ts';

export const reader: Profile = ProfileSchema.parse({
  leadershipYears: 4,
  totalYears: 12,
  managesManagers: false,
  countries: ['United States', 'US', 'USA', 'U.S.', 'North America', 'Americas'],
  // "ai" stays in the stack for the "Ruby on Rails" whole-word regression test.
  knownStack: ['go', 'typescript', 'node', 'aws', 'lambda', 'kubernetes', 'postgres', 'ai'],
  knownSpecialties: ['platform', 'developer experience', 'data infrastructure'],
  fullTimeOnly: false,
  maxTravelPercent: 20,
  orgSizeMax: null,
  rejectedLevels: ['svp'],
  executiveStages: { pass: ['early'], stretch: ['growth', 'unknown'] },
  rejectedFocus: [],
  niches: ['logistics'],
  nicheAiOnly: false,
  languages: ['german'],
  currency: 'USD',
  targetComp: 200000,
  minComp: null,
  extraTitleFamilies: [],
});

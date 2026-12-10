import { expect, test } from 'bun:test';
import { DEFAULT_PROFILE, ProfileSchema, upgradeProfile } from '../src/profile.ts';

test('the default profile is valid', () => {
  expect(ProfileSchema.safeParse(DEFAULT_PROFILE).success).toBe(true);
});

test('a misspelled or missing key is rejected, not ignored', () => {
  const { minComp, ...withoutMinComp } = DEFAULT_PROFILE;
  expect(ProfileSchema.safeParse({ ...withoutMinComp, minCom: 150000 }).success).toBe(false);
  expect(ProfileSchema.safeParse(withoutMinComp).success).toBe(false);
  expect(ProfileSchema.safeParse({ ...DEFAULT_PROFILE, rejectedLevels: ['huge'] }).success).toBe(false);
});

test('settings saved before a filter was added or removed keep every value that still fits', () => {
  const { workplaces, ...older } = DEFAULT_PROFILE;
  const saved = { ...older, leadershipYears: 3.5, extraTitleFamilies: [], maxTravelPercent: 'lots' };
  const upgraded = upgradeProfile(saved);
  expect(upgraded.leadershipYears).toBe(3.5); // kept
  expect(upgraded.workplaces).toEqual(DEFAULT_PROFILE.workplaces); // added since: the default
  expect(upgraded.maxTravelPercent).toBe(DEFAULT_PROFILE.maxTravelPercent); // no longer valid: the default
  expect('extraTitleFamilies' in upgraded).toBe(false); // removed since: dropped
  expect(ProfileSchema.safeParse(upgraded).success).toBe(true);
  expect(upgradeProfile('garbage')).toEqual(DEFAULT_PROFILE);
});

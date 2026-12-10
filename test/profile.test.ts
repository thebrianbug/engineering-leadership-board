import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { EXAMPLE_PROFILE_PATH, PROFILE_PATH, ProfileSchema, readProfile } from '../src/profile.ts';

test('the example profile is valid', () => {
  expect(readProfile(EXAMPLE_PROFILE_PATH).countries).toContain('US');
});

test('a misspelled or missing key is rejected, not ignored', () => {
  const example = JSON.parse(readFileSync(EXAMPLE_PROFILE_PATH, 'utf8'));
  const { minComp, ...withoutMinComp } = example;
  expect(ProfileSchema.safeParse({ ...withoutMinComp, minCom: 150000 }).success).toBe(false);
  expect(ProfileSchema.safeParse(withoutMinComp).success).toBe(false);
  expect(ProfileSchema.safeParse({ ...example, orgSizeMax: 'huge' }).success).toBe(false);
});

test.skipIf(!existsSync(PROFILE_PATH))('the personal profile, when present, is valid', () => {
  expect(() => readProfile(PROFILE_PATH)).not.toThrow();
});

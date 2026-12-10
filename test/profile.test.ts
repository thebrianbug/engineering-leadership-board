import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { EXAMPLE_PROFILE_PATH, PROFILE_PATH, readProfile } from '../src/profile.ts';

test('the example profile is complete', () => {
  expect(readProfile(EXAMPLE_PROFILE_PATH).country).toBe('United States');
});

test.skipIf(!existsSync(PROFILE_PATH))('the personal profile, when present, is complete', () => {
  expect(() => readProfile(PROFILE_PATH)).not.toThrow();
});

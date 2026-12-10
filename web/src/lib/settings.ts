import { DEFAULT_PROFILE, ProfileSchema, upgradeProfile, type Profile } from '../../../src/profile.ts';

const KEY = 'elb:profile';

export const defaults = (): Profile => structuredClone(DEFAULT_PROFILE);

/** The reader's saved settings, brought up to date with the current filters (see upgradeProfile), or the defaults. */
export function loadSettings(): Profile {
  try {
    return upgradeProfile(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return defaults();
  }
}

/** Saves only valid settings, so a half-typed number never overwrites good ones. */
export function saveSettings(p: Profile): void {
  if (ProfileSchema.safeParse(p).success) localStorage.setItem(KEY, JSON.stringify(p));
}

/** "go, TypeScript ,,aws" → ["go", "TypeScript", "aws"] */
export const parseList = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

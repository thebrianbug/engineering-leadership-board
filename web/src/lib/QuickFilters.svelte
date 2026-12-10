<script lang="ts">
  import { findHome } from '#lib/home.js';
  import { formatPay, LEADERSHIP_YEARS, LEVEL_GROUPS, LOCATIONS, locationOf, MILES, PAY_STEPS, WORKPLACE_OPTIONS } from '#lib/presets.js';
  import type { Profile } from '../../../src/profile.ts';

  let { profile = $bindable() }: { profile: Profile } = $props();

  const location = $derived(locationOf(profile));
  function setLocation(id: string) {
    const l = LOCATIONS.find((x) => x.id === id)!;
    profile.countries = [...l.countries];
    if (l.currency) profile.currency = l.currency;
  }

  const levelOn = (levels: string[]) => !levels.some((l) => profile.rejectedLevels.includes(l as never));
  function toggleLevel(levels: (typeof LEVEL_GROUPS)[number]['levels']) {
    profile.rejectedLevels = levelOn(levels)
      ? [...profile.rejectedLevels, ...levels.filter((l) => !profile.rejectedLevels.includes(l))]
      : profile.rejectedLevels.filter((l) => !levels.includes(l));
  }

  function toggleWorkplace(w: (typeof WORKPLACE_OPTIONS)[number]['value']) {
    profile.workplaces = profile.workplaces.includes(w) ? profile.workplaces.filter((x) => x !== w) : [...profile.workplaces, w];
  }
  const inPerson = $derived(profile.workplaces.includes('hybrid') || profile.workplaces.includes('onsite'));

  // The box shows what was typed; the saved home is what it matched. Empty clears it.
  let homeText = $state(profile.home?.label ?? '');
  let homeError = $state('');
  // Settings load after the first render; show the saved place once they do.
  $effect(() => {
    homeText = profile.home?.label ?? '';
  });
  async function lookUp(text: string) {
    homeError = '';
    if (!text.trim()) {
      profile.home = null;
      return;
    }
    const found = await findHome(text);
    if ('error' in found) homeError = found.error;
    else {
      profile.home = found;
      homeText = found.label;
    }
  }

  // A saved value outside the list still shows.
  const miles = $derived(MILES.includes(profile.maxMiles) ? MILES : [...MILES, profile.maxMiles].sort((a, b) => a - b));
  const years = $derived(LEADERSHIP_YEARS.includes(profile.leadershipYears) ? LEADERSHIP_YEARS : [...LEADERSHIP_YEARS, profile.leadershipYears].sort((a, b) => a - b));
  const pays = $derived(profile.minComp === null || PAY_STEPS.includes(profile.minComp) ? PAY_STEPS : [...PAY_STEPS, profile.minComp].sort((a, b) => a - b));
</script>

<div class="flex flex-wrap items-end gap-x-5 gap-y-3">
  <label class="block">
    <span class="label">Hiring in</span>
    <select class="field mt-1 w-44" value={location ?? 'custom'} onchange={(e) => setLocation(e.currentTarget.value)}>
      {#each LOCATIONS as l}<option value={l.id}>{l.label}</option>{/each}
      {#if location === null}<option value="custom" disabled>Custom</option>{/if}
    </select>
  </label>

  <fieldset>
    <legend class="label">Work style</legend>
    <div class="mt-1 flex flex-wrap gap-1.5">
      {#each WORKPLACE_OPTIONS as w (w.value)}
        <button type="button" class="chip" aria-pressed={profile.workplaces.includes(w.value)} onclick={() => toggleWorkplace(w.value)}>{w.label}</button>
      {/each}
    </div>
  </fieldset>

  <label class="block">
    <span class="label">Years leading teams</span>
    <select class="field mt-1 w-32" value={profile.leadershipYears} onchange={(e) => (profile.leadershipYears = Number(e.currentTarget.value))}>
      {#each years as y}<option value={y}>{y} {y === 1 ? 'year' : 'years'}</option>{/each}
    </select>
  </label>

  <label class="block">
    <span class="label">Pay floor</span>
    <select
      class="field mt-1 w-32"
      value={profile.minComp ?? ''}
      onchange={(e) => (profile.minComp = e.currentTarget.value === '' ? null : Number(e.currentTarget.value))}
    >
      <option value="">Any</option>
      {#each pays as p}<option value={p}>{formatPay(p, profile.currency)}+</option>{/each}
    </select>
  </label>

  <fieldset>
    <legend class="label">Level</legend>
    <div class="mt-1 flex flex-wrap gap-1.5">
      {#each LEVEL_GROUPS as g (g.label)}
        <button type="button" class="chip" aria-pressed={levelOn(g.levels)} onclick={() => toggleLevel(g.levels)}>{g.label}</button>
      {/each}
    </div>
  </fieldset>
</div>

{#if inPerson}
  <div class="mt-4 flex flex-wrap items-end gap-x-5 gap-y-2">
    <label class="block">
      <span class="label">Near (city or ZIP)</span>
      <input
        type="text"
        class="field mt-1 w-56"
        placeholder="02139, or Austin, TX"
        autocomplete="postal-code"
        bind:value={homeText}
        onchange={() => lookUp(homeText)}
        onkeydown={(e) => e.key === 'Enter' && lookUp(homeText)}
      />
    </label>
    <label class="block">
      <span class="label">Within</span>
      <select class="field mt-1 w-32" value={profile.maxMiles} onchange={(e) => (profile.maxMiles = Number(e.currentTarget.value))}>
        {#each miles as m}<option value={m}>{m} miles</option>{/each}
      </select>
    </label>
    <p class="pb-1.5 text-sm {homeError ? 'text-fail' : 'text-stone-500 dark:text-stone-400'}">
      {#if homeError}{homeError}{:else if profile.home}Hybrid and on-site offices measured from {profile.home.label}{:else}No location: hybrid and on-site offices aren't checked{/if}
    </p>
  </div>
{/if}

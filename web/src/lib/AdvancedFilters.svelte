<script lang="ts">
  import MultiSelect from '#lib/MultiSelect.svelte';
  import { DOMAINS, EXEC_STAGES, execStagesOf, FOCUS_LABELS, SPECIALTIES, STACKS, TRAVEL } from '#lib/presets.js';
  import { FOCUSES, type Profile } from '../../../src/profile.ts';

  let { profile = $bindable() }: { profile: Profile } = $props();

  const stages = $derived(execStagesOf(profile));
  function setStages(id: string) {
    const s = EXEC_STAGES.find((x) => x.id === id)!;
    profile.executiveStages = { pass: [...s.pass], stretch: [...s.stretch] };
  }
  const travels = $derived(
    TRAVEL.some((t) => t.value === profile.maxTravelPercent) ? TRAVEL : [...TRAVEL, { value: profile.maxTravelPercent, label: `Up to ${profile.maxTravelPercent}%` }],
  );
  const toggleFocus = (f: (typeof FOCUSES)[number]) =>
    (profile.rejectedFocus = profile.rejectedFocus.includes(f) ? profile.rejectedFocus.filter((x) => x !== f) : [...profile.rejectedFocus, f]);
</script>

{#snippet heading(title: string)}
  <h3 class="mb-3 text-xs font-semibold tracking-wide text-stone-500 uppercase dark:text-stone-400">{title}</h3>
{/snippet}

<div class="grid gap-x-8 gap-y-8 md:grid-cols-2">
  <section class="space-y-4">
    {@render heading('Your background')}
    <label class="flex items-center gap-2 text-sm">
      <input type="checkbox" bind:checked={profile.managesManagers} />
      I've managed managers
    </label>
    <MultiSelect bind:value={profile.knownStack} options={STACKS} other label="Stacks you've shipped" hint="A role built around another stack fails. None picked: don't check." placeholder="Search stacks, or type one" />
    <MultiSelect bind:value={profile.knownSpecialties} options={SPECIALTIES} label="Specialties" hint="A role requiring another deep specialty fails. None picked: don't check." placeholder="Search specialties" />
  </section>

  <div class="space-y-8">
    <section class="space-y-4">
      {@render heading('The role')}
      <div class="grid grid-cols-[1fr_9rem] gap-4">
        <label class="block">
          <span class="label">Head, VP, and CTO roles</span>
          <select class="field mt-1" value={stages ?? 'custom'} onchange={(e) => setStages(e.currentTarget.value)}>
            {#each EXEC_STAGES as s}<option value={s.id}>{s.label}</option>{/each}
            {#if stages === null}<option value="custom" disabled>Custom</option>{/if}
          </select>
        </label>
        <label class="block">
          <span class="label">Travel</span>
          <select class="field mt-1" value={profile.maxTravelPercent} onchange={(e) => (profile.maxTravelPercent = Number(e.currentTarget.value))}>
            {#each travels as t}<option value={t.value}>{t.label}</option>{/each}
          </select>
        </label>
      </div>
      <fieldset class="space-y-2">
        <legend class="label">Rule out</legend>
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" bind:checked={profile.softwareOnly} />
          Roles that aren't software engineering leadership
        </label>
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" bind:checked={profile.rejectCertifications} />
          Roles requiring a certification or license
        </label>
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" bind:checked={profile.rejectClearances} />
          Roles requiring a clearance or background investigation
        </label>
      </fieldset>
      <fieldset>
        <legend class="label">Rule out roles focused on</legend>
        <div class="mt-2 flex flex-wrap gap-1.5">
          {#each FOCUSES.filter((f) => f !== 'other' && f !== 'people_and_delivery') as f}
            <button type="button" class="chip" aria-pressed={profile.rejectedFocus.includes(f)} onclick={() => toggleFocus(f)}>{FOCUS_LABELS[f]}</button>
          {/each}
        </div>
      </fieldset>
    </section>

    <section class="space-y-4">
      {@render heading('Rank higher')}
      <MultiSelect bind:value={profile.niches} options={DOMAINS} other label="Product domains" placeholder="Search domains, or type one" />
      <label class="flex items-center gap-2 text-sm">
        <input type="checkbox" bind:checked={profile.nicheAiOnly} />
        Only when the product is AI
      </label>
    </section>
  </div>
</div>

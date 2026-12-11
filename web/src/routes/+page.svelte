<script lang="ts">
  import { page } from '$app/state';
  import AdvancedFilters from '#lib/AdvancedFilters.svelte';
  import { plural, shortDate } from '#lib/format.js';
  import { loadMarks, saveMarks, type Mark } from '#lib/marks.js';
  import { advancedCount } from '#lib/presets.js';
  import QuickFilters from '#lib/QuickFilters.svelte';
  import RoleCard from '#lib/RoleCard.svelte';
  import { defaults, loadSettings, saveSettings } from '#lib/settings.js';
  import type { ScreenedItem } from '#lib/types.js';
  import { onMount } from 'svelte';
  import { groupRoles, inCountries, type RoleGroup } from '../../../src/group.ts';
  import { screen } from '../../../src/screen.ts';

  let { data } = $props();

  type Role = RoleGroup<ScreenedItem>;
  // The verdict tabs leave out roles the reader hid. Starred roles stay in their verdict's tab, at the top.
  const TABS: { verdict: string; label: string; blurb: string; holds: (r: Role, mark: Mark | undefined) => boolean }[] = [
    { verdict: 'pass', label: 'Pass', blurb: 'Every requirement the posting states fits your filters.', holds: (r, m) => r.lead.verdict === 'pass' && m !== 'hide' },
    { verdict: 'stretch', label: 'Stretch', blurb: 'Close, or resting on a quote to check by hand.', holds: (r, m) => r.lead.verdict === 'stretch' && m !== 'hide' },
    { verdict: 'fail', label: 'Fail', blurb: 'At least one stated requirement rules it out, with the quote that says so.', holds: (r, m) => r.lead.verdict === 'fail' && m !== 'hide' },
    { verdict: 'hidden', label: 'Hidden', blurb: 'Roles you hid. They stay hidden as the company posts them in more places. Saved in this browser only.', holds: (_, m) => m === 'hide' },
  ];

  // The tab lives in the URL (?verdict=stretch), so a view can be linked to and survives a reload.
  const tab = $derived(TABS.find((t) => t.verdict === page.url.searchParams.get('verdict')) ?? TABS[0]);
  let query = $state('');
  let newOnly = $state(false);
  let moreOpen = $state(false);

  // Filters live in this browser: defaults on the server render, the saved settings once the page loads.
  let profile = $state(defaults());
  let loaded = $state(false);
  const moreCount = $derived(advancedCount(profile, defaults()));
  // Stars and hides, by role, also kept in this browser (src/lib/marks.ts).
  let marks: Record<string, Mark> = $state({});
  onMount(() => {
    profile = loadSettings();
    marks = loadMarks();
    loaded = true;
  });
  $effect(() => {
    if (loaded) saveSettings($state.snapshot(profile));
  });
  $effect(() => {
    if (loaded) saveMarks($state.snapshot(marks));
  });
  /** Sets a role's mark, or clears it with null. */
  const setMark = (key: string, mark: Mark | null) => {
    if (mark) marks[key] = mark;
    else delete marks[key];
  };

  const items = $derived(data.configured ? data.items : []);
  const today = $derived(data.configured ? data.today : '');
  const verifiedSets = $derived(items.map((i) => new Set(i.verified)));
  const screened: ScreenedItem[] = $derived.by(() => {
    const now = new Date();
    return items
      .map((item, n) => ({ ...item, ...screen(item.extraction, item, profile, (q) => q !== null && verifiedSets[n].has(q), now) }))
      .sort((a, b) => b.score - a.score || b.firstSeen.localeCompare(a.firstSeen));
  });
  // One row per role: a title posted once per city is one row listing its locations (src/group.ts). A row sits in the
  // tab of its best-fitting posting; between equal verdicts, a posting in the reader's countries leads.
  const roles = $derived(groupRoles(screened, (i) => inCountries(i, profile.countries)));
  const count = (t: (typeof TABS)[number]) => roles.filter((r) => t.holds(r, marks[r.key])).length;
  // Hidden is a view, not a tab: rarely opened, so it's a link beside the search once something is hidden.
  const hiddenTab = TABS.find((t) => t.verdict === 'hidden')!;
  const navTabs = TABS.filter((t) => t !== hiddenTab);
  const hiddenCount = $derived(count(hiddenTab));
  const newToday = $derived(roles.filter((r) => r.firstSeen === today).length);
  const shown = $derived.by(() => {
    const q = query.trim().toLowerCase();
    const starred = (r: Role) => (marks[r.key] === 'star' ? 0 : 1);
    return roles
      .filter(
        (r) =>
          tab.holds(r, marks[r.key]) &&
          (!newOnly || r.firstSeen === today) &&
          [r.lead, ...r.others].some((i) => `${i.title} ${i.company} ${i.location}`.toLowerCase().includes(q)),
      )
      .sort((a, b) => starred(a) - starred(b)); // stable: the verdict order holds within starred and the rest
  });
</script>

<header class="mb-8">
  <h1 class="text-3xl font-bold tracking-tight">Engineering Leadership Board</h1>
  <p class="mt-1 text-stone-500 dark:text-stone-400">
    Engineering leadership roles, remote first, screened on what the posting requires, not just the title.
    {#if data.configured && data.checked}
      Checked {shortDate(data.checked)}: {plural(roles.length, 'open role')}, {newToday} new today.
    {/if}
  </p>
</header>

{#if !data.configured}
  <p class="py-10 text-center text-stone-500 dark:text-stone-400">
    No database configured. Set <code>DATABASE_URL</code> in the repo's <code>.env</code>, then run the pipeline
    (<code>bun src/run.ts</code>) to fill the board.
  </p>
{:else}
  <section class="mb-6 rounded-xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
    <QuickFilters bind:profile />
    <div class="mt-4 flex items-center justify-between border-t border-stone-200 pt-3 text-sm dark:border-stone-800">
      <button
        type="button"
        class="font-medium text-blue-700 hover:underline dark:text-blue-400"
        aria-expanded={moreOpen}
        onclick={() => (moreOpen = !moreOpen)}
      >
        {moreOpen ? 'Fewer filters' : 'More filters'}{moreCount ? ` (${moreCount} set)` : ''}
      </button>
      <span class="flex items-center gap-4 text-stone-500 dark:text-stone-400">
        <span class="hidden sm:inline">Saved in this browser only</span>
        <button type="button" class="hover:underline" onclick={() => (profile = defaults())}>Reset</button>
      </span>
    </div>
    {#if moreOpen}
      <div class="mt-5">
        <AdvancedFilters bind:profile />
      </div>
    {/if}
  </section>

  <div>
      <nav class="mb-3 flex overflow-x-auto overflow-y-hidden border-b border-stone-200 sm:gap-1 dark:border-stone-800">
        {#each navTabs as t}
          {@const active = t.verdict === tab.verdict}
          <a
            href="?verdict={t.verdict}"
            data-sveltekit-reset="false"
            aria-current={active ? 'page' : undefined}
            aria-label="{t.label} ({count(t)})"
            class="-mb-px border-b-2 px-2 py-2 text-sm whitespace-nowrap sm:px-3 sm:text-base {active
              ? 'border-stone-900 font-semibold text-stone-900 dark:border-stone-100 dark:text-stone-100'
              : 'border-transparent text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100'}"
          >
            {t.label}<span class="ml-1 rounded-full bg-stone-200 px-1.5 py-px text-xs sm:ml-1.5 sm:px-2 dark:bg-stone-800"
              >{count(t)}</span
            >
          </a>
        {/each}
      </nav>

      <div class="mb-4 flex flex-wrap items-center justify-between gap-4">
        <p class="text-sm text-stone-500 dark:text-stone-400">{tab.blurb}</p>
        <div class="flex w-full items-center gap-3 text-sm sm:w-auto">
          {#if hiddenCount || tab === hiddenTab}
            <a
              href={tab === hiddenTab ? '?verdict=pass' : '?verdict=hidden'}
              data-sveltekit-reset="false"
              class="whitespace-nowrap text-stone-500 hover:text-stone-900 hover:underline dark:text-stone-400 dark:hover:text-stone-100"
              >{tab === hiddenTab ? 'Back to Pass' : `Hidden (${hiddenCount})`}</a
            >
          {/if}
          <label class="flex items-center gap-2 whitespace-nowrap"><input type="checkbox" bind:checked={newOnly} /> New today</label>
          <input type="search" class="field sm:w-56" bind:value={query} placeholder="Search title, company, location" aria-label="Search" />
        </div>
      </div>

      <div class="space-y-2.5">
        {#each shown as group (group.key)}
          <RoleCard
            role={group.lead}
            others={group.others}
            firstSeen={group.firstSeen}
            {today}
            mark={marks[group.key]}
            onmark={(m) => setMark(group.key, m)}
          />
        {:else}
          <p class="py-10 text-center text-stone-500 dark:text-stone-400">
            {items.length
              ? tab.verdict === 'hidden'
                ? 'No hidden roles.'
                : 'No roles match.'
              : 'No roles yet. Run the pipeline to fill the board.'}
          </p>
        {/each}
      </div>
  </div>
{/if}

<footer class="mt-12 border-t border-stone-200 pt-4 text-[13px] text-stone-500 dark:border-stone-800 dark:text-stone-400">
  Every listing links to the employer's own posting, re-checked daily. Confirm details there before applying. Each
  reason shows the sentence it came from; a quote not found in the posting is flagged. Your filters stay in this
  browser. Company list includes the
  <a class="underline" href="https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data">LastRound AI ATS directory</a> (CC BY
  4.0). City locations from <a class="underline" href="https://www.geonames.org/">GeoNames</a> (CC BY 4.0). Inspired by
  <a class="underline" href="https://jobs.soundherald.com/">SoundHerald's VP Talent Board</a>.
  {#if data.credit}Built by <a class="underline" href={data.credit.url}>{data.credit.name}</a>.{/if}
</footer>

<script lang="ts">
  import { plural, shortDate } from '#lib/format.js';
  import type { Mark } from '#lib/marks.js';
  import type { Reason, ScreenedItem } from '#lib/types.js';

  // `role` is the best-fitting posting of a role; `others` are the same role's postings in other locations (src/group.ts).
  let {
    role,
    others = [],
    firstSeen = role.firstSeen,
    today,
    mark,
    onmark,
  }: {
    role: ScreenedItem;
    others?: ScreenedItem[];
    firstSeen?: string;
    today: string;
    /** The reader's star or hide on this role, kept in their browser. */
    mark?: Mark;
    onmark?: (mark: Mark | null) => void;
  } = $props();

  const MARK: Record<Reason['outcome'], string> = { pass: '✓', stretch: '~', fail: '✗', info: '•' };
  const TONE: Record<Reason['outcome'], string> = {
    pass: 'text-pass',
    stretch: 'text-stretch',
    fail: 'text-fail',
    info: 'text-stone-400',
  };

  // The reasons that decided the verdict, shown without expanding the card.
  const headline = $derived(
    role.reasons
      .filter((r) => r.outcome === role.verdict)
      .slice(0, 3)
      .map((r) => r.note)
      .join('; '),
  );
  // Labels worth seeing at a glance (hybrid, contract, a clearance required); the posted date already shows.
  const notes = $derived(role.reasons.filter((r) => r.outcome === 'info' && r.rule !== 'age').map((r) => r.note));
  const isNew = $derived(firstSeen === today);
  const meta = $derived([role.company, role.location, role.comp].filter(Boolean));
</script>

<article class="rounded-xl border border-stone-200 bg-white px-5 py-4 dark:border-stone-800 dark:bg-stone-900">
  <div class="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4">
    <div>
      <a
        class="text-base font-semibold text-stone-900 hover:text-blue-700 hover:underline dark:text-stone-100 dark:hover:text-blue-400"
        href={role.url}
        target="_blank"
        rel="noopener">{role.title}</a
      >
      {#if isNew}
        <span class="ml-2 rounded bg-blue-700 px-1.5 py-0.5 align-[2px] text-[11px] font-semibold text-white dark:bg-blue-400 dark:text-stone-950"
          >New today</span
        >
      {/if}
      <div class="text-sm text-stone-500 dark:text-stone-400">
        {#each meta as m, i}{#if i}<span class="mx-1.5">·</span>{/if}{m}{/each}
      </div>
      {#if others.length}
        <details class="mt-1 text-sm">
          <summary class="cursor-pointer text-stone-500 dark:text-stone-400">+{plural(others.length, 'more location')}</summary>
          <ul class="mt-1.5 space-y-1">
            {#each others as o (o.id)}
              <li class="flex gap-2">
                <span class="w-3.5 flex-none text-center font-bold {TONE[o.verdict]}" title={o.verdict}>{MARK[o.verdict]}</span>
                <span
                  ><a class="hover:text-blue-700 hover:underline dark:hover:text-blue-400" href={o.url} target="_blank" rel="noopener"
                    >{o.location}</a
                  >{#if o.comp && o.comp !== role.comp}<span class="text-stone-500 dark:text-stone-400"> · {o.comp}</span>{/if}</span
                >
              </li>
            {/each}
          </ul>
        </details>
      {/if}
    </div>
    <div class="flex flex-row-reverse items-start justify-end gap-3 sm:flex-col sm:items-end sm:gap-1">
      {#if onmark}
        <div class="flex gap-1 text-[13px]">
          <button
            type="button"
            class="rounded border px-2 py-0.5 {mark === 'star'
              ? 'border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-500 dark:bg-amber-950 dark:text-amber-300'
              : 'border-stone-200 text-stone-500 hover:text-stone-900 dark:border-stone-700 dark:text-stone-400 dark:hover:text-stone-100'}"
            aria-pressed={mark === 'star'}
            title={mark === 'star' ? 'Remove the star' : 'Star this role to keep it at the top of its tab'}
            onclick={() => onmark(mark === 'star' ? null : 'star')}>{mark === 'star' ? '★ Starred' : '☆ Star'}</button
          >
          <button
            type="button"
            class="rounded border border-stone-200 px-2 py-0.5 text-stone-500 hover:text-stone-900 dark:border-stone-700 dark:text-stone-400 dark:hover:text-stone-100"
            aria-pressed={mark === 'hide'}
            title={mark === 'hide' ? 'Show this role in its tab again' : 'Hide this role from the Pass, Stretch, and Fail tabs'}
            onclick={() => onmark(mark === 'hide' ? null : 'hide')}>{mark === 'hide' ? 'Unhide' : 'Hide'}</button
          >
        </div>
      {/if}
      <div class="text-[13px] whitespace-nowrap text-stone-500 sm:text-right dark:text-stone-400">
        Confirmed {shortDate(role.lastSeen)}{#if role.postedAt}<br />Posted {shortDate(role.postedAt)}{/if}
      </div>
    </div>
  </div>

  {#if headline}<p class="mt-2 text-sm {TONE[role.verdict]}">{headline}</p>{/if}
  {#if notes.length}
    <div class="mt-2 flex flex-wrap gap-1.5">
      {#each notes as n}<span class="rounded bg-stone-100 px-1.5 py-0.5 text-xs text-stone-600 dark:bg-stone-800 dark:text-stone-300">{n}</span>{/each}
    </div>
  {/if}

  <details class="mt-2 text-sm">
    <summary class="cursor-pointer text-stone-500 dark:text-stone-400">Why {role.verdict} ({plural(role.reasons.length, 'reason')})</summary>
    <ul class="mt-2 space-y-2">
      {#each role.reasons as r}
        <li class="flex gap-2">
          <span class="w-3.5 flex-none text-center font-bold {TONE[r.outcome]}">{MARK[r.outcome]}</span>
          <div>
            <b>{r.rule}</b>: {r.note}
            {#if r.quote}
              <blockquote class="mt-1 border-l-2 border-stone-200 pl-2.5 text-stone-500 dark:border-stone-700 dark:text-stone-400">
                “{r.quote}”
                {#if !r.verified}<em class="ml-1 font-semibold text-stretch not-italic">quote not found in posting</em>{/if}
              </blockquote>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  </details>
</article>

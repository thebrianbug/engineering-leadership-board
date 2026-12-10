<script lang="ts">
  import type { Choice } from '#lib/presets.js';

  /**
   * A searchable multi-select: picks show as removable tokens, typing filters the options, and with `other` any
   * typed term can be added. `value` holds match terms: a choice adds all of its terms (e.g. "New York" adds "nyc").
   */
  let {
    value = $bindable(),
    options,
    label,
    hint = '',
    other = false,
    placeholder = 'Search or pick',
  }: { value: string[]; options: Choice[]; label: string; hint?: string; other?: boolean; placeholder?: string } = $props();

  const id = $props.id();
  let query = $state('');
  let open = $state(false);
  let active = $state(0);
  let input: HTMLInputElement;

  const lower = (xs: string[]) => xs.map((x) => x.toLowerCase());
  const chosen = $derived(lower(value));
  const isOn = (c: Choice) => c.terms.every((t) => chosen.includes(t));
  const presetTerms = $derived(new Set(options.flatMap((c) => c.terms)));

  /** Picked choices, then terms typed by hand, in the order picked. */
  const tokens = $derived([
    ...options.filter(isOn).map((c) => ({ label: c.label, terms: c.terms })),
    ...value.filter((v) => !presetTerms.has(v.toLowerCase())).map((v) => ({ label: v, terms: [v.toLowerCase()] })),
  ]);

  const q = $derived(query.trim().toLowerCase());
  const matches = $derived(q ? options.filter((c) => c.label.toLowerCase().includes(q) || c.terms.some((t) => t.includes(q))) : options);
  const canAdd = $derived(other && q !== '' && !options.some((c) => c.label.toLowerCase() === q) && !chosen.includes(q));
  /** The rows of the open list: matching options, then "Add …". */
  const rows = $derived([...matches.map((c) => ({ kind: 'choice' as const, c })), ...(canAdd ? [{ kind: 'add' as const, c: null }] : [])]);

  function toggle(c: Choice) {
    value = isOn(c) ? value.filter((v) => !c.terms.includes(v.toLowerCase())) : [...value, ...c.terms.filter((t) => !chosen.includes(t))];
  }
  function remove(terms: string[]) {
    value = value.filter((v) => !terms.includes(v.toLowerCase()));
  }
  function addTyped() {
    value = [...value, query.trim()];
    query = '';
  }
  function pick(n: number) {
    const row = rows[n];
    if (!row) return;
    if (row.kind === 'add') addTyped();
    else {
      toggle(row.c);
      query = '';
    }
    input.focus();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      open = true;
      const step = e.key === 'ArrowDown' ? 1 : rows.length - 1;
      active = rows.length ? (active + step) % rows.length : 0;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (open && rows.length) pick(active);
      else if (canAdd) addTyped();
    } else if (e.key === 'Escape') {
      open = false;
    } else if (e.key === 'Backspace' && query === '' && tokens.length) {
      remove(tokens[tokens.length - 1].terms);
    }
  }

  // Keep the highlighted row in range as the list narrows.
  $effect(() => {
    if (active >= rows.length) active = 0;
  });
</script>

<div
  class="relative"
  onfocusout={(e) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) open = false;
  }}
>
  <label class="label" for="{id}-input">{label}</label>
  {#if hint}<p class="text-xs text-stone-500 dark:text-stone-400">{hint}</p>{/if}

  <div
    class="mt-1.5 flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-stone-300 bg-white px-1.5 py-1 focus-within:border-blue-600 dark:border-stone-700 dark:bg-stone-900 dark:focus-within:border-blue-400"
  >
    {#each tokens as t (t.label)}
      <span class="flex items-center gap-1 rounded bg-stone-200 py-0.5 pr-1 pl-2 text-sm text-stone-800 dark:bg-stone-700 dark:text-stone-100">
        {t.label}
        <button
          type="button"
          class="rounded px-1 text-stone-500 hover:bg-stone-300 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-600 dark:hover:text-white"
          aria-label="Remove {t.label}"
          onclick={() => remove(t.terms)}>×</button
        >
      </span>
    {/each}
    <input
      bind:this={input}
      id="{id}-input"
      type="text"
      class="min-w-24 flex-1 bg-transparent px-1 py-0.5 text-sm text-stone-900 outline-none placeholder:text-stone-400 dark:text-stone-100"
      placeholder={tokens.length ? '' : placeholder}
      role="combobox"
      aria-expanded={open}
      aria-controls="{id}-list"
      aria-autocomplete="list"
      aria-activedescendant={open && rows.length ? `${id}-opt-${active}` : undefined}
      autocomplete="off"
      bind:value={query}
      onfocus={() => (open = true)}
      onclick={() => (open = true)}
      oninput={() => {
        open = true;
        active = 0;
      }}
      {onkeydown}
    />
  </div>

  {#if open && rows.length}
    <ul
      id="{id}-list"
      role="listbox"
      aria-multiselectable="true"
      class="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border border-stone-200 bg-white py-1 shadow-lg dark:border-stone-700 dark:bg-stone-900"
    >
      {#each rows as row, n (row.kind === 'add' ? '\u0000add' : row.c.label)}
        <!-- svelte-ignore a11y_click_events_have_key_events (the combobox input handles the keyboard: arrows, Enter, Escape) -->
        <li
          id="{id}-opt-{n}"
          role="option"
          aria-selected={row.kind === 'choice' && isOn(row.c)}
          tabindex="-1"
          class="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm {n === active ? 'bg-stone-100 dark:bg-stone-800' : ''}"
          onmousedown={(e) => e.preventDefault()}
          onclick={() => pick(n)}
          onmouseenter={() => (active = n)}
        >
          {#if row.kind === 'add'}
            <span class="w-4"></span><span>Add “{query.trim()}”</span>
          {:else}
            <span class="w-4 text-blue-700 dark:text-blue-400">{isOn(row.c) ? '✓' : ''}</span><span>{row.c.label}</span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

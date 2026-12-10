<script lang="ts">
  import '../app.css';

  let { children } = $props();
</script>

<svelte:head>
  <title>Engineering Leadership Board</title>
  <meta name="description" content="Engineering leadership roles, remote first, screened on what the posting requires." />
</svelte:head>

<div class="min-h-screen bg-stone-50 text-[15px] text-stone-900 dark:bg-stone-950 dark:text-stone-100">
  <main class="mx-auto max-w-4xl px-5 pt-10 pb-16">
    {@render children()}
  </main>
</div>

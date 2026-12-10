import adapter from '@sveltejs/adapter-auto';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    tailwindcss(),
    sveltekit({
      adapter: adapter(),
      // One .env for the whole repo: DATABASE_URL lives in the root .env the pipeline reads.
      // SvelteKit reads env files from env.dir, not Vite's envDir.
      env: { dir: '..' },
    }),
  ],
  // The board runs the pipeline's screen (../src) in the browser. Its zod comes from this package, so the board
  // builds without the root install.
  server: { fs: { allow: ['..'] } },
  resolve: { dedupe: ['zod'] },
});

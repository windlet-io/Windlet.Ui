import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			preprocess: vitePreprocess(),
			compilerOptions: {
				runes: true
			},
			adapter: adapter({ out: 'build' })
		})
	],
	server: {
		host: 'localhost',
		port: 5199,
		strictPort: true
	},
	preview: {
		port: 5199
	},
	test: {
		include: ['src/**/*.test.ts'],
		environment: 'node'
	}
});

import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [sveltekit()],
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

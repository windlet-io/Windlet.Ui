<script lang="ts">
	import { providerName, type DirectoryIntent, type DirectoryProvider } from '#lib/directory.js';
	import { OwnFetchError, postOwn } from '#lib/fetchOwn.js';

	interface Props {
		provider: DirectoryProvider;
		intent: DirectoryIntent;
		workspace?: string;
		returnTo?: string;
		label?: string;
	}

	let { provider, intent, workspace, returnTo, label = `Sign in with ${providerName(provider)}` }: Props = $props();

	let leaving = $state(false);
	let error = $state('');

	async function start() {
		leaving = true;
		error = '';
		try {
			const { url } = await postOwn<{ url: string }>('/signin', { provider, intent, workspace, returnTo });
			window.location.href = url;
		} catch (err) {
			error = err instanceof OwnFetchError ? err.message : 'The sign-in could not be started. Try again in a moment.';
			leaving = false;
		}
	}
</script>

<svelte:window onpageshow={(e) => e.persisted && (leaving = false)} />

<div class="directory">
	<button type="button" class="btn-secondary" disabled={leaving} onclick={start}>
		{#if provider === 'google'}
			<svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
				<path fill="#ea4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9A24 24 0 0 0 2.6 13.2l8 6.2A14.3 14.3 0 0 1 24 9.5z" />
				<path fill="#4285f4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9a11 11 0 0 1-4.8 7.2l7.7 6A23.200 23.200 0 0 0 47 24.600z" />
				<path fill="#fbbc05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600z" />
				<path fill="#34a853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200A24 24 0 0 0 24 48z" />
			</svg>
		{:else}
			<svg width="16" height="16" viewBox="0 0 21 21" aria-hidden="true">
				<rect x="0" y="0" width="10" height="10" fill="#f25022" /><rect x="11" y="0" width="10" height="10" fill="#7fba00" />
				<rect x="0" y="11" width="10" height="10" fill="#00a4ef" /><rect x="11" y="11" width="10" height="10" fill="#ffb900" />
			</svg>
		{/if}
		{label}
	</button>
	{#if error}<p role="alert">{error}</p>{/if}
</div>

<style>
	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		width: 100%;
	}

	p {
		margin: 6px 0 0;
		font-size: 0.8rem;
		color: var(--color-danger);
	}
</style>

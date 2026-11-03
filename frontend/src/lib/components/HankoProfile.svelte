<script lang="ts">
	import './hanko-style.css';
	import { onMount } from 'svelte';
	import { register } from '@teamhanko/hanko-elements';
	import { HANKO_API_URL } from '#lib/config.js';

	// Hanko's profile is a headline and a paragraph for each method, all siblings in a part no ::part reaches, so its columns go
	// in its own shadow root: filled down, two methods or three to a column as the width allows, so one opened stays where it is.
	const COLUMNS = `
		:host {
			display: block;
			container-type: inline-size;
		}
		.hanko_accordion .hanko_accordionItem .hanko_label {
			height: auto;
			min-height: var(--item-height);
			padding: 0 0.5rem;
		}
		.hanko_accordion .hanko_accordionItem .hanko_label.hanko_dropdown {
			padding-left: 0;
		}
		.hanko_accordion .hanko_accordionItem .hanko_label .hanko_labelText {
			white-space: normal;
			overflow-wrap: anywhere;
		}
		@container (min-width: 620px) {
			.hanko_content {
				display: grid;
				grid-auto-flow: column;
				grid-template-columns: repeat(2, minmax(0, 1fr));
				grid-template-rows: repeat(6, auto);
				grid-auto-columns: minmax(0, 1fr);
				column-gap: 32px;
				align-content: start;
			}
			.hanko_content > .hanko_headline {
				align-self: end;
			}
			.hanko_content:has(> .hanko_errorBox:not([hidden])) {
				grid-template-rows: auto repeat(6, auto);
			}
			.hanko_errorBox {
				grid-column: 1 / -1;
				grid-row: 1;
			}
		}
		@container (min-width: 960px) {
			.hanko_content {
				grid-template-columns: repeat(3, minmax(0, 1fr));
				grid-template-rows: repeat(4, auto);
			}
			.hanko_content:has(> .hanko_errorBox:not([hidden])) {
				grid-template-rows: auto repeat(4, auto);
			}
		}
	`;

	let configured = $state(true);
	let profile = $state<HTMLElement>();

	function layOut() {
		const root = profile?.shadowRoot;
		if (!root) return;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(COLUMNS);
		root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
	}

	onMount(() => {
		if (!HANKO_API_URL) {
			configured = false;
			return;
		}
		register(HANKO_API_URL)
			.then(layOut)
			.catch((err) => {
				console.error('Failed to initialise Hanko elements:', err);
				configured = false;
			});
	});
</script>

{#if configured}
	<hanko-profile bind:this={profile}></hanko-profile>
{:else}
	<p class="muted">Passkeys and email addresses are managed here once Windlet's Hanko project exists.</p>
{/if}

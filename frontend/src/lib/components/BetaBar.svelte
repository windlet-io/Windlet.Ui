<script lang="ts">
	import { BETA_LABEL } from '#lib/config.js';
</script>

<div class="beta-bar">{BETA_LABEL}</div>

<style>
	.beta-bar {
		position: fixed;
		bottom: 0;
		left: 0;
		right: 0;
		z-index: 9999;
		height: calc(22px + env(safe-area-inset-bottom));
		padding-bottom: env(safe-area-inset-bottom);
		line-height: 22px;
		background: var(--color-accent);
		color: var(--color-accent-contrast);
		text-align: center;
		font-size: 0.7rem;
		font-weight: 700;
		letter-spacing: 0.15em;
		text-transform: uppercase;
		pointer-events: none;
		box-sizing: border-box;
	}
</style>

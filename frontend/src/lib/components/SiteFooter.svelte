<script lang="ts">
	import { BRAND, COMPANY } from '#lib/config.js';

	const year = new Date().getFullYear();
</script>

<footer class="site-footer">
	<div class="cols">
		<nav aria-labelledby="footer-use">
			<span class="slate" id="footer-use">Use</span>
			<ul>
				<li><a href="/#connect">Connect your agent</a></li>
				<li><a href="/docs/connect-a-machine">Connect a machine</a></li>
				<li><a href="/docs/train-a-small-gpt">Train a small GPT</a></li>
			</ul>
		</nav>
		<nav aria-labelledby="footer-learn">
			<span class="slate" id="footer-learn">Learn</span>
			<ul>
				<li><a href="/docs">Docs</a></li>
				<li><a href="https://behavioralstate.io" target="_blank" rel="noopener noreferrer">The BEST protocol</a></li>
				<li><a href="https://github.com/behavioralstate/best-cli" target="_blank" rel="noopener noreferrer">best, the command line</a></li>
				<li><a href="/security">Security</a></li>
			</ul>
		</nav>
		<nav aria-labelledby="footer-legal">
			<span class="slate" id="footer-legal">Legal</span>
			<ul>
				<li><a href="/terms">Terms of Service</a></li>
				<li><a href="/privacy">Privacy Notice</a></li>
				<li><a href="/cookies">Cookie Policy</a></li>
			</ul>
		</nav>
	</div>
	<p class="credit">© {year} {COMPANY.name}. {BRAND} is a trading name of {COMPANY.name}, registered in England & Wales.</p>
</footer>

<style>
	.site-footer {
		padding: 24px 16px calc(28px + var(--beta-bar-height, 0px));
		border-top: 1px solid var(--color-border);
		background: var(--color-bg-secondary);
		color: var(--color-text-med);
		font-size: 0.85rem;
	}

	.cols {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 20px;
		max-width: 1200px;
		margin: 0 auto;
	}

	.slate {
		display: block;
		margin-bottom: 8px;
		font-family: var(--font-mono);
		font-size: 0.7rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--color-text-lo);
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		color: var(--color-text-med);
		text-decoration: none;
	}

	a:hover,
	a:focus-visible {
		color: var(--color-accent);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.credit {
		max-width: 1200px;
		margin: 24px auto 0;
		font-size: 0.75rem;
		color: var(--color-text-lo);
	}

	@media (min-width: 640px) {
		.cols {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	@media (min-width: 769px) {
		.site-footer {
			padding-left: 24px;
			padding-right: 24px;
		}
	}
</style>

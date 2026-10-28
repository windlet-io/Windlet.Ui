<script lang="ts">
	import type { NodeKeyIssued } from '#lib/apiTypes.js';
	import { NODE_ENV_EDIT, NODE_INSTALL_COMMAND, NODE_LOG, NODE_START, nodeEnvFile } from '#lib/nodeInstall.js';
	import CopyLine from './CopyLine.svelte';

	let { issued }: { issued: NodeKeyIssued } = $props();
</script>

<section class="install" aria-label="Install {issued.node}">
	<p class="needs">On the node's machine: Linux on x86_64, its NVIDIA driver, and Docker with the NVIDIA Container Toolkit as its <code>nvidia</code> runtime.</p>
	<ol class="steps">
		<li>
			<p>Install the node, as root:</p>
			<CopyLine text={NODE_INSTALL_COMMAND} />
		</li>
		<li>
			<p>Give it its settings, this key among them: open the file with</p>
			<CopyLine text={NODE_ENV_EDIT} />
			<p>and put this in it:</p>
			<CopyLine text={nodeEnvFile(issued)} label="Copy settings" block />
		</li>
		<li>
			<p>Start it, and read its log:</p>
			<CopyLine text={NODE_START} />
			<CopyLine text={NODE_LOG} />
		</li>
	</ol>
	<p class="needs">To upgrade it later, run the install command again when it is not rented.</p>
</section>

<style>
	.install {
		display: flex;
		flex-direction: column;
		gap: 10px;
		min-width: 0;
	}

	.needs,
	.steps p {
		margin: 0;
		font-size: 0.85rem;
		line-height: 1.5;
		color: var(--color-text-med);
	}

	.steps {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin: 0;
		padding-left: 20px;
		min-width: 0;
	}

	.steps li {
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
		font-size: 0.85rem;
		color: var(--color-text-med);
	}
</style>

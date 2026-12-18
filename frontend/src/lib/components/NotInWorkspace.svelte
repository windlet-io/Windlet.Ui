<script lang="ts">
	import { accountHref } from '#lib/navItems.js';
	import Notice from './Notice.svelte';

	let { home }: { home: string } = $props();
</script>

<Notice
	title="This workspace is not open to you"
	text="It was closed, you were taken out of it, or you were never invited. Your own account and the workspaces you are in are as you left them."
>
	<a class="btn-primary" href={accountHref(home)}>Your account</a>
	<a class="btn-secondary" href={accountHref(home, 'workspaces')}>Your workspaces</a>
</Notice>

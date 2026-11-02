<script lang="ts">
	import PublicNotice from '#lib/components/PublicNotice.svelte';
	import { BRAND, COMPANY, LEGAL_UPDATED } from '#lib/config.js';

	const sections = [
		{
			title: 'What a cookie is',
			text: 'A cookie is a small file a site stores in your browser and reads back on your next request. Browser storage is the same idea, kept by the browser for the site and never sent with a request.'
		},
		{
			title: 'The one cookie we set',
			text: `hanko: your sign-in session, set when you sign in through our authentication provider and sent with your requests so the site knows it is you. It is strictly necessary: without it you cannot sign in. It ends when your session does, or when you sign out. ${BRAND} sets no other cookie, and no advertising, analytics or tracking cookie of anyone's.`
		},
		{
			title: 'What the browser keeps for you',
			text: 'windlet-theme: whether you chose the light or the dark theme. windlet-choice:…: the choices you make on a page, such as showing the menu as bins or as a table, a card folded away, or a description shown. windlet-console-place: where the Console sits. These stay in your browser, are never sent to us, and the site works without them. If you open the Console: windlet-console-open and windlet-console-conversation keep it open and hold its conversation for this tab, gone when the tab closes; the conversation is sent with each turn, as the Privacy Notice says.'
		},
		{
			title: 'Managing them',
			text: 'Your browser\'s settings let you see and delete cookies and site storage. Deleting the session cookie signs you out; deleting the rest puts the pages back to their defaults. Because we set only what the site needs, we ask for no consent, and there is no banner to answer.'
		},
		{
			title: 'Changes and contact',
			text: `If we ever set another cookie, this page says so first, with the date at the top. Questions: ${COMPANY.support}.`
		}
	];
</script>

<PublicNotice title="Cookie Policy" updated={LEGAL_UPDATED}>
	{#each sections as s (s.title)}
		<h2>{s.title}</h2>
		<p>{s.text}</p>
	{/each}
</PublicNotice>

<script lang="ts">
	import CookieChoice from '#lib/components/CookieChoice.svelte';
	import PublicNotice from '#lib/components/PublicNotice.svelte';
	import { BRAND, COMPANY, PRIVACY_UPDATED } from '#lib/config.js';

	const sections = [
		{
			title: 'What a cookie is',
			text: 'A cookie is a small file a site stores in your browser and reads back on your next request. Browser storage is the same idea, kept by the browser for the site and never sent with a request.'
		},
		{
			title: 'The cookies the site needs',
			text: `hanko: your sign-in session, set when you sign in through our authentication provider and sent with your requests so the site knows it is you. It ends when your session does, or when you sign out. windlet-session: the same, when you sign in with your company's Microsoft or Google account; it lasts 12 hours at most. windlet-signin and windlet-signin-refused: kept for minutes while such a sign-in goes to your company and back. windlet_consent: your answer to the cookie notice, accepted or rejected, kept for a year so we do not ask again. All are strictly necessary, so they need no consent.`
		},
		{
			title: 'Advertising and analytics cookies, only with your OK',
			text: `When you accept, the site loads Google Tag Manager, and through it the Google Ads tag and Google Analytics. Google then sets its own cookies (their names start with _gcl and _ga). Google Analytics counts visits: which page you open, by its kind and never with the ids in its address (an account, a node or an order), your browser's country and device type, and where you came from; we read only totals, never a person. The _gcl cookies are there so that when you came from one of our ads, Google Ads can tell us that the click led to a new account. When you create an account, the tag also sends Google your email address, which the tag scrambles with a one-way hash before it leaves your browser, so the sign-up can be matched to the ad click (Google calls this enhanced conversions). Nothing else about your account, your jobs or your machines is sent, and Google keeps the analytics data two months. Until you accept, none of this loads: if you reject or close the notice, ${BRAND} sets no advertising or analytics cookie of anyone's.`
		},
		{
			title: 'What the browser keeps for you',
			text: 'windlet-theme: whether you chose the light or the dark theme. windlet-choice:…: the choices you make on a page, such as showing the menu as bins or as a table, a card folded away, or a description shown. windlet-console-place: where the Console sits. windlet_consent: a copy of your cookie answer, for when the browser refuses cookies. windlet-signed-up: kept for this tab between creating an account and the next page, then removed. These stay in your browser, are never sent to us, and the site works without them. If you open the Console: windlet-console-open and windlet-console-conversation keep it open and hold its conversation for this tab, gone when the tab closes; the conversation is sent with each turn, as the Privacy Notice says.'
		},
		{
			title: 'Managing them',
			text: "Change your answer at any time below: rejecting after accepting removes Google's cookies from this site and reloads the page. Your browser's settings also let you see and delete cookies and site storage. Deleting the session cookie signs you out; deleting the rest puts the pages back to their defaults and brings the cookie notice back."
		},
		{
			title: 'Changes and contact',
			text: `If we ever set another cookie, this page says so first, with the date at the top. Questions: ${COMPANY.support}.`
		}
	];
</script>

<PublicNotice title="Cookie Policy" updated={PRIVACY_UPDATED}>
	{#each sections as s (s.title)}
		<h2>{s.title}</h2>
		<p>{s.text}</p>
		{#if s.title === 'Managing them'}
			<CookieChoice />
		{/if}
	{/each}
</PublicNotice>

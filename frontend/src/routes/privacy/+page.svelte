<script lang="ts">
	import PublicNotice from '#lib/components/PublicNotice.svelte';
	import { BRAND, COMPANY, PRIVACY_UPDATED } from '#lib/config.js';

	const sections = [
		{
			title: 'Who we are',
			text: `${BRAND} is a trading name of ${COMPANY.name}, registered in England & Wales, registered office ${COMPANY.office}. We are the controller of the personal data this notice describes. For personal data inside the workloads you run, you are the controller and we act as your processor, as the Terms of Service say.`
		},
		{
			title: 'What we collect',
			text: 'Your account: your email address and the way you sign in, handled by our authentication provider, and your account id. When you sign in with your company\'s Microsoft or Google account: your company\'s directory, your id in it and your email address, as Microsoft or Google tells us. Your keys: the label and the times an agent key or a node key was issued and last used; the key itself is kept only as a hash. Your billing identity, when you set one: legal name, registration or VAT number, address, country and billing email. Your use: the orders you place (size, times, outcome, price) and what they cost. Your workloads: the image, arguments, inputs, files you upload, and the logs and output they produce. If you host a machine: its name and its hardware readings (card model, memory, driver, utilisation, temperature, power), which say nothing about who uses it. If you use the Console or add your own OpenAI key: what the Console section below describes. If you write to us from the speech bubble at the top of the page, or your agent does: your words and our answers, the page you wrote from, and what your browser could tell at that moment (its type, language, time zone, window size, theme and the version of the site) with the pages you opened and the actions you took just before, kept on your account while it is open. And technical data: the IP address and the requests our servers handle.'
		},
		{
			title: 'Why we use it',
			text: 'To provide the Service you asked for (our contract with you): signing you in, running and billing your workloads, keeping your files, placing workloads on machines that meet their size. To keep the Service secure and working, and to stop abuse (our legitimate interest): rate limits, logs of requests, the readings that tell whether a machine is up. And to meet our legal duties, such as keeping invoices.'
		},
		{
			title: 'The Console, an optional assistant',
			text: `The Console is an assistant you open from the top of any page once you are signed in. It is optional: nothing goes to its model provider, OpenAI, until you open it, and everything else works without it. When you open it, it reads the menu and your orders to greet you. With each turn it also reads which of your pages you are on and, in short, what that page shows, such as an order's state, your cash, your nodes or your settings; not your email address, and not a workload's logs. After that, what you write to it and what it reads for you, such as your orders, your bill or, if you ask, a workload's logs, go to OpenAI to answer you, and may hold personal data. Your keys and passwords do not. It runs on ${BRAND}'s OpenAI key, or on your own if you add one on your account page, and then your own agreement with OpenAI covers it too. We ask OpenAI not to store a conversation. OpenAI does not use what is sent through its API to train its models. It keeps prompts and responses in its abuse-monitoring logs for up to 30 days, or longer where the law or preventing harm requires. To tell people apart for its safety checks, it receives a one-way hash of your account id, not the id or your email address. We use it because you asked for it (our contract with you).`
		},
		{
			title: 'Our ads and visit counts, only with your OK',
			text: `We advertise ${BRAND} on Google. If you accept cookies in the cookie notice, the site loads Google Tag Manager, the Google Ads tag and Google Analytics, and Google learns which of our pages you open (by their kind, never the account, node or order in their address) and whether you came from one of our ads; we see only totals of visits from Google Analytics, kept two months. When you then create an account, the tag sends Google your email address, hashed in your browser before it is sent, so the new account can be matched to the ad click and we can see which ads bring people who sign up. We do this only with your consent, which you can withdraw at any time on the Cookie Policy page. Google receives no other account data, and none of your jobs, files or machines. Without your OK none of it loads.`
		},
		{
			title: 'What we never do',
			text: 'We do not sell personal data or show advertising on the site, and without your OK we do not let anyone track you across other sites. We do not use your workloads, their inputs or their outputs to train models, and we do not look at them except to run, secure or support the Service, or where the law requires it.'
		},
		{
			title: 'Who we share it with',
			text: 'Hanko (sign-in; in the EU). Microsoft or Google (sign-in, only when you use your company\'s account there; we ask them who you are and read nothing else of your account). Your company\'s workspace: its people see your email address, as they see each member\'s. UpCloud (the servers that run the platform, in London, and file and image storage, in Copenhagen). OpenAI (the optional Console, only when you use it; in the United States). Google (Tag Manager, Ads and Analytics, only if you accept cookies; Google Ireland, with transfers to the United States). Independent hosts: a workload runs on a machine a host registered with us; the host does not receive your account details, but has physical control of the machine the workload runs on, as the Terms explain. A workload\'s container image may stay on that machine after its last order there ends, so a next order of it does not download it again; How long we keep it says for how long. We share data with authorities only where the law requires it, and we tell you of such a request where we may.'
		},
		{
			title: 'Where it is kept',
			text: `We are based in the United Kingdom, where the platform's servers are (London); files and images are stored in the European Union (Copenhagen). A machine of an independent host may be elsewhere; where personal data in a workload leaves the UK or the EEA, it is protected as the law requires, including by standard contractual clauses. What the Console sends goes to OpenAI in the United States, under OpenAI's data processing terms, with standard contractual clauses and the UK Addendum. What Google receives when you accept cookies may go to the United States, under Google's data processing terms and the safeguards they name.`
		},
		{
			title: 'How long we keep it',
			text: 'Your account, keys, billing identity and orders: while your account is open, and invoices for as long as tax law requires (six years in the UK). A workload\'s logs: at least seven days from when they were written. Device readings of a hosted machine: fourteen days. Files you uploaded and workload outputs: until you delete them or close your account. A workload\'s container image on a host\'s machine: up to seven days after its last order there ends while our software runs there, less when the machine needs the room, whether or not your account is still open; if the host stops our software first, the copy stays until it runs again or the host clears the machine, and we cannot reach it. When an agent key was used: at least ninety days from that use. Server request logs: only as long as security and troubleshooting need them. A Console conversation: we keep none on our servers; your browser holds it until you close the tab or start a new one, and sends it with each turn. Your own OpenAI key: encrypted, with only its last four characters ever shown. We stop using it the moment you clear it, and an encrypted copy stays in your account\'s record, so revoke it at OpenAI when you want it dead for good.'
		},
		{
			title: 'Children',
			text: `${BRAND} is not for anyone under 18, and we do not knowingly collect their data.`
		},
		{
			title: 'Your rights',
			text: `You may ask for a copy of your personal data, have it corrected or deleted, restrict or object to how we use it, and receive it in a portable form. Write to ${COMPANY.support}; we answer within a month. If you are unhappy with our answer, you may complain to the UK Information Commissioner's Office (ico.org.uk) or to the data protection authority where you live.`
		},
		{
			title: 'Changes',
			text: 'We update this notice when what we do changes, and say so on the site; the date at the top is the latest change.'
		},
		{
			title: 'Contact',
			text: `${COMPANY.name}, ${COMPANY.office}. Privacy requests: ${COMPANY.support}.`
		}
	];
</script>

<PublicNotice title="Privacy Notice" updated={PRIVACY_UPDATED}>
	{#each sections as s (s.title)}
		<h2>{s.title}</h2>
		<p>{s.text}</p>
	{/each}
</PublicNotice>

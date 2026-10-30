<script lang="ts">
	import PublicNotice from '#lib/components/PublicNotice.svelte';
	import { BRAND, COMPANY, LEGAL_UPDATED } from '#lib/config.js';

	const sections = [
		{
			title: 'Who we are',
			text: `${BRAND} is a trading name of ${COMPANY.name}, registered in England & Wales, registered office ${COMPANY.office}. We are the controller of the personal data this notice describes. For personal data inside the workloads you run, you are the controller and we act as your processor, as the Terms of Service say.`
		},
		{
			title: 'What we collect',
			text: 'Your account: your email address and the way you sign in, handled by our authentication provider, and your account id. Your keys: the label and the times an agent key or a node key was issued and last used; the key itself is kept only as a hash. Your billing identity, when you set one: legal name, registration or VAT number, address, country and billing email. Your use: the orders you place (size, times, outcome, price) and what they cost. Your workloads: the image, arguments, inputs, files you upload, and the logs and output they produce. If you host a machine: its name and its hardware readings (card model, memory, driver, utilisation, temperature, power), which say nothing about who uses it. And technical data: the IP address and the requests our servers handle.'
		},
		{
			title: 'Why we use it',
			text: 'To provide the Service you asked for (our contract with you): signing you in, running and billing your workloads, keeping your files, placing workloads on machines that meet their size. To keep the Service secure and working, and to stop abuse (our legitimate interest): rate limits, logs of requests, the readings that tell whether a machine is up. And to meet our legal duties, such as keeping invoices.'
		},
		{
			title: 'What we never do',
			text: 'We do not sell personal data, show advertising, or track you across other sites. We do not use your workloads, their inputs or their outputs to train models, and we do not look at them except to run, secure or support the Service, or where the law requires it.'
		},
		{
			title: 'Who we share it with',
			text: 'Hanko (sign-in; in the EU). UpCloud (the servers that run the platform, in London, and file and image storage, in Copenhagen). Verda (GPU machines of our fleet, in Finland, in the European Union). Independent hosts: a workload may run on a machine a host registered with us; the host does not receive your account details, but has physical control of the machine the workload runs on, as the Terms explain. We share data with authorities only where the law requires it, and we tell you of such a request where we may.'
		},
		{
			title: 'Where it is kept',
			text: `We are based in the United Kingdom, where the platform's servers are (London); files and images are stored in the European Union (Copenhagen), and our fleet's GPU machines are in the European Union too. A machine of an independent host may be elsewhere; where personal data in a workload leaves the UK or the EEA, it is protected as the law requires, including by standard contractual clauses.`
		},
		{
			title: 'How long we keep it',
			text: 'Your account, keys, billing identity and orders: while your account is open, and invoices for as long as tax law requires (six years in the UK). A workload\'s logs: at least seven days from when they were written. Device readings of a hosted machine: fourteen days. Files you uploaded and workload outputs: until you delete them or close your account. Server request logs: only as long as security and troubleshooting need them.'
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

<PublicNotice title="Privacy Notice" updated={LEGAL_UPDATED}>
	{#each sections as s (s.title)}
		<h2>{s.title}</h2>
		<p>{s.text}</p>
	{/each}
</PublicNotice>

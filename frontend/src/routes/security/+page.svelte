<script lang="ts">
	import PublicNotice from '#lib/components/PublicNotice.svelte';
	import { BRAND, COMPANY, LEGAL_UPDATED } from '#lib/config.js';

	const sections = [
		{
			title: 'In transit',
			text: `Every connection to ${BRAND}, the site, the API, the registry and the machines' own link to the platform, is encrypted with TLS. Plain HTTP only redirects to HTTPS.`
		},
		{
			title: 'Signing in and keys',
			text: 'You sign in through Hanko, our authentication provider; we never see or store a password. A workspace can be connected to its company\'s Microsoft Entra or Google directory: its pages then open only to people signed in there, under the company\'s own rules. An agent gets its key only after you approve it while signed in, and your account may hold up to 10 keys, one per machine or service. A key is shown once and kept only as a hash, so not even we can read it back; you can revoke any of them at any time from your account, and the others keep working.'
		},
		{
			title: 'Where a workload runs',
			text: 'Every workload runs in a closed container: of the machine\'s disk, only its own inputs, read-only, its own output, and scratch space of its own, deleted with its disk once its output is stored. By default it has no network and no inbound port. A workload that asks to keep its results as they come hands each finished file to the machine it runs on, which stores it in your own storage, so it needs no network, address or key to do so. An order that asks to download reaches only the sites we list, and keeps what it downloads in that scratch space. Either way it reaches no other machine of ours and nothing on the host\'s network. With no network it cannot learn the address of the machine it runs on; a site an order downloads from sees the connection it comes from, as any site does. Nothing on the order names the machine it ran on. A machine holds a key of its own, which can do nothing but that machine\'s work, and is taken off the market once it falls silent.'
		},
		{
			title: 'Your files',
			text: 'The files you upload, your workloads\' outputs and the images you push to the registry, under your account\'s own namespace, are reachable through us only with your account\'s credentials. Each account reads its own and nothing else. An image a workload ran may also stay for a time on the machine it ran on, which the host controls; the Privacy Notice says for how long.'
		},
		{
			title: 'What we never do',
			text: 'We never use your workloads, their data or their outputs to train models, and we look at them only to run, secure or support the Service.'
		},
		{
			title: 'Reporting a security issue',
			text: `If you find a vulnerability, write to ${COMPANY.support} with what you found and how to reproduce it. Give us a reasonable time to fix it before you disclose it, and do not access other people's data or disrupt the Service while testing. We answer every report.`
		}
	];
</script>

<PublicNotice title="Security" updated={LEGAL_UPDATED}>
	{#each sections as s (s.title)}
		<h2>{s.title}</h2>
		<p>{s.text}</p>
	{/each}
</PublicNotice>

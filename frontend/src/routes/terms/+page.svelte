<script lang="ts">
	import PublicNotice from '#lib/components/PublicNotice.svelte';
	import { BRAND, COMPANY, LEGAL_UPDATED } from '#lib/config.js';

	const sections = [
		{
			title: '1. Who we are and what these Terms cover',
			text: `${BRAND} is a trading name of ${COMPANY.name}, a company registered in England & Wales ("we", "us"). These Terms are the agreement between us and you, the person or organisation holding a ${BRAND} account ("you"), for the use of ${BRAND}'s platform, its API and this site (the "Service"). They cover you as a renter, who orders workloads, and, where you register a machine, as a host, who sells its GPU time through the Service. The Privacy Notice and the Cookie Policy form part of them.`
		},
		{
			title: '2. Who may use the Service',
			text: 'You must be at least 18 and able to form a binding contract. If you accept these Terms for an organisation, you confirm you may bind it, and "you" means that organisation. The Service is offered to businesses and to individuals; where you are a consumer, section 17 applies.'
		},
		{
			title: '3. What the Service is',
			text: `${BRAND} sells GPU time by size. A size on the menu is a set of floors (device memory, compute, host memory, disk) and a price per second. You or an AI agent you approved order a workload by size; we place it on a machine that meets those floors and run it there in a closed container, then return its logs and its output. By default it has no network access and no inbound port. An order may ask to download from the sites we list, through a filter that allows those sites and nothing else. That gives a workload neither the machine's address, its network nor the wider internet. The menu says, for each size, whether it is offered and how much of its room is free now; we do not promise that a size is available at any moment, and an order no machine can take in time ends unplaced, at no charge.`
		},
		{
			title: '4. Your account, your people and your agents',
			text: `You sign in through our authentication provider. You may approve AI agents on your account through the activation page: an approved agent receives a key and acts for you, and approving a new agent replaces the key your account held. You are responsible for everything done on your account, including by an agent you approved, and you must keep your sign-in methods and keys confidential. Tell us at ${COMPANY.support} at once if you believe a key or your account is compromised, and revoke the key from your account.`
		},
		{
			title: '5. Fees, metering and invoices',
			text: `A workload is billed for the seconds it ran, at the price per second of its size shown on the menu when you ordered it; that price is on the order's receipt and includes our fee. Your account shows what you have used and spent. We invoice the billing identity your account holds (its legal name, address and billing email) for the usage of each period, and payment is due as the invoice states. Prices may change for future orders; an order keeps the price on its receipt. While the Service is in beta, we may waive, credit or change charges at our discretion, and we tell you before any charge you have not been shown.`
		},
		{
			title: '6. Your workloads and your data',
			text: `You keep all rights in the images, arguments, inputs and files you or your agents provide, and in the outputs and logs your workloads produce ("Your Data"). You grant us only the rights needed to run, store, transmit and return Your Data to provide the Service. We do not look at Your Data except to operate, secure or support the Service, or where the law requires it, and we never use it to train models. You are responsible for having the rights to Your Data and for its lawfulness. Where Your Data contains personal data, section 12 applies.`
		},
		{
			title: '7. Where your workloads run',
			text: `We are based in the United Kingdom. A workload runs on a machine of ${BRAND}'s fleet, rented from cloud providers in the European Union, or on a machine an independent host has registered with ${BRAND}, which may be elsewhere. Each runs it in the same closed container, and nothing you read on an order names the machine. A host has physical control of their machine. Do not run a workload whose data you are not prepared to entrust to such a machine, and encrypt anything you would not.`
		},
		{
			title: '8. Acceptable use',
			text: 'You must not use the Service to break the law or infringe anyone\'s rights; to mine cryptocurrency; to build or run malware, or to attack, probe or gain access to any system, including the Service, other accounts or the machines your workloads run on; to escape or weaken the container a workload runs in; to circumvent quotas, rate limits, spending caps or access controls; to send unsolicited messages; to scrape or gather data maliciously; or to process material that sexualises minors or is otherwise unlawful. You answer for what your workloads send and serve, and for everyone you give your key or your access to. You must not offer a workload\'s address to the public or to others as a service of your own unless we have agreed it in writing. We may stop a workload, revoke a key or suspend an account at once if we reasonably believe it breaks this section, poses a security risk, harms others or the Service, may make us, a host or a provider liable, or is fraudulent. We tell you why, unless the law stops us, and we lift a suspension once the cause has ended. A stopped workload is not restarted. We may report unlawful activity to the authorities. Who answers: if what you or your workloads do in breach of these Terms leads a third party to claim against us, a host or our providers, you cover the loss that results. This does not limit any right you have by law as a consumer.'
		},
		{
			title: '9. Hosting a machine',
			text: `If you register a machine as a host, you confirm you own or control it and may offer its GPU time; you run ${BRAND}'s node software on it, which holds a key of its own, reports the machine's hardware readings, and runs the workloads placed on it in the closed container. You choose whether your machine offers network access to workloads, and it does not unless you turn it on. If you do, a workload's downloads from the listed sites leave through your connection and count against it. A workload still cannot reach your network, your machine's own services or the wider internet. You must not inspect, copy, alter or interfere with a workload or its data, nor with the container, and you must keep the node software as we supply it. Your own use of a card takes it off the market while you use it, and you may close or retire the machine at any time; workloads running on it end. Any payment to a host for the time their machine sells is agreed separately in writing; these Terms alone do not entitle a host to payment.`
		},
		{
			title: '10. What we commit to, and what we do not',
			text: 'We provide the Service with reasonable skill and care, keep it secure as the Security page describes, and tell you about changes that matter to you. The Service is in beta: it is provided as available, without a service level, and it may change, pause or end. A workload may fail, be stopped or be lost with its machine; its output is kept as the Privacy Notice says and you should keep your own copy of anything you need. Except as these Terms say, we give no warranty that the Service is uninterrupted, error-free or fit for a particular purpose.'
		},
		{
			title: '11. Confidentiality',
			text: 'Each of us keeps the other\'s confidential information confidential and uses it only for this agreement, except where it is public, was already known, is independently developed, or must be disclosed by law. Your Data is your confidential information.'
		},
		{
			title: '12. Personal data in your workloads',
			text: `For personal data inside Your Data, you are the controller and we are your processor: we process it only on your instructions, which are these Terms and your use of the Service; we keep it confidential and secure; we use the sub-processors the Privacy Notice lists and tell you before adding one; we help you answer the people it concerns and notify you without undue delay of a breach affecting it; and when your account ends we delete it, as the Privacy Notice says. For personal data we hold about you (your account), we are the controller, and the Privacy Notice explains it. A data processing agreement is available on request at ${COMPANY.support}.`
		},
		{
			title: '13. Liability',
			text: `Nothing in these Terms limits liability for death or personal injury caused by negligence, for fraud, or any liability that cannot be limited by law. Otherwise, neither of us is liable for indirect or consequential loss, or for loss of profit, revenue, data or goodwill, and our total liability to you in any twelve months is limited to the amount you paid us in those twelve months. We are not liable for what an agent you approved did on your account, nor for loss arising from a workload's output you chose to rely on.`
		},
		{
			title: '14. Suspension and ending',
			text: 'You may stop using the Service, revoke your keys and ask us to close your account at any time; usage already incurred remains payable. We may suspend or close an account, stop its workloads or revoke its keys if it breaks these Terms, does not pay what is due, or puts the Service or others at risk, and we may end the Service with reasonable notice. Sections 6, 11, 12, 13 and 18 survive the end of this agreement.'
		},
		{
			title: '15. Changes to these Terms',
			text: 'We may change these Terms. We announce a material change on the site and to your account before it takes effect; if you do not accept it, you may close your account before then, and continuing to use the Service after it takes effect is acceptance.'
		},
		{
			title: '16. Third parties',
			text: 'Sign-in, hosting, storage and part of the GPU capacity are provided by third parties named in the Privacy Notice. No one other than you and us has rights under these Terms.'
		},
		{
			title: '17. If you are a consumer',
			text: 'If you use the Service as a consumer, you keep every right consumer law gives you, and nothing in these Terms takes it away. Where you order a workload to run at once, you ask us to begin straight away, and you lose your right to cancel for the part already run.'
		},
		{
			title: '18. Governing law',
			text: 'These Terms are governed by the laws of England and Wales, and the courts of England have exclusive jurisdiction, except that a consumer may also bring proceedings in the courts of where they live.'
		},
		{
			title: '19. Contact',
			text: `${COMPANY.name}, registered in England & Wales. Registered office: ${COMPANY.office}. Support and notices: ${COMPANY.support}.`
		}
	];
</script>

<PublicNotice title="Terms of Service" updated={LEGAL_UPDATED}>
	{#each sections as s (s.title)}
		<h2>{s.title}</h2>
		<p>{s.text}</p>
	{/each}
</PublicNotice>

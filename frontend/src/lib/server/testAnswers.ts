import type { AccountNodes, AccountOrders, AccountView, AgentKeyIssued, CommandAccepted, CommandAnswered, JobLogs, JobStats, Menu, NodeDetail, NodeKeyIssued, Registration, Usage } from '#lib/apiTypes.js';

export const GET_MENU = {
	cloud: 'windlet',
	currency: 'EUR',
	max_disk_bytes: 536870912000,
	extra_disk_price_per_gib_second: 0.0000001,
	sizes: [
		{ name: 'small', description: 'Inference of small models.', memory_bytes: 8589934592, compute: { api: 'cuda', version: '12' }, host_memory_bytes: 17179869184, share: 1, price_per_second: 0.00004, disk_bytes: 21474836480, offered: true, available_now: true },
		{ name: 'xlarge', description: 'A data-centre card.', memory_bytes: 85899345920, compute: { api: 'cuda', version: '12' }, host_memory_bytes: 137438953472, share: 1, price_per_second: 0.0006, disk_bytes: 161061273600, offered: false, available_now: false }
	]
} satisfies Menu;

export const GET_ORDERS = {
	orders: [
		{
			job: '11f1236b-16a5-4960-9e27-54348ed608dd',
			order: '11f1236b-16a5-4960-9e27-54348ed608dd',
			cloud: 'windlet',
			size: 'small',
			phase: 'ended',
			attempt: 1,
			queued_at: '2026-10-23T09:13:16.4210317Z',
			started_at: '2026-10-23T09:13:17.1362331Z',
			ended_at: '2026-10-23T09:13:19.1430955Z',
			outcome: 'finished',
			reason: null,
			deadline_seconds: 120,
			receipt: {
				size: 'small',
				price_per_second: 0.00004,
				currency: 'EUR'
			}
		}
	]
} satisfies AccountOrders;

export const GET_USAGE = {
	from: null,
	to: '2026-10-23T09:13:22.1653723Z',
	jobs: [
		{
			job: '11f1236b-16a5-4960-9e27-54348ed608dd',
			order: '11f1236b-16a5-4960-9e27-54348ed608dd',
			cloud: 'windlet',
			peer: null,
			size: 'small',
			currency: 'EUR',
			started: '2026-10-23T09:13:17.1362331Z',
			ended: '2026-10-23T09:13:19.1430955Z',
			running: false,
			end_inferred: false,
			cause: null,
			seconds: 2.0068624,
			factor: 1,
			cost: 0.00008,
			held: 0,
			intervals: [
				{
					from: '2026-10-23T09:13:17.1362331Z',
					to: '2026-10-23T09:13:19.1430955Z',
					seconds: 2.0068624,
					price_per_second: 0.00004,
					factor: 1,
					cost: 0.00008
				}
			]
		}
	],
	totals: [
		{
			currency: 'EUR',
			seconds: 2.0068624,
			cost: 0.00008
		}
	],
	cap: {
		amount: 50,
		currency: 'EUR',
		spent: 0.00008,
		held: 0
	}
} satisfies Usage;

export const GET_NODES = {
	nodes: [
		{
			name: 'fake-node-1',
			state: 'lost',
			status: 'open',
			driver: '580.95',
			registered_at: '2026-10-23T09:13:14.6091148Z',
			observed_at: '2026-10-23T09:13:19.1430955Z',
			devices: [
				{
					id: 'gpu-0',
					vendor: 'nvidia',
					name: 'NVIDIA GeForce RTX 5090',
					memory: {
						total_bytes: 34359738368,
						free_bytes: 34359738368
					},
					compute: [
						{
							api: 'cuda',
							version: '13.0'
						}
					],
					temperature_c: 36,
					power_w: 24,
					utilisation_pct: 0,
					slicing: 'none',
					isolation: 'user-namespace',
					availability: {
						state: 'free'
					}
				}
			]
		},
		{
			name: 'node-b2',
			state: 'registered',
			status: 'open',
			driver: null,
			registered_at: '2026-10-23T09:19:33.959969Z',
			observed_at: null,
			devices: []
		}
	]
} satisfies AccountNodes;

export const GET_NODE = {
	node: {
		name: 'fake-node-1',
		state: 'up',
		status: 'open',
		driver: '580.95',
		registered_at: '2026-10-23T09:13:14.6091148Z',
		observed_at: '2026-10-23T09:13:19.1430955Z',
		devices: [
			{
				id: 'gpu-0',
				vendor: 'nvidia',
				name: 'NVIDIA GeForce RTX 5090',
				memory: {
					total_bytes: 34359738368,
					free_bytes: 34359738368
				},
				compute: [
					{
						api: 'cuda',
						version: '13.0'
					}
				],
				temperature_c: 36,
				power_w: 24,
				utilisation_pct: 0,
				slicing: 'none',
				isolation: 'user-namespace',
				availability: {
					state: 'free'
				}
			}
		]
	},
	workloads: [
		{
			job: '11f1236b-16a5-4960-9e27-54348ed608dd',
			order: '11f1236b-16a5-4960-9e27-54348ed608dd',
			cloud: 'windlet',
			size: 'small',
			phase: 'ended',
			attempt: 1,
			queued_at: '2026-10-23T09:13:16.4210317Z',
			started_at: '2026-10-23T09:13:17.1362331Z',
			ended_at: '2026-10-23T09:13:19.1430955Z',
			outcome: 'finished',
			reason: null,
			deadline_seconds: 120,
			receipt: {
				size: 'small',
				price_per_second: 0.00004,
				currency: 'EUR'
			},
			node: 'fake-node-1',
			device: 'gpu-0',
			holder: 'self'
		}
	]
} satisfies NodeDetail;

export const GET_ACCOUNT = {
	account_id: '00000000-0000-4000-8000-000000000001',
	created_at: '2026-10-23T09:13:01.5459002Z',
	email: null,
	keys: [
		{
			id: '5f2a9c1e7b3d4860',
			label: 'order-agent',
			kind: 'agent',
			created_at: '2026-10-23T09:13:01.5459002Z',
			last_used_at: '2026-10-23T09:19:33.9696176Z'
		},
		{
			label: 'fake-node-1',
			kind: 'node',
			node: 'fake-node-1',
			created_at: '2026-10-23T09:13:14.6091148Z',
			last_used_at: '2026-10-23T09:13:19.140143Z'
		},
		{
			label: 'node-b2',
			kind: 'node',
			node: 'node-b2',
			created_at: '2026-10-23T09:19:33.959969Z',
			last_used_at: null
		}
	]
} satisfies AccountView;

export const GET_REGISTRATION = {
	registrationId: '7d0c2a9e-3b1f-4c55-9e0a-6f2d8b4c1a30',
	agentLabel: "Claude on Ada's laptop",
	connection: 'windlet-dev',
	userCode: 'XKCD-7946',
	expiresAt: '2026-10-23T09:28:16.4210317Z',
	credentialLifetime: 'durable',
	keyModel: "several-keys: approving adds a key, and the account's other keys keep working."
} satisfies Registration;

export const REGISTRATION_NOT_FOUND = {
	error: {
		code: 'REGISTRATION_NOT_FOUND',
		message: 'No pending registration for that code. It may have expired - ask the agent to start again - or the code is not the one it showed you.'
	}
};

export const WRONG_CODE = {
	error: {
		code: 'NOT_FOUND',
		message: 'No pending registration for that code. It may have expired - ask the agent to start again - or the code is not the one it showed you.'
	}
};

export const RATE_LIMITED = {
	error: {
		code: 'RATE_LIMITED',
		message: 'Too many wrong codes: 5 in 15 minutes. Wait up to 15 minutes, then try again.'
	}
};

export const COMMAND_ACCEPTED = {
	id: 'b3e9f1c4-58a2-4d7e-9c06-1a2b3c4d5e6f',
	correlationId: '7d0c2a9e-3b1f-4c55-9e0a-6f2d8b4c1a30'
} satisfies CommandAccepted;

const TENANT = 'http://localhost:5180/api/best/tenants/00000000-0000-4000-8000-000000000001';

const WHERE_USED = {
	auth_header: 'X-Api-Key',
	endpoint: TENANT,
	manifest: 'http://localhost:5180/.well-known/best/00000000-0000-4000-8000-000000000001',
	events: `${TENANT}/events/stream`,
	http: {
		header: 'X-Api-Key: <access_token>',
		commands: `${TENANT}/commands`,
		queries: `${TENANT}/queries`,
		events: `${TENANT}/events`
	}
};

const TOKEN_NOTE =
	'The credential is a secret. Keep it in your client\'s configuration or credential store, under the name in this answer, the connection the person named: another name is another sign-in, kept apart, with its own credential and its own permissions. Never repeat it in the conversation, in a message, a command or any output: read it from where you stored it. A transcript, commands and their output included, is not a secret store, and a credential that appears there is leaked and must be replaced. If your client cannot store it, say so instead of showing it.';

export const KEY_MINTED = {
	id: '5c1e7a20-9d4b-4f3a-8e61-2b7c9d0e1f42',
	correlationId: '5c1e7a20-9d4b-4f3a-8e61-2b7c9d0e1f42',
	answer: {
		access_token: 'fake-agent-key-not-a-secret',
		token_type: 'apikey',
		tenant_id: '00000000-0000-4000-8000-000000000001',
		key_id: '5f2a9c1e7b3d4860',
		label: 'laptop agent',
		note:
			TOKEN_NOTE +
			' This account holds up to 10 agent keys, one per machine or service: a new sign-in adds one and cuts off none, and each is revoked on its own, by the person on their account page or by the agent that holds it. Past 10 a new one is refused until one is revoked. The person can mint a key themselves on their account page, where only they see it.',
		...WHERE_USED
	}
} satisfies CommandAnswered<AgentKeyIssued>;

export const NODE_REGISTERED = {
	id: '8a3f0c6d-1e2b-4c7d-9f80-3a4b5c6d7e81',
	correlationId: '2f6d9b14-7a3c-4e85-b1d0-9c8e7f6a5b42',
	answer: {
		access_token: 'fake-node-key-not-a-secret',
		token_type: 'apikey',
		tenant_id: '00000000-0000-4000-8000-000000000001',
		node: 'lab-a',
		note:
			TOKEN_NOTE +
			" This is a NODE's key: it opens the node's own commands (report-readings, report-facts) and the account's event stream filtered to the node, nothing else. Give it to the node's operator once; it is never shown again. Registering the same name again replaces it.",
		...WHERE_USED
	}
} satisfies CommandAnswered<NodeKeyIssued>;

export const KEY_REVOKED = {
	id: '9e2d4c1b-6a7f-4b38-8c05-1d2e3f4a5b63',
	correlationId: '9e2d4c1b-6a7f-4b38-8c05-1d2e3f4a5b63'
} satisfies CommandAccepted;

export const SIMULATED_NODE_NAME = {
	error: {
		code: 'INVALID_PAYLOAD',
		message: "Name: 'windlet-sim' is the platform's own capacity; give the node another name.",
		details: { field: 'Name' }
	}
};

export const NO_SUCH_NODE = {
	error: {
		code: 'INVALID_PAYLOAD',
		message: 'Node: no node of this account with this name. get-nodes lists them.',
		details: { field: 'Node' }
	}
};

export const GET_JOB_STATS = {
	order: {
		job: '5d765399-d92b-4ade-8626-c27a56e7424e',
		order: '5d765399-d92b-4ade-8626-c27a56e7424e',
		cloud: 'windlet',
		size: 'medium',
		phase: 'ended',
		attempt: 1,
		queued_at: '2026-10-25T14:02:11.5120344Z',
		started_at: '2026-10-25T14:02:14.0911876Z',
		ended_at: '2026-10-25T14:02:17.217644Z',
		outcome: 'finished',
		reason: null,
		deadline_seconds: 600,
		receipt: { size: 'medium', price_per_second: 0.00012, currency: 'EUR' }
	},
	run_seconds: 3.1264564,
	billed_seconds: 3.1264564,
	cost: 0.000375,
	currency: 'EUR',
	readings_kept: 1,
	interval_seconds: 5,
	summary: {
		utilisation_pct: { avg: 92, max: 92 },
		memory_used_bytes: { avg: 8589934592, max: 8589934592 },
		memory_total_bytes: 25769803776,
		power_w: { avg: 180, max: 180 },
		temperature_c: { max: 61 },
		energy_j: null
	},
	series: [{ at: '2026-10-25T14:02:15Z', utilisation_pct: 92, memory_used_bytes: 8589934592, power_w: 180, temperature_c: 61 }]
} satisfies JobStats;

export const GET_JOB_LOGS = {
	order: '5d765399-d92b-4ade-8626-c27a56e7424e',
	lines: [
		{ seq: 0, stream: 'out', at: '2026-10-25T14:02:14.2Z', text: 'fake job: starting\n' },
		{ seq: 1, stream: 'err', at: '2026-10-25T14:02:14.3Z', text: 'fake job: a warning\n' },
		{ seq: 2, stream: 'out', at: '2026-10-25T14:02:17.1Z', text: 'done\n' }
	],
	next: 2,
	complete: true,
	dropped_bytes: 0,
	kept_until: '2026-11-01T14:02:17.217644Z'
} satisfies JobLogs;

export const GET_SETTINGS = {
	settings: [
		{
			name: 'node.upgrades',
			label: "How the account's nodes upgrade",
			description: 'How the nodes this account hosts move to a newer build of the node (spec#134). manual: a node stays on its build until its owner runs the installer again. automatic: a node upgrades itself while no order runs or is placed on it.',
			values: ['manual', 'automatic'],
			value: 'automatic',
			default: 'manual',
			is_default: false,
			set_by: '00000000-0000-4000-8000-000000000001',
			set_at: '2026-10-31T18:22:44.1556156Z'
		}
	]
};

export const GET_NODE_SETTINGS = {
	node: 'fake-node-1',
	takes_settings: true,
	waiting: false,
	groups: ['Network', 'Images'],
	settings: [
		{ name: 'job_network', group: 'Network', label: 'Networks and ports for jobs', description: '1 lets a job download from the sites its order names.', unit: 'flag', minimum: 0, maximum: 1, value: 0, set: null, pinned: false, refused: null },
		{ name: 'image_bound_bytes', group: 'Images', label: 'Largest image', description: 'The most an image may take.', unit: 'bytes', minimum: 0, maximum: 1125899906842624, value: 21474836480, set: 21474836480, pinned: false, refused: null }
	]
};

export const SETTING_SET = { id: '7d0c5f39-2f4e-4c55-9d1e-0c64b3b1b0a1', correlationId: null };

export const NOT_A_VALUE = { error: { code: 'VALIDATION_FAILED', message: "Value: node.upgrades takes manual or automatic, not 'sometimes'." } };

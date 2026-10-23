import type { AccountNodes, AccountOrders, AccountView, AccountWorkloads, CommandAccepted, NodeDetail, Registration, Usage } from '#lib/apiTypes.js';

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

export const GET_WORKLOADS = {
	workloads: []
} satisfies AccountWorkloads;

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
			seconds: 2.0068624,
			factor: 1,
			cost: 0.00008,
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
	keyModel: "single-key: approving replaces the account's existing agent key."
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

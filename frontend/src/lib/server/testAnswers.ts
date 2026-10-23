import type { AccountNodes, AccountOrders, AccountView, AccountWorkloads, NodeDetail, Usage } from '#lib/apiTypes.js';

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

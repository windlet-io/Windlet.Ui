import type { Device, Filter, Offer, Size } from './apiTypes';

export const MOCK_ACCOUNT_ID = '00000000-0000-4000-8000-000000000001';
export const MOCK_CLOUD = 'windlet';
export const MOCK_NODE = 'node-a1';
export const MOCK_RETIRED_NODE = 'node-old';
export const MOCK_CURRENCY = 'GBP';
export const MOCK_DRIVER = '580.95';
export const MOCK_USER_CODE = 'XKCD7946';
export const MOCK_REGISTRATION_ID = '00000000-0000-4000-8000-0000000000a1';
export const MOCK_AGENT_LABEL = 'Claude on a fake laptop';
export const MOCK_CONNECTION = 'windlet-dev';

export const GIB = 1024 ** 3;

export const MOCK_SIZES: Omit<Size, 'offered' | 'available_now'>[] = [
	{
		name: 'small',
		description: 'Inference of small models, notebooks, short fine-tunes.',
		memory_bytes: 8 * GIB,
		compute: { api: 'cuda', version: '12' },
		host_memory_bytes: 16 * GIB,
		share: 1,
		price_per_second: 0.00004,
		disk_bytes: 20 * GIB
	},
	{
		name: 'medium',
		description: 'Most open models at 4-bit, LoRA training.',
		memory_bytes: 24 * GIB,
		compute: { api: 'cuda', version: '12.8' },
		host_memory_bytes: 24 * GIB,
		share: 1,
		price_per_second: 0.00011,
		disk_bytes: 50 * GIB
	},
	{
		name: 'large',
		description: 'Larger models and longer renders, with 32 GiB of device memory.',
		memory_bytes: 32 * GIB,
		compute: { api: 'cuda', version: '12.8' },
		host_memory_bytes: 28 * GIB,
		share: 1,
		price_per_second: 0.00019,
		disk_bytes: 100 * GIB
	},
	{
		name: 'xlarge',
		description: 'A data-centre card with 80 GiB or more.',
		memory_bytes: 80 * GIB,
		compute: { api: 'cuda', version: '12' },
		host_memory_bytes: 128 * GIB,
		share: 1,
		price_per_second: 0.0006,
		disk_bytes: 150 * GIB
	}
];

type Floors = Omit<Offer, 'offered' | 'available_now' | 'free_share' | 'short_of' | 'price_per_hour'>;

const offer = (id: string, model: string, gib: number, version: string, hostGib: number, diskGib: number, price_per_second: number): Floors => ({
	id,
	model,
	title: `${model} · ${gib} GB · CUDA ${version}`,
	memory_bytes: gib * GIB,
	compute: { api: 'cuda', version },
	host_memory_bytes: hostGib * GIB,
	disk_bytes: diskGib * GIB,
	price_per_second
});

export const MOCK_OFFERS: Floors[] = [
	offer('rtx-3090', 'RTX 3090', 24, '12.2', 24, 50, 0.00009),
	offer('rtx-4090', 'RTX 4090', 24, '12.4', 24, 50, 0.00013),
	offer('rtx-5090', 'RTX 5090', 32, '12.8', 28, 100, 0.00019),
	offer('a100-80gb', 'A100 80GB', 80, '12.2', 128, 150, 0.0006)
];

export const MOCK_FILTERS: Omit<Filter, 'offered' | 'available_now' | 'free_share' | 'short_of' | 'price_per_second' | 'price_per_hour'>[] = [
	{ id: 'cuda-24gb', description: 'Any CUDA card with 24 GB or more.', memory_bytes: 24 * GIB, compute: { api: 'cuda', version: '12.2' }, host_memory_bytes: 24 * GIB, disk_bytes: 50 * GIB, offers: ['rtx-3090', 'rtx-4090', 'rtx-5090', 'a100-80gb'] },
	{ id: 'cuda-32gb', description: 'Any CUDA card with 32 GB or more.', memory_bytes: 32 * GIB, compute: { api: 'cuda', version: '12.2' }, host_memory_bytes: 28 * GIB, disk_bytes: 100 * GIB, offers: ['rtx-5090', 'a100-80gb'] },
	{ id: 'cuda-80gb', description: 'A data-centre card with 80 GB.', memory_bytes: 80 * GIB, compute: { api: 'cuda', version: '12.2' }, host_memory_bytes: 128 * GIB, disk_bytes: 150 * GIB, offers: ['a100-80gb'] }
];

export function mockSizePrice(name: string): number {
	return MOCK_SIZES.find((s) => s.name === name)?.price_per_second ?? 0;
}

export function mockRtx5090(overrides: Partial<Device> = {}): Device {
	return {
		id: 'gpu-0',
		vendor: 'nvidia',
		name: 'NVIDIA GeForce RTX 5090',
		memory: { total_bytes: 32 * GIB, free_bytes: 32 * GIB },
		compute: [{ api: 'cuda', version: '13.0' }],
		temperature_c: 36,
		power_w: 24,
		utilisation_pct: 0,
		slicing: 'none',
		isolation: 'user-namespace',
		availability: { state: 'free' },
		...overrides
	};
}

export function mockHostCpu(): Device {
	return {
		id: 'cpu',
		vendor: 'cpu',
		name: 'Host CPU',
		memory: { total_bytes: 64 * GIB, free_bytes: 48 * GIB },
		compute: [{ api: 'cpu' }],
		temperature_c: null,
		power_w: null,
		utilisation_pct: 6,
		isolation: 'user-namespace',
		availability: { state: 'free' }
	};
}

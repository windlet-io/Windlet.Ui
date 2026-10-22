import type { Device, Size } from './apiTypes';

export const MOCK_TENANT_ID = '00000000-0000-4000-8000-000000000001';
export const MOCK_CLOUD = 'windlet';
export const MOCK_PEER = 'host-a1';
export const MOCK_CURRENCY = 'GBP';
export const MOCK_APPROVE_CODE = 'FAKE-C0DE';
export const MOCK_FEE_RATE = 0.1;
export const MOCK_DRIVER = '580.95';

export const GIB = 1024 ** 3;

export const MOCK_SIZES: Omit<Size, 'offered' | 'available_now'>[] = [
	{
		name: 'small',
		description: 'Inference of small models, notebooks, short fine-tunes.',
		memory_bytes: 8 * GIB,
		compute: { api: 'cuda', version: '12' },
		share: 1,
		price_per_second: 0.00004,
		disk_bytes: 20 * GIB
	},
	{
		name: 'medium',
		description: 'Most open models at 4-bit, LoRA training.',
		memory_bytes: 24 * GIB,
		compute: { api: 'cuda', version: '12.8' },
		host_memory_bytes: 32 * GIB,
		share: 1,
		price_per_second: 0.00011,
		disk_bytes: 50 * GIB
	},
	{
		name: 'large',
		description: 'A whole 32 GiB card: larger models, longer renders.',
		memory_bytes: 32 * GIB,
		compute: { api: 'cuda', version: '12.8' },
		host_memory_bytes: 64 * GIB,
		share: 1,
		price_per_second: 0.00019,
		disk_bytes: 100 * GIB
	},
	{
		name: 'xlarge',
		description: 'An 80 GiB data-centre card or MIG-free equivalent.',
		memory_bytes: 80 * GIB,
		compute: { api: 'cuda', version: '12' },
		host_memory_bytes: 128 * GIB,
		share: 1,
		price_per_second: 0.0006,
		disk_bytes: 200 * GIB
	}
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

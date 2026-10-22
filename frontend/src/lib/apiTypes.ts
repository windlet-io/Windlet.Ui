export type ComputeApi = 'cuda' | 'rocm' | 'one-api' | 'metal' | 'vulkan' | 'cpu';

export interface Compute {
	api: ComputeApi | string;
	version?: string;
}

export interface Size {
	name: string;
	description?: string;
	memory_bytes: number;
	compute: Compute;
	host_memory_bytes?: number;
	share: number;
	price_per_second: number;
	disk_bytes?: number;
	offered: boolean;
	available_now: boolean;
}

export interface Menu {
	currency: string | null;
	sizes: Size[];
}

export interface DeviceAvailability {
	state: 'free' | 'busy';
	until?: string;
	reason?: string;
}

export type Isolation = 'process' | 'container' | 'user-namespace' | 'vm';

export interface Device {
	id: string;
	vendor: string;
	name: string;
	memory: { total_bytes: number; free_bytes: number };
	compute: Compute[];
	temperature_c: number | null;
	power_w: number | null;
	utilisation_pct: number | null;
	slicing?: 'none' | 'mig';
	isolation?: Isolation;
	availability?: DeviceAvailability;
}

export type NodeState = 'registered' | 'up' | 'lost';

export interface Node {
	name: string;
	state: NodeState;
	driver: string | null;
	registered_at: string;
	observed_at: string;
	devices: Device[];
}

export interface Receipt {
	size: string;
	price_per_second: number;
	currency: string;
}

export type WorkloadPhase = 'queued' | 'pulling' | 'running' | 'ended';

export type WorkloadOutcome = 'finished' | 'failed' | 'stopped' | 'lost';

export interface Order {
	job: string | null;
	order: string;
	cloud: string;
	size: string | null;
	phase: WorkloadPhase;
	attempt: number;
	queued_at: string;
	started_at: string | null;
	ended_at: string | null;
	outcome: WorkloadOutcome | null;
	reason: string | null;
	deadline_seconds: number | null;
	receipt: Receipt | null;
}

export interface Workload extends Order {
	node: string | null;
	device: string | null;
	holder: string | null;
}

export interface UsageInterval {
	from: string;
	to: string;
	seconds: number;
	price_per_second: number;
	factor: number;
	cost: number;
}

export interface UsageJob {
	job: string;
	order: string | null;
	size: string;
	currency: string;
	started: string;
	ended: string | null;
	running: boolean;
	end_inferred: boolean;
	seconds: number;
	factor: number;
	cost: number;
	intervals: UsageInterval[];
}

export interface UsageTotal {
	currency: string;
	seconds: number;
	cost: number;
}

export interface SpendingCap {
	amount: number;
	currency: string;
	spent: number;
	held: number;
}

export interface Usage {
	from: string | null;
	to: string;
	jobs: UsageJob[];
	totals: UsageTotal[];
	cap?: SpendingCap;
}

export interface AccountOverview {
	orders: Order[];
	nodes: Node[];
	usage: Usage;
}

export interface AccountOrders {
	orders: Order[];
}

export interface AccountWorkloads {
	workloads: Order[];
}

export interface AccountNodes {
	nodes: Node[];
}

export interface NodeDetail {
	node: Node;
	workloads: Workload[];
}

export interface AgentKey {
	label: string;
	created_at: string;
	last_used_at: string | null;
}

export interface AccountView {
	account_id: string;
	created_at: string;
	keys: AgentKey[];
}

export interface BestFact {
	type: string;
	time: string;
	correlationid?: string;
	data: Record<string, unknown>;
}

export type WorkloadPhaseChangedMessage = { accountId: string; workload: Workload };

export interface NodeStateChangedMessage {
	accountId: string;
	node: { name: string; state: NodeState; at: string };
}

export interface HubMessages {
	WorkloadPhaseChanged: WorkloadPhaseChangedMessage;
	NodeStateChanged: NodeStateChangedMessage;
}

export type HubHandlerName = keyof HubMessages;

export const HUB_HANDLERS: HubHandlerName[] = ['WorkloadPhaseChanged', 'NodeStateChanged'];

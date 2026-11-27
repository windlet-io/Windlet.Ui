export type ComputeApi = 'cuda' | 'rocm' | 'one-api' | 'metal' | 'vulkan' | 'cpu';

export interface Compute {
	api: ComputeApi | string;
	version?: string | null;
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
	free_share?: number | null;
	short_of?: string[];
	download_bytes_per_second?: { low: number; high: number; measured_since: string } | null;
	devices?: number;
	devices_free?: number;
}

export interface PriceRange {
	low: number;
	high: number;
}

export interface Offer {
	id: string;
	model: string;
	title: string;
	description?: string | null;
	memory_bytes: number;
	compute: Compute;
	host_memory_bytes?: number | null;
	disk_bytes?: number | null;
	price_per_second: number;
	price_per_hour: number;
	offered: boolean;
	available_now: boolean;
	free_share?: number | null;
	short_of: string[];
	devices?: number;
	devices_free?: number;
}

export interface Filter {
	id: string;
	description?: string | null;
	memory_bytes: number;
	compute: Compute;
	host_memory_bytes?: number | null;
	disk_bytes?: number | null;
	offers: string[];
	price_per_second: PriceRange | null;
	price_per_hour: PriceRange | null;
	offered: boolean;
	available_now: boolean;
	free_share?: number | null;
	short_of: string[];
	devices?: number;
	devices_free?: number;
}

export interface OwnModel {
	model: string;
	memory_bytes: number;
	compute: Compute;
	disk_bytes: number | null;
	devices: number;
	devices_free: number;
}

export interface Menu {
	cloud: string;
	charged?: boolean;
	currency: string | null;
	sizes: Size[];
	own_models?: OwnModel[];
	offers?: Offer[];
	filters?: Filter[];
	max_disk_bytes?: number | null;
	extra_disk_price_per_gib_second?: number | null;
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

export type NodeStatus = 'onboarding' | 'onboarded' | 'open' | 'closed' | 'retired';

export type SizeFloor = 'device_memory' | 'compute' | 'host_memory' | 'disk' | 'image_room' | 'download';

export interface SizeStop {
	floor: SizeFloor;
	needs_bytes?: number | null;
	has_bytes?: number | null;
	needs_compute?: string | null;
	has_compute?: string | null;
}

export interface DeviceSizes {
	device: string;
	sells_as: string[];
	next: { size: string; stopped_by: SizeStop[] } | null;
}

export type NodeFloorName = 'host_memory' | 'image_room' | 'download';

export interface NodeFloor {
	floor: NodeFloorName;
	needs: number;
	has: number | null;
	met: boolean;
}

export interface SizeFloors {
	size: string;
	met: boolean;
	floors: NodeFloor[];
}

export interface Node {
	name: string;
	state: NodeState;
	status: NodeStatus;
	driver: string | null;
	registered_at: string;
	observed_at: string | null;
	idle_since?: string | null;
	devices: Device[];
	host_memory_bytes?: number | null;
	sizes?: DeviceSizes[];
	floors?: SizeFloors[];
	image_bound_bytes?: number | null;
	image_room_bytes?: number | null;
	download_bytes_per_second?: number | null;
	download_measured_at?: string | null;
	build?: string | null;
	draining?: boolean;
	contract?: number | null;
	held?: string | null;
	failed_build?: string | null;
	settings_said?: NodeSettingsSaid | null;
}

export interface NodeSettingsSaid {
	values: Record<string, number>;
	pinned: string[];
	refused: Record<string, string>;
	waiting: boolean;
}

export interface NodeSetting {
	name: string;
	group: string;
	label: string;
	description: string;
	unit: string;
	minimum: number;
	maximum: number;
	value: number | null;
	set: number | null;
	pinned: boolean;
	refused: string | null;
}

export interface NodeSettings {
	node: string;
	takes_settings: boolean;
	waiting: boolean;
	groups: string[];
	settings: NodeSetting[];
}

export interface SizeReceipt {
	size: string;
	price_per_second: number;
	currency: string;
	disk_bytes?: number | null;
}

export interface AcceptedOffer {
	offer: string;
	model: string | null;
	price_per_second: number;
}

export interface OfferReceipt {
	asked: string;
	accepted: AcceptedOffer[];
	offer: string | null;
	model: string | null;
	price_per_second: number;
	currency: string;
	disk_bytes?: number | null;
}

export type Receipt = SizeReceipt | OfferReceipt;

export type WorkloadPhase = 'queued' | 'pulling' | 'running' | 'ended';

export type WorkloadOutcome = 'finished' | 'failed' | 'stopped' | 'lost';

export interface OrderAttempt {
	attempt: number;
	reason: string;
	ended_at: string;
}

export interface Order {
	job: string | null;
	order: string;
	cloud: string;
	size: string | null;
	asked?: string | null;
	image?: string | null;
	ordered_by?: string | null;
	ordered_by_kind?: 'person' | 'agent' | null;
	ordered_by_key?: string | null;
	ordered_by_key_label?: string | null;
	phase: WorkloadPhase;
	attempt: number;
	attempts?: OrderAttempt[];
	queued_at: string;
	started_at: string | null;
	ended_at: string | null;
	outcome: WorkloadOutcome | null;
	reason: string | null;
	waits_for?: string[] | null;
	deadline_seconds: number | null;
	receipt: Receipt | null;
	port?: number | null;
	endpoint?: string | null;
	land?: boolean;
	landed_count?: number;
	exit_code?: number | null;
	landed_bytes?: number;
	output_state?: OutputState;
	billed?: OrderBilled | null;
}

export type OutputState = 'none' | 'pending' | 'stored' | 'failed' | 'forgotten';

export interface OutputFile {
	path: string;
	bytes: number;
}

export interface JobOutput {
	order: string;
	state: OutputState;
	bytes: number | null;
	files: OutputFile[];
	files_truncated: boolean;
	reason: string | null;
	url?: string;
	url_expires_at?: string;
	loadable?: string[];
}

export interface OrderBilled {
	seconds: number;
	cost: number;
	cause: 'job' | 'client' | 'node';
}

export interface Workload extends Order {
	node: string | null;
	device: string | null;
	holder: string;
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
	cloud: string;
	peer: string | null;
	size: string | null;
	asked?: string | null;
	offer?: string | null;
	model?: string | null;
	currency: string;
	started: string;
	ended: string | null;
	running: boolean;
	end_inferred: boolean;
	cause: 'job' | 'client' | 'node' | null;
	seconds: number;
	factor: number;
	cost: number;
	held: number;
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

export interface Cash {
	currency: string;
	balance: number;
	available: number;
	changed_at: string | null;
}

export interface SupportMessage {
	id: string;
	author: 'user' | 'support';
	message: string;
	page: string | null;
	at: string;
}

export interface SupportThread {
	messages: SupportMessage[];
	last_message_at: string | null;
	last_author: 'user' | 'support' | null;
}

export interface UsageGpu {
	device: string | null;
	model: string | null;
	seconds: number;
	busy_share: number | null;
}

export interface UsageNode {
	node: string;
	seconds: number;
	gpus: UsageGpu[];
}

export interface UsageMember {
	member_id: string | null;
	email: string | null;
	kind: 'person' | 'agent' | null;
	key?: string | null;
	key_label?: string | null;
	seconds: number;
	cost: number;
	jobs: number;
}

export interface Usage {
	from: string | null;
	to: string;
	jobs: UsageJob[];
	totals: UsageTotal[];
	cap?: SpendingCap;
	window_seconds?: number | null;
	nodes?: UsageNode[] | null;
	members?: UsageMember[];
}

export interface TemplateExample {
	title: string;
	url: string;
	bytes: number;
	sha256: string;
}

export type TemplateArgumentType = 'integer' | 'number' | 'text' | 'input';

export interface TemplateArgument {
	flag: string;
	title: string;
	description: string;
	type: TemplateArgumentType;
	default: string;
	min: number | null;
	max: number | null;
	example?: TemplateExample | null;
}

export interface OrderTemplate {
	name: string;
	title: string;
	description: string;
	image: string;
	args: string[];
	deadline_seconds: number;
	disk_bytes?: number | null;
	size?: string | null;
	arguments?: TemplateArgument[];
	contract?: string | null;
	resume?: string[] | null;
	resume_file?: string | null;
}

export interface ModelServer {
	name: string;
	title: string;
	description: string;
	image: string;
	loads: string;
	args: string[];
	port: number;
	deadline_seconds: number;
	disk_bytes: number;
	contract: string | null;
}

export interface StoredModel {
	source: 'order' | 'upload';
	order: string | null;
	key: string;
	path: string;
	bytes: number;
	at: string | null;
	server: string;
}

export interface Models {
	servers: ModelServer[];
	models: StoredModel[];
	incomplete: boolean;
	loaded: Order | null;
	endedLoads: string[];
	menu: Menu | null;
	menuUnavailable: boolean;
}

export interface StoredObject {
	key: string;
	bytes: number;
	stored_at: string;
}

export interface StoredOutput {
	order: string;
	bytes: number;
	files?: OutputFile[] | null;
	files_truncated?: boolean | null;
}

export interface Storage {
	objects: StoredObject[];
	used_bytes: number;
	open_uploads_bytes: number | null;
	quota_bytes: number;
	over_quota: boolean;
	next: string | null;
	outputs?: StoredOutput[] | null;
}

export interface ObjectUrl {
	key: string;
	bytes: number;
	url: string;
	expires_at: string;
}

export interface Playground {
	templates: OrderTemplate[];
	storage: Storage | null;
	menu: Menu | null;
	menuUnavailable: boolean;
	runs: EarlierRun[];
	runsShort: RunsShort;
}

export type RunsShort = 'unread' | 'unlisted' | 'newest' | null;

export interface EarlierRun {
	order: string;
	ended_at: string | null;
	outcome: WorkloadOutcome | null;
	files: string[];
}

export interface UploadPlan {
	upload: string;
	key: string;
	bytes: number;
	expires_at: string;
	single?: { url: string };
	multipart?: unknown;
}

export interface AccountOverview {
	orders: Order[];
	members?: WorkspaceMember[];
	menu: Menu | null;
	menuUnavailable: boolean;
	templates: OrderTemplate[];
	nodes?: Node[];
}

export interface AccountOrders {
	orders: Order[];
}

export interface AccountNodes {
	nodes: Node[];
}

export interface NodeDetail {
	node: Node;
	workloads: Workload[];
	settings?: NodeSettings | null;
}

export type KeyKind = 'agent' | 'node';

export interface AccountKey {
	id?: string;
	label: string;
	kind: KeyKind;
	node?: string;
	created_at: string | null;
	last_used_at: string | null;
}

export interface AccountView {
	account_id: string;
	created_at: string;
	email: string | null;
	last_use_known?: boolean;
	keys: AccountKey[];
	settings?: AccountSetting[] | null;
	model_keys?: ModelKey[] | null;
}

export interface ModelKey {
	provider: string;
	configured: boolean;
	key_hint: string | null;
	set_at: string | null;
}

export interface AccountSetting {
	name: string;
	label: string;
	description: string;
	values: string[];
	value: string;
	default: string;
	is_default: boolean;
	set_by: string | null;
	set_at: string | null;
}

export interface AccountSettings {
	settings: AccountSetting[];
}

export type CredentialLifetime = 'durable' | 'session';

export interface Registration {
	registrationId: string;
	agentLabel: string;
	connection: string | null;
	userCode: string;
	expiresAt: string;
	credentialLifetime: CredentialLifetime;
	keyModel: string;
}

export interface CommandAccepted {
	id: string;
	correlationId: string;
}

export interface KeyHttp {
	header: string;
	commands: string;
	queries: string;
	events: string;
}

export interface IssuedKey {
	access_token: string;
	token_type: 'apikey';
	tenant_id: string;
	note: string;
	auth_header: string;
	endpoint: string;
	manifest: string;
	events: string;
	http: KeyHttp;
}

export interface AgentKeyIssued extends IssuedKey {
	key_id: string;
	label: string;
}

export interface NodeKeyIssued extends IssuedKey {
	node: string;
}

export type WorkspaceRole = 'owner' | 'admin' | 'member';

export interface WorkspaceEntry {
	workspace_id: string;
	name: string | null;
	role: WorkspaceRole;
	joined_at: string | null;
}

export interface InvitationToMe {
	invitation_id: string;
	workspace_id: string;
	workspace_name: string | null;
	invited_by_email: string | null;
	invited_at: string | null;
	expires_at: string | null;
}

export interface WorkspaceList {
	workspaces: WorkspaceEntry[];
	invitations: InvitationToMe[];
}

export interface WorkspaceMember {
	member_id: string;
	email: string | null;
	role: WorkspaceRole;
	joined_at: string | null;
}

export interface WaitingInvitation {
	invitation_id: string;
	email: string;
	emailed: 'waiting' | 'sent' | 'refused';
	invited_by_email: string | null;
	expires_at: string | null;
}

export interface WorkspacePeople {
	workspace_id: string;
	name: string | null;
	members: WorkspaceMember[];
	invitations: WaitingInvitation[];
}

export interface WorkspacePeopleRead extends WorkspacePeople {
	standing: WorkspaceRole | null;
}

export interface NodeOnboardingScript {
	node: string;
	account: string;
	expires_at: string;
	startup_script: string;
	note: string;
	needs: OnboardingNeed[];
}

export interface OnboardingNeed {
	offer: string;
	model: string | null;
	disk_gib: number;
	memory_gib: number;
}

export interface CommandAnswered<A extends IssuedKey> extends CommandAccepted {
	answer: A;
}

export interface BestFact {
	type: string;
	time: string;
	correlationid?: string;
	data: Record<string, unknown>;
	seq?: number;
}

export interface CloudEventEnvelope {
	id: string;
	type: string;
	time: string;
	source?: string;
	subject?: string;
	correlationid?: string;
	data: Record<string, unknown>;
}

export type LogStream = 'out' | 'err';

export interface JobLogLine {
	seq: number;
	stream: LogStream;
	at: string;
	text: string;
}

export interface JobLogs {
	order: string;
	lines: JobLogLine[];
	next: number;
	complete: boolean;
	dropped_bytes: number;
	kept_until: string | null;
}

export interface Spread {
	avg: number | null;
	max: number | null;
}

export interface JobStatsPoint {
	at: string;
	utilisation_pct: number | null;
	memory_used_bytes: number | null;
	power_w: number | null;
	temperature_c: number | null;
}

export interface JobStats {
	order: Order;
	run_seconds: number;
	billed_seconds: number;
	cost: number;
	currency: string;
	readings_kept: number;
	interval_seconds: number | null;
	summary: {
		utilisation_pct: Spread;
		memory_used_bytes: Spread;
		memory_total_bytes: number | null;
		power_w: Spread;
		temperature_c: { max: number | null };
		energy_j: number | null;
	};
	series: JobStatsPoint[];
}

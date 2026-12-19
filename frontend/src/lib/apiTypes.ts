import type { Admits, DirectoryProvider } from './directory';

export type ComputeApi = 'cuda' | 'rocm' | 'one-api' | 'metal' | 'vulkan' | 'cpu';

export interface Compute {
	api: ComputeApi | string;
	version?: string | null;
}

export interface OwnModel {
	model: string;
	memory_bytes: number;
	compute: Compute;
	disk_bytes: number | null;
	devices: number;
	devices_free: number;
	short_of?: string[];
}

export interface Menu {
	cloud: string;
	charged?: boolean;
	currency: string | null;
	own_models?: OwnModel[];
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
	image_bound_bytes?: number | null;
	image_room_bytes?: number | null;
	download_bytes_per_second?: number | null;
	download_measured_at?: string | null;
	build?: string | null;
	wanted_build?: string | null;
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
	name?: string | null;
	image?: string | null;
	args?: string[] | null;
	inputs?: string[];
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
	gives_up_at?: string | null;
	deadline_seconds: number | null;
	receipt: Receipt | null;
	port?: number | null;
	endpoint?: string | null;
	land?: boolean;
	landed_count?: number;
	exit_code?: number | null;
	landed_bytes?: number;
	landed_store?: { url: string; prefix: string } | null;
	output_state?: OutputState;
	results_set_at?: string | null;
	results_bytes?: number | null;
	billed?: OrderBilled | null;
	node?: string | null;
	device?: string | null;
}

export type OutputState = 'none' | 'pending' | 'stored' | 'failed' | 'forgotten';

export interface OutputFile {
	path: string;
	bytes: number;
	name?: string;
	named?: 'own' | 'made';
}

export interface JobOutput {
	order: string;
	state: OutputState;
	bytes: number | null;
	files: OutputFile[];
	files_truncated: boolean;
	reason: string | null;
	archive?: 'output.tar' | 'output.tar.gz';
	url?: string;
	url_expires_at?: string;
	store?: { url: string; key: string };
	sha256?: string;
	file?: { path: string; bytes: number; range: string | null };
	loadable?: string[];
	expires_at?: string | null;
	expiry?: Expiry;
}

export type Expiry = 'own' | 'account' | 'platform';

export interface OrderResults {
	order: string;
	source: 'set' | 'run' | null;
	markdown: string | null;
	set_at: string | null;
	unread: string | null;
}

export interface AccountModel {
	model: string;
	kind: 'order' | 'upload';
	order: string | null;
	name: string;
	named: 'own' | 'made';
	tags: string[];
	stored_at: string;
	expires_at: string | null;
	expiry: Expiry;
	has_results: boolean;
	files_truncated: boolean;
}

export interface AccountModels {
	models: AccountModel[];
	next: string | null;
	tags: string[];
	cut: boolean;
}

export interface ModelResults {
	model: string;
	source: 'set' | 'run' | 'order' | 'upload' | null;
	markdown: string | null;
	set_at: string | null;
	unread: string | null;
}

export interface OrderBilled {
	seconds: number;
	cost: number;
	cause: 'job' | 'client' | 'node';
}

export interface Workload extends Omit<Order, 'output_state'> {
	node: string | null;
	device: string | null;
	output_state?: OutputState | null;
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

export type TemplateArgumentType = 'integer' | 'number' | 'text' | 'input' | 'choice';

export interface TemplateArgument {
	flag: string;
	title: string;
	description: string;
	type: TemplateArgumentType;
	default: string;
	min: number | null;
	max: number | null;
	choices?: string[] | null;
	example?: TemplateExample | null;
}

export interface TemplateMeasure {
	name: string;
	title: string;
	description: string;
	better: 'higher' | 'lower' | null;
}

export interface OrderTemplate {
	name: string;
	title: string;
	description: string;
	image: string;
	args: string[];
	deadline_seconds: number;
	disk_bytes?: number | null;
	memory_bytes?: number | null;
	arguments?: TemplateArgument[];
	measures?: TemplateMeasure[];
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

export interface ModelScorer {
	name: string;
	title: string;
	description: string;
	image: string;
	loads: string;
	args: string[];
	deadline_seconds: number;
	disk_bytes: number;
	measures: TemplateMeasure[];
	contract: string | null;
}

export interface ModelScore {
	order: string;
	scorer: string | null;
	image?: string;
	model_order: string | null;
	model_path: string | null;
	model_key: string | null;
	eval_key: string | null;
	held_out: number | null;
	phase: string;
	outcome: string | null;
	queued_at: string;
	ended_at: string | null;
	measures: Record<string, number>;
}

export interface StoredModel {
	source: 'order' | 'upload';
	order: string | null;
	key: string;
	path: string;
	bytes: number;
	at: string | null;
	server: string;
	name: string;
	named: 'own' | 'made' | 'key';
}

export interface RunArgument {
	flag: string;
	title: string;
	value: string | null;
}

export interface RunPoint {
	step: number;
	values: Record<string, number>;
}

export interface TrainingRun {
	order: string;
	template: string | null;
	name: string;
	arguments: RunArgument[];
	phase: string;
	outcome: string | null;
	queued_at: string;
	ended_at: string | null;
	points: RunPoint[];
	best: { step: number; value: number } | null;
	cut: boolean;
}

export interface RunTemplate {
	name: string;
	title: string;
	measures: TemplateMeasure[];
}

export interface TrainingRuns {
	runs: TrainingRun[];
	templates: RunTemplate[];
	incomplete?: boolean;
}

export interface Models {
	servers: ModelServer[];
	models: StoredModel[];
	scorers: ModelScorer[];
	scores: ModelScore[];
	scoresUnavailable: boolean;
	evalDefault: string | null;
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
	expires_at?: string | null;
	expiry?: Expiry;
}

export interface StoredOutput {
	order: string;
	bytes: number;
	files?: OutputFile[] | null;
	files_truncated?: boolean | null;
	stored_at?: string;
	expires_at?: string | null;
	expiry?: Expiry;
	image?: string | null;
	args?: string[];
	inputs?: string[];
	read_by?: string[] | null;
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
	nodes: Node[];
	nodesUnavailable?: boolean;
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
	door_registry?: string | null;
}

export type WorkspaceRole = 'owner' | 'admin' | 'member';

export interface WorkspaceEntry {
	workspace_id: string;
	name: string | null;
	role: WorkspaceRole;
	joined_at: string | null;
	orders_queued?: number;
	orders_running?: number;
	machines_onboarding?: number;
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

export interface WorkspaceDirectory {
	provider: DirectoryProvider;
	id: string;
	connected_at: string | null;
}

export interface WorkspacePeople {
	workspace_id: string;
	name: string | null;
	directory?: WorkspaceDirectory | null;
	members: WorkspaceMember[];
	invitations: WaitingInvitation[];
}

export interface WorkspacePeopleRead extends WorkspacePeople {
	standing: WorkspaceRole | null;
	admits: Admits | null;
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
	let_go?: boolean;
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
	measures?: TemplateMeasure[];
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

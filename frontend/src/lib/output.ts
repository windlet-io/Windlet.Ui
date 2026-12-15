import type { JobOutput, OutputState } from './apiTypes';

export type OutputListing = Pick<JobOutput, 'state' | 'bytes' | 'files' | 'files_truncated' | 'reason' | 'archive' | 'expires_at' | 'expiry' | 'store' | 'sha256'> & { loadable: string[] };

export function showsOutput(state: OutputState | undefined): boolean {
	return state !== undefined && state !== 'none';
}

export function listingOf(output: JobOutput): OutputListing {
	return { state: output.state, bytes: output.bytes, files: output.files, files_truncated: output.files_truncated, reason: output.reason, archive: output.archive, expires_at: output.expires_at, expiry: output.expiry, store: output.store, sha256: output.sha256, loadable: output.loadable ?? [] };
}

export function outputNotice(state: OutputState, reason: string | null): string | null {
	switch (state) {
		case 'pending':
			return 'Its node is uploading what the job left in /output.';
		case 'failed':
			return reason ? `Not stored: ${reason}` : 'Not stored.';
		case 'forgotten':
			return reason ? `Deleted: ${reason}.` : 'Deleted with forget-job-output.';
		default:
			return null;
	}
}

export const OUTPUT_MOVES: ReadonlySet<string> = new Set(['OutputsStored', 'OutputFailed', 'OutputForgotten', 'OutputExpired']);

export type ShownOutputState = 'pending' | 'stored' | 'failed';

export const OUTPUT_LABEL: Record<ShownOutputState, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
	stored: { label: 'Stored', tone: 'success' },
	pending: { label: 'Being uploaded', tone: 'warning' },
	failed: { label: 'Not stored', tone: 'danger' }
};

const SHOWN: ReadonlySet<OutputState> = new Set(['pending', 'stored', 'failed']);

export function machineOutputs<T extends { holder: string; output_state?: OutputState | null; ended_at: string | null }>(workloads: T[]): (T & { output_state: ShownOutputState })[] {
	const at = (w: T) => (w.ended_at ? Date.parse(w.ended_at) : Number.POSITIVE_INFINITY);
	return workloads.filter((w): w is T & { output_state: ShownOutputState } => w.holder === 'self' && w.output_state != null && SHOWN.has(w.output_state)).sort((a, b) => at(b) - at(a));
}

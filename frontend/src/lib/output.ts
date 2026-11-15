import type { JobOutput, OutputState } from './apiTypes';

export type OutputListing = Pick<JobOutput, 'state' | 'bytes' | 'files' | 'files_truncated' | 'reason'> & { loadable: string[] };

export function showsOutput(state: OutputState | undefined): boolean {
	return state !== undefined && state !== 'none';
}

export function listingOf(output: JobOutput): OutputListing {
	return { state: output.state, bytes: output.bytes, files: output.files, files_truncated: output.files_truncated, reason: output.reason, loadable: output.loadable ?? [] };
}

export function outputNotice(state: OutputState, reason: string | null): string | null {
	switch (state) {
		case 'pending':
			return 'Its node is uploading what the job left in /output.';
		case 'failed':
			return reason ? `Not stored: ${reason}` : 'Not stored.';
		case 'forgotten':
			return 'Deleted with forget-job-output.';
		default:
			return null;
	}
}

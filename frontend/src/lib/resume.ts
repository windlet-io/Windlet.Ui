import type { EarlierRun, Order, OrderTemplate, RunsShort, StoredOutput } from './apiTypes';
import { baseName, isOrderUuid, namesToAsk } from './models';
import { INPUT_ROOT } from './playground';

export const RESUME_CONTRACTS: readonly string[] = ['1.0'];
export const DIR_PLACEHOLDER = '{dir}';
export const RUNS_READ = 200;
export const RUNS_LISTED = 20;

export function resumes(template: Pick<OrderTemplate, 'contract' | 'resume' | 'resume_file'>): boolean {
	const resume = template.resume;
	return (
		typeof template.contract === 'string' &&
		RESUME_CONTRACTS.includes(template.contract) &&
		Array.isArray(resume) &&
		resume.every((a) => typeof a === 'string') &&
		resume.reduce((n, a) => n + a.split(DIR_PLACEHOLDER).length - 1, 0) === 1 &&
		typeof template.resume_file === 'string' &&
		namesToAsk([template.resume_file]).names.length === 1
	);
}

export function resumeNamesOf(templates: OrderTemplate[]): { names: string[]; cut: boolean } {
	return namesToAsk(templates.filter(resumes).map((t) => t.resume_file!));
}

export function runsOf(orders: Order[], outputs: Pick<StoredOutput, 'order' | 'files' | 'files_truncated'>[], names: string[]): { runs: EarlierRun[]; whole: boolean; unlisted: boolean } {
	const byOrder = new Map(outputs.map((o) => [o.order, o]));
	let whole = true;
	let unlisted = false;
	const runs = orders
		.filter((o) => o.phase === 'ended' && o.output_state === 'stored' && isOrderUuid(o.order))
		.flatMap((o) => {
			const out = byOrder.get(o.order);
			if (!out || !Array.isArray(out.files)) {
				whole = false;
				unlisted = true;
				return [];
			}
			if (out.files_truncated !== false) {
				whole = false;
				unlisted = true;
			}
			const held = names.filter((n) => out.files!.some((f) => baseName(f.path) === n));
			return held.length > 0 ? [{ order: o.order, ended_at: o.ended_at, outcome: o.outcome, files: held }] : [];
		});
	return { runs: runs.slice(0, RUNS_LISTED), whole: whole && runs.length <= RUNS_LISTED, unlisted };
}

export function runsFor(template: Pick<OrderTemplate, 'contract' | 'resume' | 'resume_file'>, runs: EarlierRun[]): EarlierRun[] {
	return resumes(template) ? runs.filter((r) => r.files.includes(template.resume_file!)) : [];
}

export function startFromHint(file: string, listed: number, short: RunsShort): string | null {
	if (short === 'unread') return listed === 0 ? 'Your earlier runs could not be read just now: they show again on the next reading of this page.' : 'Some of your earlier runs could not be read just now: they show again on the next reading of this page.';
	if (short === 'unlisted') return `The files of some of your runs are not all listed, so a run that left a ${file} may be missing here. Your agent reads one run's files with get-job-output, and finds the runs that hold it with get-storage, files_named=${file}.`;
	if (short === 'newest') return listed === 0 ? `No run listed here has left a ${file} to continue, and not all your runs were read. Your agent finds the ones that hold it with get-storage, files_named=${file}.` : `Only your newest runs are listed here. Your agent finds older ones with get-storage, files_named=${file}.`;
	return listed === 0 ? `No run of yours has left a ${file} to continue yet.` : null;
}

export function resumeArgsOf(template: Pick<OrderTemplate, 'resume'>, order: string): string[] {
	return (template.resume ?? []).map((a) => a.replaceAll(DIR_PLACEHOLDER, `${INPUT_ROOT}orders/${order}`));
}

export function outputKeyOf(order: string): string {
	return `orders/${order}/`;
}

export function pickedRun(runs: Pick<EarlierRun, 'order'>[], picked: string): string {
	return runs.some((r) => r.order === picked) ? picked : '';
}

export function continuing(template: Pick<OrderTemplate, 'resume'>, run: string, args: string[], keys: string[]): { args: string[]; keys: string[] } {
	return run ? { args: [...args, ...resumeArgsOf(template, run)], keys: [...keys, outputKeyOf(run)] } : { args, keys };
}

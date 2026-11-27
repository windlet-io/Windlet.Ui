import { describe, expect, it } from 'vitest';
import type { PickTarget } from './catalogue';
import { checkOwn, deadlineFor, fieldOfRefusal, runJobBody, splitCommand, templateFitsTarget, readsNoFile } from './orderForm';

describe('splitCommand', () => {
	it('splits on spaces as a shell would', () => {
		expect(splitCommand('  echo   hello ')).toEqual(['echo', 'hello']);
	});

	it('keeps what is quoted in one argument', () => {
		expect(splitCommand(`python -c "print('hi there')" 'a b' c\\ d`)).toEqual(['python', '-c', "print('hi there')", 'a b', 'c d']);
		expect(splitCommand('say "a \\"b\\" c" ""')).toEqual(['say', 'a "b" c', '']);
	});

	it('is empty for no command, and null for a quote left open', () => {
		expect(splitCommand('   ')).toEqual([]);
		expect(splitCommand('echo "hello')).toBeNull();
	});
});

describe('deadlineFor', () => {
	it('takes the first choice that holds the template, and the longest past them all', () => {
		expect(deadlineFor(300)).toBe(300);
		expect(deadlineFor(301)).toBe(1800);
		expect(deadlineFor(90000)).toBe(43200);
	});
});

describe('checkOwn', () => {
	it('passes an image with or without a command', () => {
		expect(checkOwn('busybox', 'echo hello')).toEqual({});
		expect(checkOwn('busybox', '')).toEqual({});
	});

	it('names each field that is wrong', () => {
		expect(Object.keys(checkOwn(' ', '"')).sort()).toEqual(['command', 'image']);
	});
});

describe('fieldOfRefusal', () => {
	it("finds the field run-job's refusal names, or none", () => {
		expect(fieldOfRefusal('Image does not read as a reference.')).toBe('image');
		expect(fieldOfRefusal('Args pass their bound.')).toBe('command');
		expect(fieldOfRefusal('MaxPricePerSecond leaves no offer: the cheapest is 0.00009.')).toBeNull();
		expect(fieldOfRefusal('The Windlet API did not answer.')).toBeNull();
	});
});

const GB = 1024 ** 3;
const OWN_CARD = { model: 'NVIDIA H100 80GB HBM3', memory_bytes: 80 * GB, compute: { api: 'cuda' }, disk_bytes: null, devices: 1, devices_free: 1 };
const byModel: PickTarget = { kind: 'model', model: OWN_CARD };

describe('the run-job an order form sends', () => {
	const run = { image: 'busybox', args: ['echo', 'hi'], deadlineSeconds: 300 };

	it('names the card picked, and nothing else to run on', () => {
		expect(runJobBody({ kind: 'model', id: 'NVIDIA H100 80GB HBM3' }, run)).toEqual({ action: 'run-job', model: 'NVIDIA H100 80GB HBM3', ...run });
	});
});

describe('templateFitsTarget', () => {
	it('fits a template to an own card by the device memory it needs, and one that names none to any card', () => {
		expect(templateFitsTarget({}, byModel)).toBe(true);
		expect(templateFitsTarget({ memory_bytes: null }, byModel)).toBe(true);
		expect(templateFitsTarget({ memory_bytes: 32 * GB }, byModel)).toBe(true);
		expect(templateFitsTarget({ memory_bytes: 32 * GB }, { kind: 'model', model: { ...OWN_CARD, memory_bytes: 16 * GB } })).toBe(false);
	});
});

describe('the templates the order form offers', () => {
	it('leave out one that reads a file, since the form sends no Inputs: the Playground orders it', () => {
		const input = { flag: '--data', title: 'Text', description: 'What.', type: 'input' as const, default: '/input/a.txt', min: null, max: null };
		const steps = { flag: '--steps', title: 'Steps', description: 'How long.', type: 'integer' as const, default: '5', min: 1, max: 10 };
		expect(readsNoFile({})).toBe(true);
		expect(readsNoFile({ arguments: [steps] })).toBe(true);
		expect(readsNoFile({ arguments: [steps, input] })).toBe(false);
	});
});

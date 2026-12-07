import { describe, expect, it } from 'vitest';
import type { OrderTemplate, TemplateArgument } from './apiTypes';
import { argsWith, cardOf, modelsOn, upModels, runJobOf, ownKeyClash, defaultsOf, exampleFault, inputKeyOf, inputModeOf, isStorageKey, isStored, ownFileFault, ownKeyOf, playable, rangeOf, sliderStep, valueFault } from './playground';

const STEPS: TemplateArgument = { flag: '--max-steps', title: 'Training steps', description: 'How long.', type: 'integer', default: '5000', min: 100, max: 30000 };
const EXAMPLE = { title: 'Shakespeare (1.1 MB)', url: 'https://example.org/v1/input.txt', bytes: 1115394, sha256: 'a'.repeat(64) };
const TEXT: TemplateArgument = { flag: '--input-data-path', title: 'Training text', description: 'What it learns.', type: 'input', default: '/input/shakespeare.txt', min: null, max: null, example: EXAMPLE };
const COUCH: OrderTemplate = {
	name: 'couch',
	title: 'Train a small GPT from scratch',
	description: 'Trains.',
	image: 'ghcr.io/x/couch@sha256:' + 'b'.repeat(64),
	args: ['--input-data-path', '/input/shakespeare.txt', '--output-dir', '/output', '--max-steps', '5000'],
	deadline_seconds: 3600,
	memory_bytes: null,
	arguments: [STEPS, TEXT]
};

describe('the templates the Playground offers', () => {
	it('are those with arguments to change, and no stack', () => {
		const hello: OrderTemplate = { name: 'hello', title: 'Hello', description: 'Says hello.', image: 'busybox', args: ['echo', 'hi'], deadline_seconds: 60, arguments: [] };
		const stack: OrderTemplate = { ...COUCH, name: 'qwen', memory_bytes: 32 * 1024 ** 3 };
		const old: OrderTemplate = { name: 'old', title: 'Old', description: 'From before arguments.', image: 'busybox', args: [], deadline_seconds: 60 };
		expect(playable([hello, COUCH, stack, old]).map((t) => t.name)).toEqual(['couch']);
	});
});

describe('a template\'s args', () => {
	it('start from each argument\'s default', () => {
		expect(defaultsOf(COUCH)).toEqual({ '--max-steps': '5000', '--input-data-path': '/input/shakespeare.txt' });
		expect(argsWith(COUCH, defaultsOf(COUCH))).toEqual(COUCH.args);
	});

	it('take a changed value after its flag and keep every other arg', () => {
		expect(argsWith(COUCH, { '--max-steps': '12000', '--input-data-path': '/input/playground/poems.txt' })).toEqual([
			'--input-data-path',
			'/input/playground/poems.txt',
			'--output-dir',
			'/output',
			'--max-steps',
			'12000'
		]);
	});

	it('are left alone for a flag the template does not explain', () => {
		expect(argsWith(COUCH, { '--output-dir': '/tmp' })).toEqual(COUCH.args);
	});
});

describe('a value of an argument', () => {
	it('of an integer is a whole number within its range', () => {
		expect(valueFault(STEPS, '100')).toBeNull();
		expect(valueFault(STEPS, '30000')).toBeNull();
		for (const v of ['99', '30001', '1.5', '', ' 5', '5e3', '0x10', 'NaN']) expect(valueFault(STEPS, v)).toBe('Training steps is a whole number from 100 to 30000.');
	});

	it('of a number is a plain number within its range', () => {
		const lr: TemplateArgument = { flag: '--lr', title: 'Learning rate', description: 'How fast.', type: 'number', default: '0.001', min: 0.0001, max: 0.01 };
		expect(valueFault(lr, '3e-4')).toBeNull();
		expect(valueFault(lr, '0.02')).toContain('from 0.0001 to 0.01');
		expect(valueFault(lr, 'Infinity')).toContain('is a number');
	});

	it('of an input is a key of the storage under /input', () => {
		expect(valueFault(TEXT, '/input/playground/poems.txt')).toBeNull();
		for (const v of ['/input/', '/input/../etc/passwd', '/input/a//b', '/data/x.txt', '/input/orders/o-1/x']) expect(valueFault(TEXT, v)).toBe('Training text is a file of your storage.');
	});

	it('of a choice is one of its listed values, as written', () => {
		const model = { flag: '--model', title: 'Base model', description: 'Which.', type: 'choice' as const, default: 'small', min: null, max: null, choices: ['small', 'large'] };
		expect(valueFault(model, 'large')).toBeNull();
		for (const v of ['huge', '', 'Small']) expect(valueFault(model, v)).toBe('Base model is one of small, large.');
	});

	it('of text is some text that is not taken for a flag', () => {
		const name: TemplateArgument = { flag: '--name', title: 'Name', description: 'What it is called.', type: 'text', default: 'run', min: null, max: null };
		expect(valueFault(name, 'my run')).toBeNull();
		expect(valueFault(name, '--rm')).not.toBeNull();
		expect(valueFault(name, '')).not.toBeNull();
	});
});

describe('the range an argument shows behind its (i)', () => {
	it('is its bounds and its default, a whole number grouped as the reader reads numbers', () => {
		expect(rangeOf(STEPS, 'en-GB')).toBe('100 to 30,000, 5,000 to start');
		expect(rangeOf({ ...STEPS, type: 'number', min: 0, max: 0.5, default: '0.2' }, 'en-GB')).toBe('0 to 0.5, 0.2 to start');
	});

	it('leaves out a default that is no number, and is none with no bounds', () => {
		expect(rangeOf({ ...STEPS, default: '' }, 'en-GB')).toBe('100 to 30,000');
		expect(rangeOf({ ...STEPS, max: null }, 'en-GB')).toBeNull();
		expect(rangeOf(TEXT, 'en-GB')).toBeNull();
	});
});

describe('the steps of a slider', () => {
	it('divide its range and fall on its default, so both ends and the default are reached', () => {
		expect(sliderStep(STEPS)).toBe(100);
		expect(sliderStep({ ...STEPS, min: 1, max: 10, default: '5' })).toBe(1);
		expect(sliderStep({ ...STEPS, min: 0, max: 1000, default: '500' })).toBe(20);
		expect(sliderStep({ ...STEPS, min: 0, max: 1000, default: '510' })).toBe(10);
		expect(sliderStep({ ...STEPS, min: 0, max: 997, default: '5' })).toBe(1);
	});

	it('are none for an argument with no range or that is not whole', () => {
		expect(sliderStep({ ...STEPS, min: null })).toBeNull();
		expect(sliderStep({ ...STEPS, type: 'number' })).toBeNull();
		expect(sliderStep({ ...STEPS, min: 5, max: 5 })).toBeNull();
	});

	it('land on every value a slider of its range may take', () => {
		const step = sliderStep(STEPS)!;
		expect((STEPS.max! - STEPS.min!) % step).toBe(0);
		expect((Number(STEPS.default) - STEPS.min!) % step).toBe(0);
	});
});

describe('the card an order runs on', () => {
	const cards = [
		{ model: 'RTX 4090', devices_free: 0 },
		{ model: 'RTX 5090', devices_free: 1 }
	];

	it('is the one picked while the menu lists it', () => {
		expect(cardOf(cards, 'RTX 4090')).toBe('RTX 4090');
	});

	it('is the first with a card free when none is picked, or the one picked is gone, and the first otherwise', () => {
		expect(cardOf(cards, '')).toBe('RTX 5090');
		expect(cardOf(cards, 'H100')).toBe('RTX 5090');
		expect(cardOf([{ model: 'RTX 4090', devices_free: 0 }], '')).toBe('RTX 4090');
	});

	it('is none while the menu lists no card', () => {
		expect(cardOf([], 'RTX 5090')).toBe('');
	});
});

describe('a key of the storage', () => {
	it('follows the storage\'s rules, as run-job\'s Inputs takes it', () => {
		expect(isStorageKey('shakespeare.txt')).toBe(true);
		expect(isStorageKey('playground/a_b-c.1.txt')).toBe(true);
		for (const k of ['', '/a', 'a/', 'a//b', './a', 'a/../b', 'my file.txt', 'orders/x', 'é.txt', 'a'.repeat(257), Array(33).fill('a').join('/')]) expect(isStorageKey(k)).toBe(false);
	});

	it('is read from an input\'s value', () => {
		expect(inputKeyOf('/input/shakespeare.txt')).toBe('shakespeare.txt');
		expect(inputKeyOf('/output/x')).toBeNull();
	});

	it('of a file of the person\'s own is its name under playground/, made safe', () => {
		expect(ownKeyOf('poems.txt')).toBe('playground/poems.txt');
		expect(ownKeyOf('My Poems (2).txt')).toBe('playground/My-Poems-2-.txt');
		expect(ownKeyOf('C:\\fakepath\\notes.md')).toBe('playground/notes.md');
		expect(ownKeyOf('..')).toBeNull();
		expect(ownKeyOf('🙂')).toBeNull();
		expect(ownKeyOf('a'.repeat(400))?.length).toBe(256);
	});
});

describe('a file the order reads', () => {
	it('is not sent again once the storage holds it at its size', () => {
		const objects = [{ key: 'shakespeare.txt', bytes: 1115394 }];
		expect(isStored(objects, 'shakespeare.txt', 1115394)).toBe(true);
		expect(isStored(objects, 'shakespeare.txt', 1000)).toBe(false);
		expect(isStored(objects, 'other.txt', 1115394)).toBe(false);
	});

	it('from the example is used only when its size and SHA-256 are the template\'s', () => {
		expect(exampleFault(EXAMPLE, 1115394, 'a'.repeat(64))).toBeNull();
		expect(exampleFault(EXAMPLE, 10, 'a'.repeat(64))).toContain('10 bytes');
		expect(exampleFault(EXAMPLE, 1115394, 'c'.repeat(64))).toContain('SHA-256');
	});

	it('of the person\'s own is 1 B to 1 GiB, with a name a key can hold', () => {
		expect(ownFileFault({ name: 'poems.txt', size: 10 })).toBeNull();
		expect(ownFileFault({ name: 'poems.txt', size: 0 })).toBe('That file is empty.');
		expect(ownFileFault({ name: 'poems.txt', size: 1024 ** 3 + 1 })).toContain('1 GiB');
		expect(ownFileFault({ name: '🙂', size: 10 })).toContain('Name the file');
	});
});

describe('files of the person\'s own for two inputs', () => {
	it('clash when different files would go to one key, naming the second', () => {
		const a = new File(['a'], 'data.txt');
		const b = new File(['b'], 'data.txt');
		expect(ownKeyClash([{ flag: '--train', file: a }, { flag: '--valid', file: b }])).toBe('--valid');
		expect(ownKeyClash([{ flag: '--train', file: a }, { flag: '--valid', file: a }])).toBeNull();
		expect(ownKeyClash([{ flag: '--train', file: a }, { flag: '--valid', file: new File(['b'], 'other.txt') }])).toBeNull();
	});
});

describe('the keypad a phone shows for an argument', () => {
	it('is digits for a whole number, digits with a point for a number, and the keyboard for text or a file', () => {
		expect(inputModeOf(STEPS)).toBe('numeric');
		expect(inputModeOf({ ...STEPS, type: 'number' })).toBe('decimal');
		expect(inputModeOf({ ...STEPS, type: 'text' })).toBeUndefined();
		expect(inputModeOf(TEXT)).toBeUndefined();
	});
});

describe('runJobOf', () => {
	it("orders a template on the picked card with its image, args, inputs and deadline, and the disk it names, so an own card does not ask the platform's default (Windlet.Ui#202)", () => {
		const args = argsWith(COUCH, defaultsOf(COUCH));
		expect(runJobOf({ ...COUCH, disk_bytes: 2147483648 }, 'NVIDIA GeForce RTX 5090', args, ['shakespeare.txt'])).toEqual({
			action: 'run-job',
			model: 'NVIDIA GeForce RTX 5090',
			image: COUCH.image,
			args,
			inputs: ['shakespeare.txt'],
			deadlineSeconds: COUCH.deadline_seconds,
			diskBytes: 2147483648
		});
	});

	it('leaves the disk out for a template that names none', () => {
		expect(runJobOf({ ...COUCH, disk_bytes: null }, 'm', COUCH.args, [])).not.toHaveProperty('diskBytes');
		expect(runJobOf({ ...COUCH, disk_bytes: undefined }, 'm', COUCH.args, [])).not.toHaveProperty('diskBytes');
	});
});

describe('the models a machine trains on', () => {
	it("keeps only the machine's card models, in the menu's order, and every model when no machine is named", () => {
		const menu = [{ model: 'RTX 5090' }, { model: 'A100' }, { model: 'L4' }];
		expect(modelsOn(menu, ['L4', 'RTX 5090'])).toEqual([{ model: 'RTX 5090' }, { model: 'L4' }]);
		expect(modelsOn(menu, [])).toEqual([]);
		expect(modelsOn(menu, null)).toBe(menu);
	});

	it('offers no card whose machines are all down, so nothing is ordered onto a machine that cannot take it', () => {
		expect(upModels([{ model: 'RTX 5090', devices: 0 }, { model: 'L4', devices: 2 }])).toEqual([{ model: 'L4', devices: 2 }]);
	});
});

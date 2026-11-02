import { describe, expect, it } from 'vitest';
import { checkOwn, deadlineFor, fieldOfRefusal, mostItCosts, pickable, splitCommand, templateFits } from './orderForm';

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

describe('pickable', () => {
	it('takes a size that can start now or queue, never one not offered', () => {
		expect(pickable({ offered: true, available_now: true })).toBe(true);
		expect(pickable({ offered: true, available_now: false })).toBe(true);
		expect(pickable({ offered: false, available_now: false })).toBe(false);
	});
});

describe('deadlineFor', () => {
	it('takes the first choice that holds the template, and the longest past them all', () => {
		expect(deadlineFor(300)).toBe(300);
		expect(deadlineFor(301)).toBe(1800);
		expect(deadlineFor(90000)).toBe(43200);
	});
});

describe('templateFits', () => {
	const sizes = [{ name: 'small' }, { name: 'medium' }, { name: 'large' }];

	it('takes a template with no size on any, and one with a size on it or a larger', () => {
		expect(templateFits({}, 'small', sizes)).toBe(true);
		expect(templateFits({ size: 'medium' }, 'small', sizes)).toBe(false);
		expect(templateFits({ size: 'medium' }, 'medium', sizes)).toBe(true);
		expect(templateFits({ size: 'medium' }, 'large', sizes)).toBe(true);
	});

	it('refuses a template whose size is off the menu', () => {
		expect(templateFits({ size: 'gone' }, 'large', sizes)).toBe(false);
	});
});

describe('mostItCosts', () => {
	it('is the price per second over the whole deadline', () => {
		expect(mostItCosts({ price_per_second: 0.00004 }, 300)).toBeCloseTo(0.012, 10);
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
		expect(fieldOfRefusal('The Windlet API did not answer.')).toBeNull();
	});
});

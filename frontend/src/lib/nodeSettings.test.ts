import { describe, expect, it } from 'vitest';
import type { NodeSetting, NodeSettings } from './apiTypes';
import { boundsText, draftDiffers, fieldText, groupId, parseSetting, scaleOf, settingAlreadyAsked, pinnedApart, settingNow, settingsNow, settingsOfGroup } from './nodeSettings';

const GIB = 1024 ** 3;
const MOST_BYTES = 2 ** 50;
const YEAR = 365 * 86400;
const WEEK = 7 * 86400;

const setting = (over: Partial<NodeSetting>): NodeSetting => ({
	name: 'image_bound_bytes',
	group: 'Images',
	label: 'Largest image',
	description: 'The most an image may take.',
	unit: 'bytes',
	minimum: 0,
	maximum: MOST_BYTES,
	value: null,
	set: null,
	pinned: false,
	refused: null,
	...over
});

const bytes = setting({});
const logBound = setting({ name: 'log_bound_bytes', minimum: 1 });
const memory = setting({ name: 'job_memory_bytes', minimum: GIB });
const span = setting({ name: 'pull_longest_seconds', unit: 'seconds', minimum: 1, maximum: YEAR });
const readings = setting({ name: 'readings_seconds', unit: 'seconds', minimum: 1, maximum: 60 });
const kept = setting({ name: 'images_kept_seconds', unit: 'seconds', minimum: 0, maximum: WEEK });
const percent = setting({ name: 'busy_utilisation_percent', unit: 'percent', minimum: 0, maximum: 100 });
const cores = setting({ name: 'cpus', unit: 'cores', minimum: 1, maximum: 4096 });
const flag = setting({ name: 'job_network', unit: 'flag', minimum: 0, maximum: 1 });

const at = (s: NodeSetting, value: number | null) => scaleOf(s, value);

describe('bytes, typed in GiB', () => {
	it('sends whole and fractional GiB as bytes', () => {
		const gib = at(bytes, null);
		expect(gib.many).toBe('GiB');
		expect(parseSetting('32', bytes, gib)).toBe(32 * GIB);
		expect(parseSetting(' 1.5 ', bytes, gib)).toBe(1.5 * GIB);
		expect(parseSetting('.5', bytes, gib)).toBe(GIB / 2);
		expect(parseSetting('0', bytes, gib)).toBe(0);
	});

	it('rounds a fraction that lands between two bytes to the nearest byte, a whole number', () => {
		expect(parseSetting('1.1', bytes, at(bytes, null))).toBe(1181116006);
	});

	it('shows a value in the fewest decimals that send the same bytes back', () => {
		const gib = at(bytes, null);
		expect(fieldText(32 * GIB, gib)).toBe('32');
		expect(fieldText(1.5 * GIB, gib)).toBe('1.5');
		expect(fieldText(64 * 1024 ** 2, gib)).toBe('0.0625');
		expect(fieldText(MOST_BYTES, gib)).toBe('1048576');
	});

	it.each([1, 1023, 123456789, 1181116006, GIB - 1, GIB + 1, 54321 * GIB + 7, MOST_BYTES, MOST_BYTES - 1])('never changes %d bytes on the way to the field and back', (raw) => {
		const gib = at(bytes, raw);
		expect(parseSetting(fieldText(raw, gib), { minimum: 0, maximum: MOST_BYTES }, gib)).toBe(raw);
	});

	it('says the bounds in GiB, and past them sends nothing', () => {
		const gib = at(memory, null);
		expect(parseSetting('0.5', memory, gib)).toBe('Type a value between 1 and 1048576 GiB.');
		expect(parseSetting('1048577', memory, gib)).toBe('Type a value between 1 and 1048576 GiB.');
		expect(parseSetting('1', memory, gib)).toBe(GIB);
		expect(parseSetting('1048576', memory, gib)).toBe(MOST_BYTES);
	});

	it('states a bound smaller than a GiB exactly, so what it says can be typed', () => {
		const gib = at(logBound, null);
		const said = boundsText(logBound, gib);
		expect(said).toBe('Type a value between 0.000000001 and 1048576 GiB.');
		expect(parseSetting('0.000000001', logBound, gib)).toBe(1);
		expect(parseSetting('0', logBound, gib)).toBe(said);
	});

	it('refuses a number too long to be held exactly', () => {
		expect(parseSetting('9'.repeat(40), bytes, at(bytes, null))).toBe('Type a value between 0 and 1048576 GiB.');
	});
});

describe('what a person may type', () => {
	it.each(['', '   ', 'lots', '-1', '1e9', '1.2.3', '0x10', '1,5,0', '1 000', 'Infinity', 'NaN'])('refuses %j in words', (text) => {
		expect(parseSetting(text, bytes, at(bytes, null))).toBe('Write a number, such as 1.5.');
	});

	it('takes a comma for the decimal point, as a phone keyboard may only offer one', () => {
		expect(parseSetting('1,5', bytes, at(bytes, null))).toBe(1.5 * GIB);
		expect(parseSetting('0,0625', bytes, at(bytes, null))).toBe(64 * 1024 ** 2);
	});

	it('refuses a comma and three digits, which could be a thousand or a fraction, rather than guess', () => {
		expect(parseSetting('1,000', bytes, at(bytes, null))).toBe('Write it without a comma: a comma and three digits could be a thousand or a fraction.');
	});

	it('holds a whole unit to whole numbers, in its own word', () => {
		expect(parseSetting('1.5', cores, at(cores, 2))).toBe('Write a whole number of cores.');
		expect(parseSetting('1.5', span, at(span, 90))).toBe('Write a whole number of seconds.');
		expect(parseSetting('12.5', percent, at(percent, 2))).toBe('Write a whole number of percent.');
	});
});

describe('seconds, in the unit that reads best', () => {
	it('picks the largest unit the value divides by', () => {
		expect(at(span, 2 * 86400).many).toBe('days');
		expect(at(span, 3 * 3600).many).toBe('hours');
		expect(at(span, 5 * 60).many).toBe('minutes');
		expect(at(span, 90).many).toBe('seconds');
	});

	it('keeps seconds when there is no value to read it from', () => {
		expect(at(span, null).many).toBe('seconds');
		expect(at(kept, 0).many).toBe('seconds');
	});

	it('never picks a unit the bounds leave no room to type in', () => {
		expect(at(readings, 60).many).toBe('seconds');
		expect(at(kept, 86400).many).toBe('hours');
	});

	it('sends the seconds of what was typed, fractions of a larger unit included', () => {
		expect(parseSetting('5', span, at(span, 300))).toBe(300);
		expect(parseSetting('1.5', span, at(span, 3600))).toBe(5400);
		expect(parseSetting('2', span, at(span, 86400))).toBe(172800);
	});

	it('says the bounds in the unit typed', () => {
		const minutes = at(span, 300);
		expect(parseSetting('525601', span, minutes)).toBe('Type a value between 0.02 and 525600 minutes.');
		expect(parseSetting('0.02', span, minutes)).toBe(1);
		expect(parseSetting('61', readings, at(readings, 5))).toBe('Type a value between 1 and 60 seconds.');
	});

	it('round-trips what it shows', () => {
		for (const raw of [1, 59, 60, 90, 3600, 5400, 86400, YEAR]) {
			const scale = at(span, raw);
			expect(parseSetting(fieldText(raw, scale), span, scale)).toBe(raw);
		}
	});
});

describe('settingNow', () => {
	it('reads a flag as on or off', () => {
		expect(settingNow(flag, 1)).toBe('On');
		expect(settingNow(flag, 0)).toBe('Off');
	});

	it('says so when the node said nothing of it', () => {
		expect(settingNow(flag, null)).toBe('not said');
		expect(settingNow(bytes, null)).toBe('not said');
	});

	it('reads bytes in GiB, a part of one with its figures kept', () => {
		expect(settingNow(bytes, 32 * GIB, 'en-GB')).toBe('32 GiB');
		expect(settingNow(bytes, 1.5 * GIB, 'en-GB')).toBe('1.5 GiB');
		expect(settingNow(bytes, 64 * 1024 ** 2, 'en-GB')).toBe('0.0625 GiB');
		expect(settingNow(bytes, 0, 'en-GB')).toBe('0 GiB');
	});

	it('reads spans and counts in their words, one in the singular', () => {
		expect(settingNow(span, 3600, 'en-GB')).toBe('1 hour');
		expect(settingNow(span, 300, 'en-GB')).toBe('5 minutes');
		expect(settingNow(span, 90, 'en-GB')).toBe('90 seconds');
		expect(settingNow(cores, 1, 'en-GB')).toBe('1 core');
		expect(settingNow(cores, 2048, 'en-GB')).toBe('2,048 cores');
		expect(settingNow(percent, 40, 'en-GB')).toBe('40%');
	});
});

describe('the groups', () => {
	it('makes an id a tab and a link can use from a group', () => {
		expect(groupId('Sharing with your own use')).toBe('sharing-with-your-own-use');
		expect(groupId('Reporting and updates')).toBe('reporting-and-updates');
	});

	it('lists a group by what it holds', () => {
		expect(settingsOfGroup([bytes, setting({ name: 'busy', group: 'Sharing with your own use' })], 'Images')).toEqual([bytes]);
	});

	it("sets apart what the machine's env file pins, which is read here and never changed, keeping each side's order (Windlet.Ui#229)", () => {
		const pinnedFlag = setting({ name: 'update_check', unit: 'flag', pinned: true });
		const pinnedBytes = setting({ name: 'image_bound_bytes', pinned: true });
		expect(pinnedApart([pinnedFlag, bytes, pinnedBytes, flag])).toEqual({ changeable: [bytes, flag], pinned: [pinnedFlag, pinnedBytes] });
		expect(pinnedApart([bytes])).toEqual({ changeable: [bytes], pinned: [] });
	});
});

describe('draftDiffers', () => {
	it('is a change when it differs from what is recorded', () => {
		expect(draftDiffers('8', '4', undefined)).toBe(true);
		expect(draftDiffers(' 4 ', '4', undefined)).toBe(false);
	});

	it('never takes an empty field', () => {
		expect(draftDiffers('  ', '4', undefined)).toBe(false);
		expect(draftDiffers('', '4', 8)).toBe(false);
	});

	it('takes any number while a change is on its way, a reset included, since what it leaves is not known yet', () => {
		expect(draftDiffers('4', '4', 8)).toBe(true);
		expect(draftDiffers('8', '8', null)).toBe(true);
	});
});

describe('settingAlreadyAsked', () => {
	it('compares with what is recorded when nothing is on its way', () => {
		expect(settingAlreadyAsked(1, 1, undefined)).toBe(true);
		expect(settingAlreadyAsked(0, 1, undefined)).toBe(false);
	});

	it('compares with the change on its way, so turning it straight back is sent', () => {
		expect(settingAlreadyAsked(0, 0, 1)).toBe(false);
		expect(settingAlreadyAsked(1, 0, 1)).toBe(true);
		expect(settingAlreadyAsked(1, 1, null)).toBe(false);
	});
});

describe('settingsNow', () => {
	const read: NodeSettings = {
		node: 'lab-a',
		takes_settings: true,
		waiting: false,
		groups: ['Images'],
		settings: [setting({ value: 10, set: 20, pinned: true, refused: 'old words' }), setting({ name: 'disk_floor_bytes', value: 5, set: null })]
	};

	it('lays what the node said, live, over the read, and keeps what the account set', () => {
		const now = settingsNow(read, { values: { image_bound_bytes: 20 }, pinned: [], refused: { disk_floor_bytes: 'past the disk' }, waiting: true });
		expect(now.waiting).toBe(true);
		expect(now.settings[0]).toMatchObject({ value: 20, set: 20, pinned: false, refused: null });
		expect(now.settings[1]).toMatchObject({ value: null, set: null, pinned: false, refused: 'past the disk' });
	});

	it('takes settings no more once the node says it takes none', () => {
		const now = settingsNow(read, null);
		expect(now.takes_settings).toBe(false);
		expect(now.waiting).toBe(false);
		expect(now.settings[0]).toMatchObject({ value: null, pinned: false, refused: null });
	});

	it('leaves the read as it is while the node has told nothing of them', () => {
		expect(settingsNow(read, undefined)).toBe(read);
	});
});

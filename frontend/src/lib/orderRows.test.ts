import { describe, expect, it } from 'vitest';
import { argsLine, argsText, cardOf, cardsFree, emailsOf, imageName, inputLinkOf, placedBy, runningSub, shortOrderId, whyOf } from './orderRows';

const OWN = { asked: 'own', accepted: [{ offer: 'own', model: 'NVIDIA GeForce RTX 5090', price_per_second: 0 }], offer: 'own', model: 'NVIDIA GeForce RTX 5090', price_per_second: 0, currency: 'EUR' };
const ME = 'me-0001';
const MARIA = 'maria-0002';
const emails = emailsOf([
	{ member_id: ME, email: 'me@example.test', role: 'owner', joined_at: null },
	{ member_id: MARIA, email: 'maria@example.test', role: 'member', joined_at: null }
]);

describe('what an order read (Windlet.Ui#235)', () => {
	const order = '0b0e6f3a-5d2c-4e1b-9a7f-3c1d2e4f5a6b';

	it('leads a stored key and a prefix to Storage, showing only it', () => {
		expect(inputLinkOf('acc', 'data/train set.jsonl')).toEqual({ key: 'data/train set.jsonl', label: 'data/train set.jsonl', href: '/accounts/acc/storage?under=data%2Ftrain%20set.jsonl', title: 'This file, in Storage' });
		expect(inputLinkOf('acc', 'data/').title).toBe('The files under this prefix, in Storage');
	});

	it("names a file of the team's own store with no link, since Windlet never holds it", () => {
		expect(inputLinkOf('acc', 'store:data/train.csv')).toEqual({ key: 'store:data/train.csv', label: 'data/train.csv', href: null, title: "In your team's own store, read by the node; Windlet never holds it" });
	});

	it("leads an earlier order's output to that order", () => {
		expect(inputLinkOf('acc', `orders/${order}/`)).toEqual({ key: `orders/${order}/`, label: "order 0b0e6f3a's output", href: `/accounts/acc/orders/${order}`, title: 'The earlier order whose output it read' });
	});
});

describe("an order's row on the overview (Windlet.Ui#230)", () => {
	it('shortens an order id to its first eight characters, the link still the whole order', () => {
		expect(shortOrderId('7b598eae-527e-4f97-b599-4dd7b7bc9fa9')).toBe('7b598eae');
		expect(shortOrderId('o-0901')).toBe('o-0901');
	});

	it('names what ran by its image, without its registry and path, and a digest by its first twelve', () => {
		expect(imageName('registry.windlet.io/synion/trainer:2026-11-25')).toBe('trainer:2026-11-25');
		expect(imageName('busybox:1.37')).toBe('busybox:1.37');
		expect(imageName('ghcr.io/team/bench@sha256:0123456789abcdef0123')).toBe('bench@0123456789ab');
		expect(imageName(null)).toBeNull();
		expect(imageName('')).toBeNull();
	});

	it('tells orders of one image apart by their args, a long path by its last two parts (Windlet.Ui#261)', () => {
		expect(argsLine(['--data', '/input/data/synion/20261209-blog-eval', '--epochs', '0'])).toBe('--data …/synion/20261209-blog-eval --epochs 0');
		expect(argsLine(['--init-adapter', '/input/orders/57a2f42c-d4a3-45e3-9bce-db1cae853b55/20261125-173005/adapter.pt'])).toBe('--init-adapter …/20261125-173005/adapter.pt');
		expect(argsLine(['--output-dir', '/output', 'a b'])).toBe('--output-dir /output "a b"');
		expect(argsLine([])).toBeNull();
		expect(argsLine(null)).toBeNull();
		expect(argsLine(undefined)).toBeNull();
	});

	it('keeps a flag joined to its path by = and shows an empty arg, so two rows never read alike', () => {
		expect(argsLine(['--data=/input/data/synion/20261209-blog-eval'])).toBe('--data=…/synion/20261209-blog-eval');
		expect(argsLine(['--tag', '', '--epochs', '3'])).toBe('--tag "" --epochs 3');
		expect(argsText(['--tag', ''])).toBe('--tag ""');
	});

	it('keeps what comes before a long path, a key= or the scheme and host of a URL, and leaves an arg with a space whole', () => {
		expect(argsLine(['data=/input/data/a/b/20261209-blog-eval'])).toBe('data=…/b/20261209-blog-eval');
		expect(argsLine(['https://store.example.test/bucket/x/y/z.json'])).toBe('https://store.example.test…/y/z.json');
		expect(argsLine(['cd /work/a/b && make -C /x/y/z all'])).toBe('"cd /work/a/b && make -C /x/y/z all"');
	});

	it('caps a long arg and a long line on the row, the whole left to the order page', () => {
		const prompt = 'Explain how an aggregate keeps its invariants when two commands race for the same stream';
		expect(argsLine(['--prompt', prompt])).toBe(`--prompt "${prompt.slice(0, 38)}…`);
		expect(argsLine(Array.from({ length: 40 }, (_, i) => `--k${i}`))!.length).toBe(120);
		expect(argsText(['--prompt', prompt])).toBe(`--prompt "${prompt}"`);
	});

	it('never cuts a character in two', () => {
		expect(argsLine([`${'a'.repeat(38)}😀😀`])).toBe(`${'a'.repeat(38)}😀😀`);
		expect(argsLine([`${'a'.repeat(38)}😀😀😀`])).toBe(`${'a'.repeat(38)}😀…`);
	});

	it('writes the args whole on the order page, quoting one with a space', () => {
		expect(argsText(['--data', '/input/data/synion/20261209-blog-eval', 'a b'])).toBe('--data /input/data/synion/20261209-blog-eval "a b"');
		expect(argsText([])).toBeNull();
	});

	it('says who placed it as list-workspace-members names them, and You for the person reading', () => {
		expect(placedBy({ ordered_by: MARIA, ordered_by_kind: 'agent', ordered_by_key: 'k-1', ordered_by_key_label: 'best-cli on bdd' }, emails, ME)).toEqual({ who: 'maria@example.test', how: 'Their agent, key best-cli on bdd' });
		expect(placedBy({ ordered_by: ME, ordered_by_kind: 'agent', ordered_by_key: 'k-2', ordered_by_key_label: null }, emails, ME)).toEqual({ who: 'You', how: 'Your agent, a key with no label' });
		expect(placedBy({ ordered_by: ME, ordered_by_kind: 'person', ordered_by_key: null }, emails, ME)).toEqual({ who: 'You', how: 'On a page' });
		expect(placedBy({ ordered_by: 'gone-0003', ordered_by_kind: 'agent', ordered_by_key: null }, emails, ME)).toEqual({ who: 'Another member', how: 'Their agent' });
	});

	it('says nothing of who for an order taken before senders were recorded', () => {
		expect(placedBy({}, emails, ME)).toBeNull();
		expect(placedBy({ ordered_by: null, ordered_by_kind: null }, emails, ME)).toBeNull();
	});

	it("names the card it ran on: an own card's model, else what the receipt names", () => {
		expect(cardOf({ size: null, receipt: OWN })).toBe('NVIDIA GeForce RTX 5090');
		expect(cardOf({ size: 'small', receipt: { size: 'small', price_per_second: 0.001, currency: 'EUR' } })).toBe('small');
		expect(cardOf({ size: 'small', receipt: null })).toBe('small');
		expect(cardOf({ size: null, receipt: null })).toBe('—');
	});

	it('says why an ended order did not finish, a stopped one included, and nothing for one that finished or has not ended', () => {
		expect(whyOf({ outcome: 'failed', reason: 'exit 1' })).toBe('exit 1');
		expect(whyOf({ outcome: 'lost', reason: 'node lost' })).toBe('node lost');
		expect(whyOf({ outcome: 'stopped', reason: 'Stopped by its sender.' })).toBe('Stopped by its sender.');
		expect(whyOf({ outcome: 'finished', reason: 'done' })).toBeNull();
		expect(whyOf({ outcome: null, reason: 'requeued' })).toBeNull();
		expect(whyOf({ outcome: 'failed', reason: null })).toBeNull();
	});

	it('says under Running now how many more orders wait or get ready', () => {
		expect(runningSub(3, 1)).toBe('2 more waiting or getting ready');
		expect(runningSub(1, 1)).toBe('orders running on a card');
		expect(runningSub(0, 0)).toBe('orders running on a card');
	});

	it("counts the team's cards free now across its machines, and none when it has no own card", () => {
		const card = { model: 'RTX 5090', memory_bytes: 1, compute: { api: 'cuda', version: '13.0' }, disk_bytes: null };
		expect(cardsFree({ own_models: [{ ...card, devices: 1, devices_free: 0 }, { ...card, model: 'A100', devices: 2, devices_free: 2 }] })).toEqual({ free: 2, total: 3 });
		expect(cardsFree({ own_models: [] })).toBeNull();
		expect(cardsFree(null)).toBeNull();
	});
});

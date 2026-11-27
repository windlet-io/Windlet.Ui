import { describe, expect, it } from 'vitest';
import type { OwnModel } from './apiTypes';
import { targetOf } from './catalogue';

const card: OwnModel = { model: 'NVIDIA GeForce RTX 5090', memory_bytes: 32 * 1024 ** 3, compute: { api: 'cuda', version: '12.8' }, disk_bytes: null, devices: 1, devices_free: 1 };

describe('a pick', () => {
	it("finds the card it names among the team's own", () => {
		expect(targetOf({ own_models: [card] }, { kind: 'model', id: card.model })).toEqual({ kind: 'model', model: card });
	});

	it('is nothing for a card that is not there', () => {
		expect(targetOf({ own_models: [card] }, { kind: 'model', id: 'NVIDIA A100' })).toBeNull();
		expect(targetOf({}, { kind: 'model', id: card.model })).toBeNull();
	});
});

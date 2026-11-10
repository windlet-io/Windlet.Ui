import { isRedirect, type RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AccountNodes, AccountView, NodeDetail, NodeKeyIssued, Usage } from '#lib/apiTypes.js';
import { forgetMockState } from '#lib/server/mockData.js';
import { MOCK_ACCOUNT_ID } from '#lib/mockFixtures.js';
import * as host from './host/+server';
import * as hostKeys from './host/keys/+server';
import * as hostNode from './host/nodes/[id]/+server';
import * as hostUsage from './host/usage/+server';
import * as oldNodes from './nodes/+server';
import * as oldNode from './nodes/[id]/+server';

vi.mock('$app/env/private', () => ({
	MOCK_MODE: 'true',
	WINDLET_API_URL: '',
	SITE_URL: '',
	BEST_ENDPOINT: '',
	HANKO_API_URL: ''
}));

const A = `/accounts/${MOCK_ACCOUNT_ID}`;

function eventFor(path: string, params: Record<string, string> = {}, body?: unknown): RequestEvent {
	const url = new URL(`https://windlet.example${A}${path}`);
	return {
		params: { accountId: MOCK_ACCOUNT_ID, ...params },
		locals: { isAuthenticated: true, accountId: MOCK_ACCOUNT_ID, userEmail: '' },
		url,
		fetch: vi.fn(),
		cookies: { get: () => 'jwt-1' },
		request: new Request(url, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
	} as unknown as RequestEvent;
}

async function redirectOf(answer: () => unknown): Promise<{ status: number; location: string }> {
	try {
		await answer();
	} catch (thrown) {
		if (isRedirect(thrown)) return { status: thrown.status, location: thrown.location };
		throw thrown;
	}
	throw new Error('no redirect');
}

afterEach(() => {
	forgetMockState();
});

describe('the node pages, moved into the host space', () => {
	it('answer 308 from their old place to their new one, the node named', async () => {
		expect(await redirectOf(() => oldNodes.GET(eventFor('/nodes') as Parameters<typeof oldNodes.GET>[0]))).toEqual({ status: 308, location: `${A}/host` });
		expect(await redirectOf(() => oldNode.GET(eventFor('/nodes/node-a1', { id: 'node-a1' }) as Parameters<typeof oldNode.GET>[0]))).toEqual({
			status: 308,
			location: `${A}/host/nodes/node-a1`
		});
	});

	it('read the nodes the account hosts and one of them under host', async () => {
		const nodes = (await (await host.GET(eventFor('/host') as Parameters<typeof host.GET>[0])).json()) as AccountNodes;
		expect(nodes.nodes.map((n) => n.name)).toContain('node-a1');
		const one = (await (await hostNode.GET(eventFor('/host/nodes/node-a1', { id: 'node-a1' }) as Parameters<typeof hostNode.GET>[0])).json()) as NodeDetail;
		expect(one.node.name).toBe('node-a1');
	});

	it('read who used them over a period under host, as the bill reads the usage', async () => {
		const usage = (await (await hostUsage.GET(eventFor('/host/usage?from=2026-11-03T00:00:00Z') as Parameters<typeof hostUsage.GET>[0])).json()) as Usage;
		expect(Array.isArray(usage.jobs)).toBe(true);
		expect(usage.window_seconds).toBeGreaterThan(0);
		expect(usage.nodes?.[0]?.gpus[0]).toMatchObject({ device: 'gpu-0', model: 'NVIDIA GeForce RTX 5090' });
		expect(usage.members?.[0]?.kind).toBe('person');
		const day = (await (await hostUsage.GET(eventFor(`/host/usage?from=${new Date(Date.now() - 86_400_000).toISOString()}`) as Parameters<typeof hostUsage.GET>[0])).json()) as Usage;
		expect(day.window_seconds).toBeCloseTo(86_400, -2);
		expect(day.nodes![0]!.seconds).toBeLessThan(usage.nodes![0]!.seconds);
		expect(day.members![0]!.seconds).toBeLessThanOrEqual(day.nodes![0]!.seconds);
		const bill = (await (await hostUsage.GET(eventFor('/host/usage') as Parameters<typeof hostUsage.GET>[0])).json()) as Usage;
		expect([bill.window_seconds, bill.nodes]).toEqual([null, null]);
	});

	it('register a node and revoke its key from Node keys, which reads the keys', async () => {
		const registered = await hostKeys.POST(eventFor('/host/keys', {}, { action: 'register-node', node: 'lab-a' }) as Parameters<typeof hostKeys.POST>[0]);
		expect(registered.status).toBe(201);
		expect(((await registered.json()) as { answer: NodeKeyIssued }).answer.node).toBe('lab-a');
		const read = async () => ((await (await hostKeys.GET(eventFor('/host/keys') as Parameters<typeof hostKeys.GET>[0])).json()) as AccountView).keys;
		expect((await read()).map((k) => k.node)).toContain('lab-a');
		const revoked = await hostKeys.POST(eventFor('/host/keys', {}, { action: 'revoke-node-key', node: 'lab-a' }) as Parameters<typeof hostKeys.POST>[0]);
		expect(revoked.status).toBe(201);
		expect((await read()).map((k) => k.node)).not.toContain('lab-a');
	});
});

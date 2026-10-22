import type { RequestHandler } from './$types';
import { getApiHostRoot, isMockMode, json } from '#lib/server/utils.js';

export const GET: RequestHandler = async ({ fetch }) => {
	if (isMockMode()) return json({ ok: true });
	const root = getApiHostRoot();
	if (!root) return json({ ok: false });
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 4000);
	try {
		const res = await fetch(`${root}/healthz`, { signal: controller.signal });
		return json({ ok: res.ok });
	} catch {
		return json({ ok: false });
	} finally {
		clearTimeout(timeout);
	}
};

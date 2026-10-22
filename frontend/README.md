# Windlet.Ui frontend

SvelteKit 3, Vite 8, Svelte 5 runes, TypeScript 6, adapter-node 6; Node 22.17 or later. Kit's configuration lives in
`vite.config.ts` (the `sveltekit({ … })` options); there is no `svelte.config.js`.

```bash
npm ci
cp .env.example .env
npm run dev          # http://localhost:5199
npm run check        # svelte-check
npm test             # vitest
npm run build        # adapter-node output in build/
```

With `MOCK_MODE=true` the server skips Hanko, signs you in as the fixed mock tenant and serves fixtures; the browser
replays a scripted run (a machine admitted, a job queued, pulling, running and finished on its RTX 5090) through the
same live-update handlers the SignalR hub will call. Open http://localhost:5199/tenants.

Adding a package: npm 10 crashes resolving vitest's optional peers (`Cannot read properties of null (reading
'edgesOut')`); `npx npm@11 install <pkg>` works, and `npm ci` from the lockfile is unaffected.

The repo's contract is [`../.github/instructions/general.instructions.md`](../.github/instructions/general.instructions.md).

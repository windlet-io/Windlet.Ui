# Windlet.Ui frontend

SvelteKit 3, Vite 8, Svelte 5 runes, TypeScript 6, adapter-node 6; Node 24 and npm 11. Kit's configuration lives in
`vite.config.ts` (the `sveltekit({ … })` options); there is no `svelte.config.js`.

```bash
npm ci
cp .env.example .env
npm run dev          # http://localhost:5182
npm run check        # svelte-check
npm test             # vitest
npm run build        # adapter-node output in build/
```

With `MOCK_MODE=true` the server skips Hanko, signs you in as the fixed mock account and serves the fixtures, which
are the UI's statement of what the Windlet API must serve; the account's event stream replays a scripted run (the
account's node coming up, and the account's own order placed on it, queued, pulling, running and finished, then a second order running on it when the
node is lost and the platform fails that order) as
CloudEvents over SSE, the way the API will send them. Open http://localhost:5182/ for the landing page and
http://localhost:5182/accounts for the account.

Against the Windlet API, set `MOCK_MODE=false` and `WINDLET_API_URL` to the API's origin, with no path
(`http://localhost:5180` for a local `dotnet run`). The server reads the API's `/.well-known/best` and each account's
manifest once, and runs the queries, the commands and the event stream at the endpoints they name, as an agent does.
The dev server runs on 5182, in Windlet's block of local ports (5180-5189), clear of the Sudio and DotQuant testbeds that
share the machine, and because the API's Development settings put the site there: the verification URI it hands agents,
and its terms and privacy links, point at `http://localhost:5182`. Signing in needs a Hanko project that allows that
origin, DotQuanto Local on the workspace testbed; its API URL goes in `HANKO_API_URL` and `VITE_HANKO_API_URL` here and
in the API's `JwtSettings`. The workspace testbed (`Windlet.Api/TESTBED.md`) starts this server so, against the API on
5180, with every one of those set.

`vitest.client.ts` imports only types from vitest. On Windows, Vitest's loader of an environment file turns the `?v=`
query Vite puts on a package that file imports into `%3Fv=`, and the worker fails to start with `Cannot find module
vitest/dist/runtime.js?v=…`.

On Windows, so that its install leaves `node_modules` under the testbed's dev server alone, `scripts/gate.sh` run from
Git Bash takes `git archive HEAD` to a temporary folder, runs its check, test and build there in a `node:24` container
(`--cpus 4 --memory 4g`) and its image step on the host: on Windows the gate gates what is committed, not the working
tree, so commit first. Its last line is the verdict; the container's own `GATE` lines come before it. A run of
several steps installs once: `bash scripts/gate.sh check test`.

The repo's contract is [`../.github/instructions/general.instructions.md`](../.github/instructions/general.instructions.md).

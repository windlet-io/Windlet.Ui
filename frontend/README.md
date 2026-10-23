# Windlet.Ui frontend

SvelteKit 3, Vite 8, Svelte 5 runes, TypeScript 6, adapter-node 6; Node 24 and npm 11. Kit's configuration lives in
`vite.config.ts` (the `sveltekit({ … })` options); there is no `svelte.config.js`.

```bash
npm ci
cp .env.example .env
npm run dev          # http://localhost:5173
npm run check        # svelte-check
npm test             # vitest
npm run build        # adapter-node output in build/
```

With `MOCK_MODE=true` the server skips Hanko, signs you in as the fixed mock account and serves the fixtures, which
are the UI's statement of what the Windlet API must serve; the account's event stream replays a scripted run (the
account's node coming up, and the account's own order placed on it, queued, pulling, running and finished, then a second order running on it when the
node is lost and the platform fails that order) as
CloudEvents over SSE, the way the API will send them. Open http://localhost:5173/ for the public menu and
http://localhost:5173/accounts for the account.

Against the Windlet API, set `MOCK_MODE=false` and `WINDLET_API_URL` to the API's origin, with no path
(`http://localhost:5180` for a local `dotnet run`). The server reads the API's `/.well-known/best` and each account's
manifest once, and runs the queries, the commands and the event stream at the endpoints they name, as an agent does.
The dev server runs on 5173 because the API's Development settings put the site there: the verification URI it hands
agents, and its terms and privacy links, point at `http://localhost:5173`. Signing in needs a Hanko project whose app
URL is that origin; its API URL goes in `HANKO_API_URL` and `VITE_HANKO_API_URL` here and in the API's `JwtSettings`.

The repo's contract is [`../.github/instructions/general.instructions.md`](../.github/instructions/general.instructions.md).

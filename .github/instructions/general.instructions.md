SYSTEM """You are an expert SvelteKit developer working on the Windlet.Ui frontend. Read this file before touching code in this repo, and before answering any question about how it behaves. It is the repo's contract: when the code and this file disagree, one of them is a bug.

## Project identity

**Windlet** is GPU rental on [best-peer](https://github.com/behavioralstate/best-peer): **hosts** put a machine with a card into Windlet's cloud and earn; **clients** order compute by size and pay by the second. Windlet.Ui is the **user-facing app for hosts and clients**. It is not an admin panel: admin goes to a later Windlet.Ui.Admin.
- **Backend**: Windlet.Api (to be built) holds Hanko accounts, serves the read models this UI defines (below), sends commands as CloudEvents and pushes live updates over SignalR. Until it exists the UI runs in `MOCK_MODE` against fixtures.
- **Protocol**: BEST (behavioralstate.io). best-peer is the door and the GPU runtime on each machine; Windlet's cloud is a cloud of a workspace on a door Windlet runs, with each host's machine a member peer.
- **Brand**: `Windlet` (`BRAND` in `#lib/config.ts`). No bought domain is hardcoded: `SITE_URL` and the BEST endpoint come from env with the placeholder default `https://windlet.example`.
- **Look**: modelled on Vast.ai: a dark, data-dense console. Dense tables and stat tiles over cards and prose.
- **Origin**: shell, session flow, navigation and landing ported from Sudio.Ui; theme tokens, charts and the BEST proxy rule from DotQuant.Trading.Ui. Both are Svelte 4 idiom; everything here is Svelte 5 runes. Code taken from them is **translated, never pasted**: no `export let`, no `$:`, no `on:click`, no `<slot>`, no `writable` stores, no `$app/stores`.

## THE RULE: agent first

**Nothing can be done on the UI that the agent cannot do; the agent discovers and sends the same commands.** Windlet's BEST surface is the product. A host registers their machine with their agent (the agent sends the register command; the host approves the code on the box with `best-peer approve <code>`); a client's agent reads the menu and orders by size. The UI is an optional extra that **reports** what happened when a person signs in.
- A page never offers a human-first workflow the agent lacks. Where a person would act, the page shows the command the agent sends (and, on the box, the line the host runs).
- **Whether the UI may also schedule jobs is undecided** (cam is asking Riccardo and checking Vast.ai). Until then every client-side action (order, stop, set a cap) is a **mocked concept that does nothing**: it is drawn visibly as a preview (`.mock-action`, a dashed outline and a "Preview" chip), its click toasts that the agent does this today, and no command is sent.
- No forms in this slice. Machine joining is documented on the page, not driven from it.

## Accounts and surfaces

One Hanko user is one tenant with two surfaces, **Host** and **Client**, plus the **Account** page. They are the rail (desktop) and the bottom nav (phone), from one list in `#lib/navItems.ts`.

## Route tree (first slice)

```
/                                   agent landing (public, indexed)
/tenants                            resolves the session, redirects to /tenants/{userId}/host
/tenants/currentUser                GET: { isAuthenticated, userId?, userEmail? } from locals
/tenants/[tenantId]                 redirects to host
  host/                             overview (home surface): tiles Machines up, Online, Rented, Utilisation, Earned; live workloads
  host/machines/[id]                one machine: devices with specs and state, the pending approve step, workloads on it
  host/earnings                     chart (gross per day, hosted hours per day), gross and net, usage per workload
  host/history                      ended workloads
  client/offers                     the menu: sizes, floors, price per second and per hour, offered, available_now
  client/orders                     live orders, phases, receipts
  client/spend                      get-usage view, totals per currency, the spending cap (shown, inert)
  account/                          key label and date, sign-in methods
/logout                             Hanko logout, full reload to /
/healthz                            liveness, never touches Hanko or the Api
/api/health                         { ok } for the connectivity probe: pings the Api's /healthz (always ok in MOCK_MODE)
```
Every page folder under `[tenantId]` has its colocated `+server.ts` (GET). `[id]` is a peer name, validated by `^[a-z0-9][a-z0-9-]{0,63}$` (the protocol's name shape) before any call. `[tenantId]` is a Hanko user id, validated as a UUID.

Home surfaces (`host`, `client/offers`, `account`) render no in-content h1 and no breadcrumb: the Header shows their name with the brand as subtitle. Deep pages (`host/machines/[id]`, `host/earnings`, `host/history`, `client/orders`, `client/spend`) get the breadcrumb (surface, then page; never the tenant id, never "machines"). Unlike Sudio, Host and Client have sibling pages, so ContextNav (the surface's pills, plus "< Back" on deep pages) shows on every Host and Client page, home surface included; the Account page has none.

## Architecture patterns (ported, keep them)

- **Colocated API**: `+page.svelte` and `+server.ts` live together; the page fetches its own path (`fetch(page.url.pathname, { cache: 'no-store' })`; a fetch's `Accept: */*` reaches the `+server.ts`, a browser's navigation the page).
- **Thin proxies**: `+server.ts` forwards to `WINDLET_API_URL` with the Hanko JWT (`fetchRemoteApiWithAuth`) and implements no business logic. The one helper is `proxyRead()` in `#lib/server/proxy.ts`: tenant check, anonymous short-circuit, mock fixture, forward. A number the page shows is computed in a pure function of `#lib/numbers.ts` from what the read model returned, never invented in a proxy.
- **Tenant check**: every handler checks `tenantId === locals.userId` for an authenticated user (403 otherwise).
- **Anonymous short-circuit**: list endpoints return empty collections to anonymous visitors, never errors; account-bound endpoints (`account`) return 401. Pages resolve the session first (`whenSessionResolved()`) and render `SignInRequired` instead of fetching account data.
- **User input is hostile**: `sanitiseText()` (NFC, strip controls, trim, bound) on every free-text field server-side; user text renders escaped, never `{@html}`.
- **Ids are patterns**; **backend-driven ids** (the Api mints them; the page navigates to them and polls until the read model agrees).
- **Commands**: CloudEvents (`#lib/cloudEvent.ts`, PascalCase payloads) through `sendCloudEventCommand` to `WINDLET_API_URL`, authenticated only. None is sent in this slice (the rule above).
- **Environment**: client `import.meta.env.VITE_*` (build time, Docker `--build-arg`); server `$app/env/private`, each variable declared (dynamic, read at runtime) in `src/env.ts` with `defineEnvVars`, never `process.env` and never the deprecated `$env/*`.
- **BEST proxy rule** (DotQuant): if the app ever serves BEST routes, they are thin proxies to the backend's BEST surface, with no query or command logic in SvelteKit. The landing only points at the endpoint.

## Svelte 5 runes idiom

- Props: `let { a, b = 1, children }: Props = $props();`. Local state `$state`, computed `$derived` / `$derived.by`, side effects `$effect` (cleanup by returning a function). Events are attributes: `onclick`, `onkeydown`. Content is snippets: `children` and named snippets rendered with `{@render x()}`, never slots.
- Shared state is `.svelte.ts` rune modules under `#lib/state` (session, connectivity, theme, auth drawer, clock), each exporting one object with `$state` fields and functions. No `svelte/store` writables. Page data from `$app/state` (`page.url`, `page.params`), never `$app/stores`.
- No `$stores` alias: state lives in `#lib/state`. Aliases stay minimal: `#lib/*` only, a Node subpath import declared in `package.json` `imports` (SvelteKit 3 no longer generates `$lib`), imported with the module's extension (`#lib/format.js`, `#lib/state/session.svelte.js`, `#lib/components/X.svelte`).

## Read-model contract (`src/lib/apiTypes.ts`)

The UI defines the contract for now. Words are the protocol's (best-peer 0.0.21 and main); where a best-peer query exists today, field names mirror its JSON exactly:
- `Size` = `get-menu`'s size (`name`, `description?`, `memory_bytes`, `compute { api, version? }`, `host_memory_bytes?`, `share`, `price_per_second`, `disk_bytes?`, `offered`, `available_now`); `Menu` = `{ cloud, currency, sizes }`.
- `Device` = `get-hardware-state`'s device (`id`, `vendor`, `name`, `memory { total_bytes, free_bytes }`, `compute[]`, `temperature_c`, `power_w`, `utilisation_pct`, `slicing`, `isolation`) plus `availability { state: free | busy, until?, reason? }` from best-peer#46 (owner using or holding the card; owner use is live only).
- `Machine` = a member of Windlet's cloud as `get-clouds` names it (`cloud`, `peer`, `state`: `up | joining | unreachable`), with `driver`, `observed_at`, `devices`, `approve_code` while `joining`, and `transitions` (the `PeerJoined` / `PeerLost` facts with their times) from which Online is computed. No endpoint or address is ever sent to the UI.
- `Receipt` = `{ size, price_per_second, currency }`, the receipt `JobPlaced` / `JobStarted` carry on a workspace door.
- `Workload` (host view) = a client's job on the host's device: `job`, `order`, `cloud`, `peer`, `device`, `size`, `holder` (opaque short id, shown with a "client" label, never an email), `phase`, `queued_at`, `started_at`, `ended_at`, `outcome`, `receipt`.
- `Order` (client view) = the same without `peer`, `device` or `holder`: a client deals in sizes and never sees the hardware (spec#64 decision 4).
- `Usage` = `get-usage` (`from`, `to`, `jobs[]` with `job`, `order`, `cloud`, `peer`, `size`, `currency`, `started`, `ended`, `running`, `end_inferred`, `seconds`, `factor`, `cost`, `intervals[]`; `totals[]` per currency; `cap?` with `amount`, `currency`, `spent`, `held`). `HostUsage` adds `fee_rate` and each job's `holder`.
- Phases: `queued` (JobQueued), `pulling` (JobPlaced, ImagePulling, ImagePulled, InputsFetched), `running` (JobStarted), `ended` (JobFinished, JobFailed, JobStopped, PeerLost) with `outcome` `finished | failed | stopped | lost`. The fold is `foldWorkloads()` in `#lib/phases.ts`.

The Api endpoints the proxies forward to, all GET, all under `WINDLET_API_URL`:
`/tenants/{id}/host` → `HostOverview`, `/tenants/{id}/host/machines/{peer}` → `MachineDetail`, `/tenants/{id}/host/earnings` → `HostUsage`, `/tenants/{id}/host/history` → `{ workloads }`, `/tenants/{id}/client/offers` → `{ menus }`, `/tenants/{id}/client/orders` → `{ orders }`, `/tenants/{id}/client/spend` → `Usage`, `/tenants/{id}/account` → `AccountView`.

## Numbers (`src/lib/numbers.ts`, pure, tested)

- **Online** = time the machine was Up in the cloud, from its `PeerJoined` / `PeerLost` transitions, inside the window.
- **Rented** = billed seconds across the workloads on the host's machines (usage `seconds`).
- **Utilisation** = Rented / Online (0 when Online is 0).
- **Earnings**: gross = sum of usage `cost` on my machines; net = gross × (1 − `fee_rate`), the rate from the read model (the fixture's 10 % is a placeholder). Payouts are out of scope.
- **Currency**: every figure carries its currency and is formatted with `Intl.NumberFormat`; totals are per currency, as `get-usage` returns them, never summed across currencies. A price per hour is the price per second × 3600. Fixtures are in GBP.
- **Locale**: `#lib/format.ts` formats in the viewer's locale (`navigator.language` in the browser; `en-GB`, `FALLBACK_LOCALE`, on the server and in tests, never the host's system locale). The locale decides separators and symbol placement only; the currency always comes from the figure itself, never from the locale. Every formatter takes an optional trailing `locale`; tests asserting exact strings pass one explicitly.
- The overview's window is the read model's usage window (`from` to `to`); live workloads keep counting from `#lib/state/clock.svelte.ts`.

## Live updates (`src/lib/windletHub.ts`)

A SignalR singleton on `VITE_SYNCHRONISER_URL` + `/synchub` (the page's own origin when unset), joining the tenant's group with `JoinTenantGroup(tenantId)`. **Named handlers only**; the names are the backend's contract:

| Handler | Payload |
|---|---|
| `WorkloadPhaseChanged` | `{ tenantId, role: 'host' \| 'client', workload: Workload \| Order }` |
| `MachineStateChanged` | `{ tenantId, machine: Pick<Machine, 'cloud' \| 'peer' \| 'state'> & { at, approve_code?, devices? } }` |
| `UsageUpdated` | `{ tenantId, role: 'host' \| 'client', job: UsageJob }` |

Handlers are registered before `start()`; pages subscribe with `windletHub.on(name, fn)` (returns the unsubscribe, called from the `$effect` cleanup) and fold the message into their own `$state`. Reconnecting, closed or failed connections report into `#lib/state/connectivity.svelte.ts`; a reconnect rejoins the group.

**Mock mode**: `windletHub.connect()` in `MOCK_MODE` starts `#lib/mockTimeline.ts` instead of SignalR: a script of protocol facts (the machine admitted, a client's job queued, placed, pulling, started, finished on the 5090 with usage ticking; the tenant's own order going the same way; the owner holding the card afterwards) folded through the same `foldWorkloads()` and delivered through the same handlers, so pages move as they will live.

## Mock mode

`MOCK_MODE=true` (server env) bypasses Hanko in `hooks.server.ts` with a fixed tenant (`MOCK_USER`, a fake UUID), serves `#lib/server/mockData.ts` from every proxy and tells the client (root layout data `mockMode`) to replay the timeline. For scaffolding and review only, never for functional verification, never in production. Fixtures are one tenant that is both a host (one machine, `host-a1`, an RTX 5090 by its public specs: 32 GiB, CUDA; no UUID, no address) and a client. Fixture ids are obviously fake; nothing real (IPs, GPU UUIDs, emails) ever enters the repo.

## Project structure

- Stack: SvelteKit 3, Vite 8, Svelte 5, adapter-node 6, TypeScript 6, Node 22.17 or later. The project's configuration (adapter, preprocess, `compilerOptions`) is the `sveltekit({ … })` plugin's options in `vite.config.ts`; there is no `svelte.config.js`. `tsconfig.json` extends `$app/tsconfig`.
- `src/routes/`: the landing, `/logout`, `/healthz`, `/api/health`, and the app under `tenants/`.
- `src/routes/tenants/+layout.svelte`: the app shell and session flow: resolve the user (`/tenants/currentUser`), set the profile or the anonymous one, connect the hub.
- `src/lib/components/`: shared UI (rail, bottom nav, banners, drawer, `EmptyState`, `ConfirmModal`, `Tabs`, `ContentCard`, `StatTile`, `PhaseChip`, `CopyLine`, `MockAction`, `SignInRequired`).
- `src/lib/state/`: rune modules. `src/lib/server/`: `fetchTyped`, `sendCloudEventCommand`, `sanitise`, `utils` (`json()`, `getWindletApiBase()`, `isMockMode()`), `proxy`, `mockData`.
- `src/lib/`: `apiTypes.ts`, `numbers.ts`, `phases.ts`, `format.ts`, `windletHub.ts`, `mockTimeline.ts`, `navItems.ts`, `config.ts`.

## Layout: topbar, rail, bottom nav

- `Header.svelte`, three zones from 768px: logo + title (breadcrumb on deep pages, brand subtitle on home surfaces) | `PrimaryNav` icon rail | theme toggle + `UserMenu`.
- `navItems.ts` is the ONE list: Host, Client, Account. `PrimaryNav` (≥768px) and `MobileBottomNav` (≤767px) render it and always carry the same destinations. Account-bound items stay visible to anonymous visitors with a lock and open the auth drawer.
- `ContextNav` on Host and Client pages: the surface's pills (Host: Overview, Earnings, History; Client: Offers, Orders, Spend), with "< Back" on deep pages.
- `UserMenu` (avatar dropdown): Account, Logout; anonymous: Sign up / Sign in (both open `AuthDrawer`). Rail surfaces are not duplicated there.
- `AuthDrawer` (root layout; right panel, full screen on phones) hosts `HankoAuth`. Post-login is a full page load to `/tenants`, never `goto`: the new cookie must reach `hooks.server.ts`. `HankoAuth` surfaces flow errors from `onAfterStateChange` as toasts; keep it wired.
- Banners: `ConnectivityBanner` (amber, `connectivity` state) and `SessionExpiredBanner` (accent, `session` state) are the only top-of-page signals; new failure detectors report into those modules.
- Search: `/tenants/*` carries `noindex, nofollow` (and robots.txt disallows it); public pages carry a canonical link and Open Graph tags built from `SITE_URL`.

## Mobile first

Base CSS is the phone; desktop is the `@media (min-width: …)` override. Verify at 375px before calling UI work done. No global `box-sizing` reset: an element with `width: 100%` and its own padding sets `box-sizing: border-box`. Grid content columns are `minmax(0, 1fr)`. Inputs are 16px on phones. Dense tables (`.data-table` inside `.table-scroll`) become labelled two-column stacks under 641px (each cell labelled by `data-label`) and real tables above. Verification without a browser install: the system Chrome driven over the DevTools protocol with `Emulation.setDeviceMetricsOverride` at 375 and 1280, checking `scrollWidth === clientWidth` (plain `--window-size` headless floors the viewport at 500px). Never a native `<select>`.

## Theme

`static/shared.css` carries DotQuant's token names (`--color-bg-*`, `--color-canvas`, `--color-border*`, `--color-text-*`, `--color-accent*`, `--color-success|warning|danger`, `--color-surface-*`, `--color-card-*`, `--viz-cat-1..6`, …): dark is the default under `:root`, light under `:root[data-theme="light"]`, the same names in both. `app.html` sets `data-theme` before first paint from `localStorage['windlet-theme']`; `#lib/state/theme.svelte.ts` and the Header toggle change it. Fonts are self-hosted `@fontsource` (Inter for text, JetBrains Mono for figures), imported in the root layout. Shared idioms (`.chip`, `.status-dot`, `.btn-primary`, `.btn-secondary`, `.code-block`, `.data-table`, `.stat-grid`, `.mock-action`) live in shared.css; pages carry layout only. Charts are layerchart, coloured from the `--viz-cat-*` tokens in fixed order.

## Toasts & errors

`svelte-5-french-toast` is the only toast mechanism (`<Toaster>` in the root layout). `handlePromiseError(err, 'Context:')` logs and toasts.

## Environment

Client (build args): `VITE_HANKO_API_URL` (a Windlet Hanko project, not created yet), `VITE_SYNCHRONISER_URL`, `VITE_APP_VERSION`.
Server (runtime): `WINDLET_API_URL`, `HANKO_API_URL` (optional override for cookie validation), `MOCK_MODE`, `SITE_URL` (default `https://windlet.example`), `BEST_ENDPOINT` (the BEST endpoint the landing's MCP snippet names; default `${SITE_URL}/api/best`).

## Deployment

`frontend/Dockerfile` builds with adapter-node (Node 22 alpine, `VITE_*` as build args, runtime env as above, port 3000). `.github/workflows/cicd.yaml` runs `npm ci`, `npm run check` (svelte-check), `npm test` (vitest) and the Docker build. The ghcr push and the IaC PR are added when Windlet.Iac exists.

## Workflow

- A branch per slice, a PR to main through `/pr` when done. Nothing is pushed without cam's say.
- Commit as each step lands: one plain sentence saying what changed and why, no type prefix.
- No code comments: explanations go here or in the README. No formatters or auto-fixers.
- Tests: vitest on pure functions (`src/lib/*.test.ts`). `npm run check`, `npm test` and `npm run build` pass clean before a commit that touches code.

Always follow these patterns when working on the Windlet.Ui frontend."""

# Windlet.Ui: decisions to settle with the owner (2026-10-22)

This document is for Riccardo (or his agent) to rule on. Each point names the question, the facts, the options, what cam chose or proposes, what the spec already says, and leaves a line for the owner's decision. The branch `first-slice` holds a working first cut built on 2026-10-22 before the product split on spec#27/#86; it is kept as material, and the points below say what of it survives. Spec references are to behavioralstate/spec issues; door facts are from best-peer v0.0.21 and main.

Write the decision after `Decision:` on each point. A point with no decision keeps the recommendation.

---

## Part A: direction, after the split (spec#27, #86, #48, #38 comments of 2026-10-22)

### A1. What the UI talks to

- Question: is Windlet.Ui a client of a cloud door and nothing more, or does it sit on a Windlet backend of its own?
- Facts: #86 decision 1 says the UI is a client of the door like any agent (same manifest, device-flow sign-in, queries, commands, event stream) and nothing on the door changes for it. The branch was built the other way, before that text existed: Hanko accounts, colocated SvelteKit proxies to a Windlet API, SignalR, and fixtures in a mock mode.
- Options: (a) pure BEST client of the cloud door, local development against a best-peer in fake mode; (b) a thin Windlet backend that holds each person's door credential behind Hanko accounts; (c) the UI as built, against a Windlet API that projects read models.
- cam's choice before the split: (c). Proposal now: (a).
- Recommendation: (a). What survives from the branch: the runes shell and navigation, the theme, the number helpers, the fold of BEST facts into workloads (`phases.ts`, tested against the door's event names), the types that already match the door's `Device`, `Size` and `get-usage` shapes, the tests, SvelteKit 3. What goes: Hanko, SignalR, the API proxies, the fixtures.
- Decision:

### A2. Where the page is served

- Question: #86 decision 4 says this is decided first. Which origin serves the page, and what does it need on the door?
- Facts: the door today has no CORS headers and no static-directory serving. Its event stream is `GET /events/stream` with `Last-Event-ID` replay. A browser's native `EventSource` cannot send a credential header, so a stream read from browser code needs either a fetch-based reader or a cookie the door understands.
- Options: (a) a static bundle the door serves from a directory the operator names: same origin, the credential in the browser after the device flow; needs a #37 entry and best-peer work for the directory; loses server rendering and a crawlable landing. (b) The page on its own origin, the browser talking to the door directly: needs CORS on the door (a #37 entry); the credential lives in browser storage. (c) A SvelteKit server on its own origin that forwards queries, commands and the event stream to the door with the person's own device-flow key, held server-side in an httpOnly session cookie: needs nothing on the door, no credential in browser JavaScript, keeps server rendering; the server is a client of the door exactly as an agent's client is.
- Proposal: (c), as a third option for the owner to accept or refuse.
- Recommendation: (c). If refused, (a).
- Decision:

### A3. The host's side

- Question: #86 and #48 describe what a person sees of a workspace (its clouds, peers, workloads, queue and bill): the client's side. cam's first intent was a host dashboard: a peer owner sees their peer's connections, online time, rented time and what it earned. Where does that live?
- Facts: in the split, a host is a peer owner who runs `best-peer approve` for the controller's cloud (#27 direction). The host is not a member of the client workspaces whose orders run on their peer, so no door serves them the usage of those orders today: `get-usage` is read by a workspace's members and owner. The approve code the host must run is logged by the cloud door (`cloud.rs`), not served on any door. #85 gives a bare peer's operator a terminal watch, not a page.
- Options: (a) build #48 (the workspace view) first; file a #86 sub-issue for the host's view with its #37 gaps (a peer owner reads what their peer earned across clouds; the pending approve code reaches the host). (b) Keep the host dashboard as the lead, built on the operator queries of the host's own peer (`get-hardware-state`, `get-workloads`, `get-clouds`), which is the bare-peer case #86 decision 3 excludes. (c) Drop the host side.
- cam's choice before the split: a host dashboard first, then a client view.
- Recommendation: (a). The host pages on the branch (peers with devices, workloads, usage) are the material for the sub-issue.
- Decision:

### A4. Actions from the page

- Question: may the page send commands, and which?
- Facts: #48's done-when includes a deploy made from the page that is indistinguishable on the stream from an agent's. cam's rule: nothing can be done on the UI that the agent cannot do; the agent discovers and sends the same commands. The branch draws every client action as an inert preview pending this decision.
- Options: (a) real commands now: `run-job` by size, `stop-job`, `deploy-model`, `undeploy-model`, `set-spending-cap`, sent as an agent sends them, outcomes read from the stream; (b) read-only first, commands in the next slice.
- Recommendation: (a).
- Decision:

### A5. Words on the page

- Facts: #86 decision 5: workspace, cloud, peer, device, workload, order, size. The branch says machine, Host, Client, Offers, Orders, Spend.
- Proposal: peer, workspace, cloud, menu and sizes, orders, usage. The two surfaces become the workspace view (#48) and, if A3 (a) is taken, the peer owner's view.
- Decision:

### A6. The three channels

- Facts: #86 decision 2: facts from the event stream; current readings from the queries; numbers over time from a Prometheus the operator runs, scraping the peers' `/metrics` (#47, open). The branch charts earnings and hosted hours from `get-usage`, a query with `from` and `to`.
- Proposal: money and seconds over time stay on `get-usage` (a query, bounded by a window, as #61 built it); device readings over time (utilisation, temperature, power) come from Prometheus once #47 lands; until then the page shows current readings only.
- Decision:

### A7. The fakes as the local backend

- Facts: #48's done-when runs on the fakes: two workspaces on one door, a person in one sees nothing of the other. best-peer runs with `BEST_PEER_GPU=none BEST_PEER_RUNTIME=fake`.
- Proposal: development and the acceptance run point the UI at a local best-peer in fake mode; the UI keeps no fixtures of its own. A script in the repo starts that door with two workspaces and a menu.
- Decision:

---

## Part B: decisions taken by cam on 2026-10-22, for confirmation

### B1. Windlet.Ui is the user-facing app

- Repo README said "Admin panel". cam: user-facing app; admin later in a repo of its own, as Sudio.Ui and Sudio.Ui.Admin are split.
- Decision:

### B2. One identity, two sides

- A person is one identity on the door; the same person may be a client (a workspace member) and a peer owner. The page shows both sides of one sign-in. (Subject to A3.)
- Decision:

### B3. What a "connection" is

- On a peer owner's view, one row per workload placed on their peer: holder (an opaque identity, never a person's name), size, queued and started, running time, phase (queued, pulling, running, ended), what it has earned. The admitted cloud is shown once on the peer, not as a row.
- Decision:

### B4. A peer joining a cloud

- The page reports; it never configures the peer. While the cloud waits for admission the peer shows Pending with the exact `best-peer approve <code>` line; it turns Up on the stream once approved. Gap: the code is in the cloud door's log, not on the door (see C4).
- Decision:

### B5. What a client sees of the hardware

- Sizes only, with floors, price per second (shown per hour too), `offered` and `available_now`, as #64 decision 4 (revised 2026-10-20) says. No GPU model, device or MIG profile on the client's side.
- Decision:

### B6. Two clocks on the owner's side

- Online: time Up in the cloud, from `PeerJoined` and `PeerLost`. Rented: seconds billed, from usage. Utilisation: rented over online. Named apart on the page.
- Decision:

### B7. Money

- Gross: the sum of usage cost on the owner's peers. Net: gross after a platform fee rate that the read side supplies (a placeholder percent until the controller sets one). Every figure carries its currency; totals per currency as `get-usage` returns them. Payouts out of scope.
- Decision:

### B8. Phases on the page

- Four: queued (`JobQueued`), pulling (`JobPlaced`, `ImagePulling`, `ImagePulled`, `InputsFetched`), running (`JobStarted`, `OutputsStored`), ended (`JobFinished`, `JobFailed`, `JobStopped`, and `PeerLost` with `last_heard` as the end). The fold is `frontend/src/lib/phases.ts`, tested.
- Decision:

### B9. Held and busy devices

- Shown from the `availability` reading best-peer#46 proposes (`state: free | busy`, `until`, `reason`), read from `get-hardware-state`, never inferred from events (#77). The shape follows #46 when it merges.
- Decision:

### B10. Technology

- SvelteKit 3, Svelte 5 runes throughout, TypeScript strict, adapter-node (subject to A2), layerchart for charts, vitest on pure functions, svelte-check with warnings as failures, mobile first, DotQuant.Trading.Ui's theme token names with a dark default. Repo layout as Sudio.Ui: `frontend/`, `.github/instructions/general.instructions.md` as the contract, CI that checks, tests and builds the image.
- Decision:

---

## Part C: spec gaps met so far (candidates for #37 entries before code)

### C1. A page on another origin
Either CORS on the door or a directory the door serves (A2). Nothing exists today.

### C2. A credential on the event stream from a browser
`EventSource` cannot send a header. A fetch-based stream reader works; a cookie the door accepts would be a door change. Moot under A2 (c).

### C3. A peer owner's usage
No query tells a peer owner what their peer earned across the workspaces whose orders ran on it. `get-usage` is per workspace and read by its members. Needed for A3's host view.

### C4. The approve code reaching the owner
The cloud door logs the code to approve on a member; no door serves it. A page cannot show it without a query or an event addressed to the member's owner.

### C5. A host registering a peer with the controller
No command exists for a peer owner to tell the controller "this peer at this endpoint is mine, admit it"; `configure-cloud` is the workspace owner's. The controller needs one before a host can self-serve.

### C6. Reading events from an offset, a bounded history, paging
Named on #48 by the owner as gaps the UI will meet; not yet measured here.

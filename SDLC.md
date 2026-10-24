# How Windlet.Ui is built and shipped

> This is the one place the lifecycle of this repository is written down. Open work of any kind (a slice, a bug, a
> decision, a spec gap) is an issue on the [board](https://github.com/orgs/Amarcode-Studios/projects/4), never a
> file: the epic [behavioralstate/spec#55](https://github.com/behavioralstate/spec/issues/55) and its sub-issues are
> the plan, this spike [behavioralstate/spec#120](https://github.com/behavioralstate/spec/issues/120).

Windlet.Ui is the web front of windlet, a platform selling GPU workloads by the second, colocated with the platform's
API.

## 1. Intake

- Work is a slice of the epic, or an issue filed next to it on the same board, with the problem, the outcome from the
  user's side, numbered decisions, and a "Done when" list. A spec gap met while implementing is an entry on the
  spec follow-ups issue ([behavioralstate/spec#37](https://github.com/behavioralstate/spec/issues/37)), never a silent
  patch and never a spec change up front.
- Ambiguity is resolved by reading the spec and the running API, never by guessing.
- The board's Status says where each issue is:
  - **Backlog** until its first change.
  - **In progress** from the first change, before it is made, until its code is pushed to `main`.
  - **In review** once its code is on `main`, when all that is left is the owner's acceptance.
  - **Done** when the issue closes, every "Done when" ticked. An issue with nothing for the owner to accept closes
    when its last change is pushed, and goes from In progress to Done.
  - An epic is **Backlog** until any of its issues is In progress, In review or Done, **In progress** from then
    until it closes, and **Done** when it closes, which is when its last issue does. Ready is not a status an epic
    or a slice holds.
- The board's labels say which epic an issue belongs to, and only that one:
  - An epic carries `epic` and one label of its own, the product's name with a number in the order its epics were
    made, described as the epic it stands for. This epic's label is `windlet-01`.
  - Every issue of the epic carries that label, open or closed: an issue filed for the epic's work, next to it, is
    made its sub-issue. No issue carries two epics' labels, and an issue that moves to another epic changes its label
    with its parent.
  - `bug` marks a bug beside its epic's label. `enhancement` is never used, since an issue that is not a bug is an
    enhancement by default.

## 2. Design rules every change is held to

- The page is the platform's web front, served on the platform's origin and colocated with its API: a public space
  (the menu, sign-up and sign-in) and an authenticated space (one account's orders, workloads, bill and nodes).
- It is a client of the platform like any agent. It shows only what the API serves, and every action on it is a
  platform command an agent could send, sent as an agent would. The commands the platform reserves to the signed-in
  person (`x-sender: person` in its catalogue: approving or denying an agent, minting the agent key, registering a node
  and revoking its key) the page sends with the person's session, and it sends nothing else.
- People sign in with Hanko and agents with the device flow, on the same surface. The page holds a Hanko session the
  browser cannot read; the colocated server routes forward it to the API.
- Three channels, kept apart: facts come from the event stream, current readings from queries, numbers over time
  from the platform's own series. No channel stands in for another. The stream never recovers what it did not carry,
  so every open of it re-reads the page's queries; a page folds only the facts received after its reading landed,
  since the reading carries everything told before it.
- The words are the protocol's: account, node, device, workload, order, size, menu, usage.
- Nothing assumes best-peer's door. The person registers a node on the account page and gives it the key that
  answers; the node runs best-peer's code and reports outward to the platform with that key. The page sees nodes only
  through the platform's API.
- Until the API serves a surface, the page runs in `MOCK_MODE` against fixtures, and those fixtures are the page's
  statement of what it needs served. A surface the page needs and the API lacks is stated to the API's issue on the
  board first (today [behavioralstate/spec#121](https://github.com/behavioralstate/spec/issues/121)); a gap in the
  protocol itself is an entry on the spec follow-ups issue.
- No code comments.
- Svelte 5 runes throughout; TypeScript strict.
- Mobile first: every page is verified at phone width.
- Instructions and this file state the current rule, not its history; the history is in git.

## 3. Build

- Tests first where one applies: what the page derives from the manifest, the queries and the events, and the
  commands it sends.
- `npm ci`, `svelte-check --fail-on-warnings`, `vitest run`, `vite build`, then the Docker image build.
  `scripts/gate.sh all` runs all of it inside `frontend/` and ends in `GATE GREEN` or `GATE RED`; CI runs the same
  script.

## 4. Ship

- **Every change is made on `main` and pushed there.** A maintainer commits on `main`, one commit per piece of work
  (or a few, when they are told apart better that way), the subject saying what changed and why; the one prefix is `Review:` on a commit that answers the review. No branch and no
  pull request is needed; a contributor without write access sends a pull request (section 5).
- **Two gates before every push, in this order, both mandatory; nothing is pushed while one is open.**
  1. **The local proof**: section 3 on the maintainer's machine, `scripts/gate.sh all` ending in `GATE GREEN`; a
     change the page shows is checked by hand in `MOCK_MODE`, at phone width.
  2. **The review**: `/best-review`, run by the author's assistant on what `main` holds that `origin/main` does not.
     It is the repository's own skill (`.claude/skills/best-review`, in every checkout), and it always runs the
     `best-reviewer` skill (`.claude/skills/best-reviewer`): a reviewer that has not seen the conversation, on a
     separate worker with the model that skill pins (Sonnet 5.5, high effort). The author's session verifies each
     finding and fixes it on `main` with a test, in a `Review:` commit whose message names the findings, or sets it
     aside with its reason in that message (an empty commit when no finding changed a file); nothing is dropped
     silently. What a fix changed is reviewed again, and the local gate runs last, on the very head that is pushed.
- **Pull first.** The push lands on top of what others pushed: `git pull --rebase` before the gates, and again before
  the push if `origin/main` moved meanwhile. After a rebase that brought commits in, the local gate runs again on the
  new head, whatever they touched; the review runs again when the rebase changed one's own commits (a conflict
  resolved), and stands otherwise.
- **CI runs on the push**: the same script, then it pushes the image `ghcr.io/amarcode-studios/windlet-ui:<sha>` and
  opens the pull request on DotQuant.Iac that moves `upcloud/windlet/ui/base/deployment.yaml` to it; the owner merges
  it and Argo CD deploys it. A red `main` is fixed before anything else is pushed.
- **What GitHub holds `main` to**: no force-push and no deletion. It requires no pull request and no check, since the
  gates run before the push and CI checks the push; that they ran is each maintainer's word.

## 5. A change from another maintainer, or from a contributor

- **A maintainer works as the owner does**: on `main`, with write access, the two gates before every push. One change
  per need the implementation proved, held to sections 2, 3 and 4 as any change is. Its commit names the spec text it
  satisfies or the entry it adds to the spec follow-ups issue; a surface the API does not serve is stated to the
  API's issue first, so the API and the page move together.
- **A contributor without write access sends a pull request from a fork**, held to the same sections. A maintainer
  runs `/best-review <number>` on it, which runs the `best-reviewer` skill the same way, posts the findings on the pull
  request and leaves them for the contributor to answer; once the findings are answered and the maintainer has read
  the diff, the maintainer runs the local gate on what would land, its head squashed onto the current `main` (it builds
  and runs the contributor's code), and merges it as one commit when that and CI are green, pinned to the head that
  was gated (`gh pr merge --squash --match-head-commit`, the full sha), so a push after the gate cannot land without
  the review and the gate; when `main` moved since the gate, the gate runs again on the new squash before the merge. A
  fork's first workflow run waits for a maintainer's approval on the Actions tab.

## 6. What we do not do

- No push without `GATE GREEN` and the review: `/best-review` and its `best-reviewer` run on what is pushed, every
  finding fixed or set aside with its reason.
- No force-push to `main`; no push on top of a red `main`; no merge of a pull request with an unanswered finding,
  without the local gate green on what would land, or with a red check.
- Nothing shown that the API does not serve; no action that is not a platform command an agent could send, sent as
  an agent would, or one the platform reserves to the signed-in person, sent with the person's session.
- No plan file, no `TODO`, no dated narrative: open work is an issue.

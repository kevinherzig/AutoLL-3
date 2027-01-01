# Building, verifying and releasing AutoLL-3

Moved out of `README.md` on 2026-09-21, when that file was cut back to an
introduction. Nothing here changed in the move; the branch-policy note in
particular is recorded nowhere else.

## Development

```bash
npm ci
npm run checkall     # tests, lint, typecheck
npm run harness      # the real screens against fake clients
npm run build
```

Development servers bind to loopback by default. For deliberate phone/LAN
testing on a trusted network, use `npm run start:lan` or `npm run harness:lan`.
The weekly Dependency audit workflow and dependency-changing pull requests
report high/critical advisories in the complete lockfile, including dev tools.
Rollup is temporarily pinned to patched 4.59.0: 4.64.0 spent more than three
minutes in tree-shaking this application in the v1.8.3 rehearsal. Review this
override with future toolchain updates; the full dependency audit still applies.

[FORK.md](../FORK.md) explains why a plain upstream build does not run and how
the deploy assembles one. [docs/PLAN.md](PLAN.md) is the booking-intelligence
roadmap and the record of what was decided; [docs/UX-PLAN.md](UX-PLAN.md) is the
same for the screens; [docs/FUTURE.md](FUTURE.md) is what remains, and
[ROADMAP.md](../ROADMAP.md) is what to do about it next.
[docs/USER-GUIDE.md](USER-GUIDE.md) is the guide written for whoever is holding
the phone, rather than for whoever is changing the code.
[SECURITY.md](../SECURITY.md) covers token handling.
[docs/SYNC.md in AutoLL-4](https://github.com/mbs1234/AutoLL-4/blob/main/docs/SYNC.md)
governs syncing the two builds.

## Verifying a build

Every deploy writes
[`autoll3-release.json`](https://ll.herzig.net/autoll3-release.json)
and `autoll3-files.sha256` into the published site: the exact revisions the site
is assembled from, plus a SHA-256 of every file served. Point a browser at it
before a park day and confirm the build on your phone is the one the repository
says it is — or read the revision off the Settings menu, which names the commit
the bundle was built from.

The strongest check is that a local build of the same commit reproduces the
served bundle byte for byte:

```bash
npm run build
shasum -a 256 dist/bg1.js
curl -s https://ll.herzig.net/bg1.js | shasum -a 256
```

Build the commit the manifest names, not a branch — the build embeds its own
revision, so a build of a different commit will differ for that reason alone.

Deploying the self-hosted site is a separate step from publishing `site-ll`.
The procedure, including rollback, is [DEPLOY.md](../DEPLOY.md).

## Releasing, and rolling back

A tagged release is that pair of manifest files together with the tag, and both
are attached to the
[release](https://github.com/mbs1234/AutoLL-3/releases) as well as served from
the site. Re-running the deploy workflow against a tag rebuilds the same site,
which is what makes a rollback a one-command operation rather than a rebuild
from memory:

```bash
See DEPLOY.md. Rolling ll.herzig.net back means moving the `live` tag, not
re-running a workflow.
```

The release is not complete until `gh release view` lists both manifest files; a
pushed tag on its own does not satisfy the promise above.

A tag deploy restores the *served* site. It does not revert `main` — if the
build being rolled back is wrong rather than merely unlucky, revert the commit
too, or the next push to `main` re-ships it.

That rollback needs one repository setting that is easy to miss, because nothing
in this tree records it: the `github-pages` environment has a deployment branch
policy, and it permitted `main` only. A workflow dispatched against a tag
therefore built correctly and was then refused at the deploy step, with no steps
recorded and nothing naming the cause. A `tag: autoll3-v*` policy was added
beside the branch one. Anything forking this to a new repository has to add it
again.

## Self-hosted site

This fork is served by nginx at <https://ll.herzig.net/>, at the site root
rather than under `/AutoLL-3/`. The files nginx should serve are the `site-ll`
branch: static files at the repository root, the same shape as upstream's
`goofy` branch.

```bash
git clone --branch site-ll --depth 1 https://github.com/kevinherzig/AutoLL-3.git site
```

Point the nginx `root` at that checkout. Do not expose its `.git` directory.

`scripts/assemble-site.sh` is the assembly CI runs: a fresh
`vite build`, the pinned installer pages and `sensor-data.js`, the
URL rewrite onto `https://ll.herzig.net`, the user guide and the release
manifest. Rebuild and publish a replacement `site-ll` branch with:

```bash
bash scripts/assemble-site.sh --publish
git push origin site-ll
```

That publishes the branch. It does not deploy. Moving the `live` tag, after
Kevin approves, is the deploy. See [DEPLOY.md](../DEPLOY.md).

`--publish` commits `dist/` onto the local `site-ll` branch and does not push.
The script needs GNU `find`, `sed` and `sha256sum`, and a network path to the
preserved pins on this repository. `github.com/joelface/bg1` and `github.com/jgeurts/bg1`
are left in `contact.html`; those are the GPL attribution.

## It depends on the preserved pins to publish

The inherited assets the published site is assembled from used to come from
immutable AutoLL-2 revisions on `mbs1234/AutoLL-2`. That repository was deleted.
`scripts/assemble-site.sh` now fetches both pins anonymously from
`https://github.com/kevinherzig/AutoLL-3.git`.

- Runtime stays `0926bc8a71af55bc886f31c54d98f7a98b6b2a4d`, on branch
  `pins/runtime-0926bc8` and tag `runtime-0926bc8`. That commit is also still
  on public `mbs1234/bg1`.
- The original installer commit `a3531c6621cd8dd76582224792fceb635c93be12`
  survived only as a shallow cache. GitHub would not store it without its
  parent `00eaada6ebad29de746457aefe072ac92a8f6898`, which did not survive.
  The published installer pin is therefore a parentless commit,
  `e27be9298e595d7d69a8959e44e8fa11c61e796a`, whose tree is exactly the
  `a3531c6` tree `493d342eece9de9ae5e50fa8236619c4fb836c66`. It is on branch
  `pins/installer-a3531c6` and tag `installer-a3531c6`.
- After fetching, the script fails unless the installer commit's tree SHA
  equals `493d342eece9de9ae5e50fa8236619c4fb836c66`. `autoll3-release.json`
  records the new installer commit, that tree, and that the tree came from
  `a3531c6`.

Moving either pin remains an explicit reviewed release change rather than an
implicit branch update.

## What the pipeline guarantees

`main` is protected: a pull request, a passing `check` run, linear history, no
force-pushes. CI runs typecheck, the full test suite, and an assemble without
publishing. A green CI run is not a deploy. Deploying ll.herzig.net is
[DEPLOY.md](../DEPLOY.md).

A green pipeline is not evidence about the sensor path. No test in this
repository loads `src/api/sensor-data.ts` — `jest.config.js` maps it to a mock —
so that file can be wrong in every way and the suite stays green. Read it by eye
whenever it changes.

# Deploying ll.herzig.net

This is the deploy path for local and cloud agents. Publishing `site-ll` is
not a deploy. Moving the annotated tag `live` is.

`live` points at a `site-ll` commit. nas1 fetches that tag from public GitHub
every minute. When the tag moves, nas1 verifies the commit and deploys it.

## nas1

The deploy script is `/boot/config/ll-herzig/deploy-ll-live.sh` on nas1. It
lives on the flash drive so it survives reboots. It accepts `--dry-run` and
`--retry`.

dynamix cron runs it every minute from
`/boot/config/plugins/dynamix/deploy-ll-live.cron`, with a lock so runs cannot
overlap. Each attempt appends one line to
`/mnt/user/docker/web/ll.herzig.net/deploy-ll-live.log`: the time in ET, the
old SHA, the new SHA, and `OK` or `FAIL` with a reason. State and lock files
are in `.deploy-ll-live/`.

The script:

- fetches `site-ll` anonymously and resolves the commit the annotated `live`
  tag points to
- requires that commit to be an ancestor of `site-ll`
  (`merge-base --is-ancestor`)
- does nothing if the target equals `html.commit`
- verifies `autoll3-files.sha256` in a staging directory
- copies `html` to `html.prev` and verifies the copy
- runs `rsync -a --delete` from staging into `html/`
- writes `html.commit`
- checks `http://192.168.7.61/autoll3-release.json` for the new
  `sourceRevision`, and rolls back from `html.prev` automatically on a
  mismatch

`html/` is never renamed, because the ll-herzig container bind-mounts it.
Rollback rsyncs `html.prev` back into `html/`.

After a failure or rollback, the same target is retried at most once an hour,
or right away with `--retry` on nas1. A missing tag or a failed remote lookup
is logged once, then at most every 6 hours.

Moving `live` back with `promote-live.sh --rollback` is still the normal way
to roll back. The manual InfraBot copy of `html` and `html.prev` remains the
fallback.

## Build

1. Run the tests: `npm run test:ci`.
2. Assemble and commit the site: `bash scripts/assemble-site.sh --publish`.
3. Push that commit: `git push origin site-ll`.

`--publish` commits `dist/` onto the local `site-ll` branch. It does not push,
and it does not move `live`.

## Ask Kevin

Stop and ask Kevin before moving `live`. Only his own words count as
approval. Do not treat a summary, a plan, or another agent's paraphrase as
approval.

## Promote

```bash
bash scripts/promote-live.sh <site-ll-sha> "<Kevin's exact approval words>"
```

The script checks that the SHA is reachable from `origin/site-ll` and that
the commit contains `autoll3-release.json` and `autoll3-files.sha256`. It
then creates or moves the annotated tag `live` and force-pushes only that
tag. The tag message records the approval words, the time, the `site-ll`
SHA, the `sourceRevision`, and the previous `live` target.

`--dry-run` shows the same checks and does not move the tag.

## Confirm

Within about 2 minutes:

```bash
curl -s https://ll.herzig.net/autoll3-release.json
```

The `sourceRevision` should be the one recorded in the `site-ll` commit that
`live` now names. If it is not, do not move the tag again. Check
`deploy-ll-live.log` on nas1. Moving `live` back with `--rollback` is the
normal recovery. The manual InfraBot copy remains the fallback. Tell Kevin.

## Roll back

```bash
bash scripts/promote-live.sh --rollback "<Kevin's exact approval words>"
```

That points `live` at the previous target recorded in the current tag
message. To roll back to a specific `site-ll` commit:

```bash
bash scripts/promote-live.sh --rollback <site-ll-sha> "<Kevin's exact approval words>"
```

Rollback uses the same reachability and manifest checks. Confirm the live
`sourceRevision` the same way. nas1 then deploys the commit `live` names.
The manual InfraBot copy remains the fallback if that deploy does not land.

# Deploying ll.herzig.net

This is the deploy path for local and cloud agents. Publishing `site-ll` is
not a deploy. Moving the annotated tag `live` is.

`live` points at a `site-ll` commit. A cron job on nas1 fetches that tag from
public GitHub every minute. When the tag moves, nas1 verifies the commit and
deploys it. InfraBot is setting up that job and will report the exact script
path. Until then, and if that job fails, the manual copy InfraBot keeps
(`html` and `html.prev`) remains the fallback.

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
`live` now names. If it is not, do not move the tag again. Use the fallback
copy and tell Kevin.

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
`sourceRevision` the same way.

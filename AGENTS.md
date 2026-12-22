# Agent notes for Wishcrate

## Deploy ritual

Run `node scripts/deploy.mjs`. It executes the whole mechanical ritual in
order: both browser suites, `stamp.mjs --stage` and `--write`, the Vercel
upload with output captured to a file (parse the deployment id from that
stream, never re-invoke the deploy command - re-invoking redeploys), byte
verification of the candidate against dist, promotion, the `EXPECTED_BUILD`
update, propagation polling and the production harness. It exits non-zero
at the first failing step.

`--stage` writes hashed assets into the gitignored `public/assets/` and
produces no committable output; `--write` rebuilds `dist/` for the local
built suite and must be re-run after any source change, or the byte
comparison against the candidate uses a stale baseline. Both modes wipe
their output assets directory first, since every file in it is generated
and content-addressed.

Every deployment is a unit of work, never just the script: run it, then
write the deployment log entry in `PROJECT_STATUS.md` and commit it together
with the `EXPECTED_BUILD` update the script leaves in
`scripts/production.mjs`. The log is manual and was once left three deploys
behind; do not let it drift again.

## Verification commands

- `node scripts/smoke.mjs` - layout regression checks, starts the Python
  server itself if port 8765 is free.
- `python3 -m unittest discover -s tests` - offline parser fixture tests.
- `python3 scripts/harvest_fixtures.py --check` - compares live Bandcamp
  markup against the fixtures; run when details mysteriously stop loading.

## Environment traps

- The restore-dialog `close` event is asynchronous in Chromium. The
  intermittent built-suite restore failure was traced: cancel-test close
  events can fire after a later preview has already set `incoming`,
  nulling it before the apply click. Null the data synchronously in the
  cancel path rather than in `onclose` when fixing.

- `server.py` implements only GET. `curl -I` (HEAD) probes return 501;
  use `curl -s -D- -o /dev/null` instead.
- Port 8787 is used by an unrelated long-running process of the user's;
  do not kill it, and do not assume anything on it is this project.
- `pgrep -f`/`pkill -f` with server command lines matches the invoking
  shell itself - never use them. `scripts/smoke.mjs` manages server
  lifecycles by port lookup (`ss -tlnpH 'sport = :PORT'`), which cannot
  self-match, and validates `/proc/<pid>/cmdline` before killing. If a
  manual kill is ever needed, use the same lookup and kill the exact pid.
- A command chain ending in `&` backgrounds the whole chain including any
  leading `cd`, so subsequent commands run in the shell's original
  directory. Run the cd separately or use absolute paths.
- CSP violations surface through the CDP Log domain, not the console API;
  browser test scripts must listen there or they are blind to violations.
- Headless Chromium reports `hover: none` on this machine, and CDP media
  emulation does not override hover or pointer. Launch browser tests with the
  blink settings used in `scripts/smoke.mjs` when hover behaviour matters.
- Newer Chromium requires PUT rather than GET for `/json/new` tab creation
  in CDP scripts.
- Vercel preview deployments sit behind Vercel Authentication; use
  `vercel curl` against them or test against production directly.
- Vercel strips `s-maxage` downstream after consuming it, so browsers see
  only `max-age=0` on API responses. Judge edge caching by the
  `x-vercel-cache` header, not downstream cache-control.
- Vercel injects `name` and `version` into `vercel.json` and minifies it
  before running the build command. The build stamp parses and normalises
  the configuration so local and deployed IDs can match.

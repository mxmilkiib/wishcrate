# Wishcrate project status

Last updated: 2026-12-22

Source mirror: [github.com/mxmilkiib/wishcrate](https://github.com/mxmilkiib/wishcrate)

## Where it runs

| Environment | Status |
| --- | --- |
| Local Python, port 8765 | Primary implementation using Requests and Beautiful Soup. Shares the same UI and API contract; serves the Vercel deployment as well. |
| [Vercel production](https://bandcamp-wishlist-list.vercel.app/) | Live and verified. Wishlist import, pagination, avatars, tags and prices all work against real Bandcamp data. Python runs as serverless functions; visitors need no local server. |

Vercel is the only host. The Cloudflare Worker implementation was removed:
Bandcamp answers the Cloudflare production network with a browser challenge,
so a deployed Worker could never import wishlists, and the local-standalone
use did not justify maintaining a duplicate parser. Local edits do not
automatically update the host; run `node scripts/stamp.mjs --stage` before deployment.

Vercel runs `node scripts/stamp.mjs --publish` in its build workspace to put a
short content ID in Help. It covers the HTML, scripts, stylesheet, crate artwork, shared
server, requirements and Vercel configuration. The configuration is parsed
and normalised because Vercel injects project metadata before the build.
Identical inputs give the same ID, so the Help text distinguishes a current
deployment from an old tab.
The local page says "Local development"; `node scripts/stamp.mjs` prints the
expected ID without editing it.

## Request flow

1. `public/index.html`, `public/style.css`, `public/storage.js` and `public/app.js`
   implement the browser interface. On first visit the editable demo uses sample releases, not a fan
   account. DM Sans is self-hosted as variable woff2 files under `public/fonts/`,
   so the interface makes no third-party render-blocking requests. Both server
   surfaces send a Content Security Policy allowing only same-origin scripts,
   styles and fonts, bcbits images, the bandcamp.com player frame and the
   Frankfurter rates API.
2. Bandcamp does not permit direct cross-origin browser reads. The browser calls
   same-origin `/api/` endpoints, which `server.py` parses from public pages
   for both local Python and Vercel.
3. `GET /api/wishlist?name=andrewjervis` reads the fan page's embedded JSON.
   It returns the first releases, total, numeric fan ID, avatar image ID and next token.
   `GET /api/more?fan=...&token=...` fetches up to 100 more items per request.
   The browser follows tokens, detects repeated pages and deduplicates by release ID.
   Each load owns an AbortController. Switching lists or refreshing cancels the
   previous list, pagination, avatar and detail requests, not shared exchange
   rates. The browser ignores late results, including cache reads. Cancelling
   a browser request cannot guarantee that an upstream fetch already in
   progress stops. If the replacement fails, the previous list remains usable.
4. `GET /api/details?url=...` reads genre tags and the digital purchase price
   from a Bandcamp album or track page. Pure name-your-price pages show no
   amount, so the seller's currency is recovered from the page's embedded
   `item_sellers` data instead. The browser requests visible, nearby and queued
   releases first, with up to three requests in flight. Load all details fills
   in the remainder for filtering and price sorting. A missing price is not zero.
   A rate-limit answer pauses all detail loading with exponential backoff
   (5 to 30 seconds) and retries each release up to twice after the initial
   attempt. Releases that still fail show `!` in the price column. The retry
   button above the table reloads prices and tags for those releases. Other
   errors fail immediately rather than retrying.
5. The browser loads artwork and profile photos from Bandcamp's image CDN.
   A username initial stands in for an unavailable photo. Frankfurter rates
   are cached for 24 hours, and its currency metadata filters the menu to
   genuine fiat: crypto, metals and the XDR basket are excluded. Estimates
   default to GBP, with separate totals for unsupported currencies. A Convert currencies view option toggles
   conversion; with it off, prices and queue totals stay in their original
   currencies. Buy opens Bandcamp; Wishcrate never checks out.
6. Preview uses Bandcamp's official embedded player iframe, built from the
   release type and numeric ID already present in wishlist data, so no extra
   detail lookup is needed. The player bar opens paused on the first
   release when a list loads, and artwork play buttons switch releases from
   there. Previous and Next follow the current filtered and sorted rows.
   Loading an empty list closes the player. Dark mode gives newly loaded
   embeds a matching dark background.
   Bandcamp may occasionally answer an embed with a browser challenge
   instead of audio.

Release details are the worthwhile shared-cache candidate: they are public,
identical for every visitor and account for up to one Bandcamp page request per
release. The Python/Vercel detail endpoint therefore sends `Cache-Control:
public, max-age=0, s-maxage=86400, stale-while-revalidate=86400,
stale-if-error=86400`. Browsers still revalidate, while Vercel's CDN can reuse
a warm detail response for a day, refresh it in the background for another
day and keep serving it for a day if Bandcamp errors. Wishlist and pagination
responses are cached briefly instead: thirty minutes fresh, then six hours of
background refresh and error tolerance, collapsing repeated imports of the
same list. Explicit refresh adds a unique nonce to the wishlist and every
pagination request. It does not bypass shared caching for release details.
API errors carry `no-store`. IndexedDB provides the longer-lived browser
persistent cache; the shared detail cache mainly helps refreshes, other
browsers or devices, cleared storage and overlapping users.

The build writes `index.html` with separate SHA-256 fingerprints in the
filenames of both scripts, the stylesheet and the Buy next SVG. The SVG
inherits the theme accent through `currentColor`. Vercel serves `/assets/`
with `max-age=31536000, immutable`; the HTML revalidates so a reload picks up
changed URLs. Fonts, favicon and social image also cache for a year and need
new URLs when replaced. Local development uses the original files in `public/`.
The bottom of the help dialog displays the build identifier and derives
its age from the HTML response's Last-Modified timestamp, refreshing the
relative text every 15 seconds and exposing the exact UTC time in
machine-readable form and as a tooltip. Locally served pages state that
they are not published rather than treating the browser's fallback
modification time as a deployment.

## Browser state

Each origin (scheme, host and port) has independent browser storage. There is
no server database, login or automatic cross-device sync. The browser stores
replaceable data in IndexedDB (`wishcrate-cache`, object store `cache`).
Startup migrates only cache keys from localStorage, removing each old copy
after the transaction commits and only if its value has not changed. If
IndexedDB is unavailable, the app can read legacy entries and use the network;
it never writes new cache entries into localStorage.

- `list:<username>` and `avatar:<username>` hold releases and the photo ID.
  Refresh reloads the list. Older caches
  fetch just the profile page once for the avatar.
- `detail:<release ID>` holds tags, original currency, price and minimum-price
  flag, plus a fetch timestamp. Entries older than 14 days are ignored and
  refetched lazily; entries written before timestamps existed count as expired.
  Refresh ignores stored details for that load. Only newly fetched entries
  replace the stored copies.
- `rates` and `ratesTime` hold the exchange rates and timestamp together.

All remaining localStorage keys start with `wishcrate:`. Failed saves stay
in memory for this tab; export a backup before leaving if a warning appears.

- `last` remembers the last real username.
- `plan` holds the shared Buy next: one queue order, skipped IDs and the
  hide-skipped setting across every wishlist, plus a `meta` map of metadata
  snapshots (title, artist, artwork, url) for queued releases so entries from
  other lists render anywhere. Entries without snapshots can arrive from
  version 1 backups; they render as placeholders until their wishlist is
  visited and never write themselves into `meta`. Neither skipping nor
  reordering changes Bandcamp. Other open tabs pick up plan changes live
  through storage events. Startup merges legacy per-username `plan:<username>`
  keys into the shared plan once, preferring the last-opened user's queue
  order, and enriches snapshots from every cached list those keys name.
- `appearance` stores theme, dark mode, interface size, tag count, table width,
  compact rows and queue, spacing, conversion, row-action visibility, tag
  wrapping, price column order and Buy next placement, folding and floating
  vertical position.
  `currency` stores the display choice, including Original. `help-seen`
  stops the help icon's ripple and white pulse after the first opening, and
  `view-seen` does the same for the View button.

### Portable backups

View > Plan backups exports JSON with `format: "wishcrate"`, `version: 2`,
`plan`, `appearance` and `currency`. The plan contains the ordered `queue`,
`skipped`, `hide` and the `meta` snapshots. Import validates the file and
previews the queued and skipped counts before asking for confirmation, then
replaces the saved plan. Version 1 files still validate: their per-username
`plans` merge into one queue in file order, without snapshots. Restore leaves
caches, `last` and `help-seen` alone. Preferences are optional on restore.
A failed write triggers rollback of completed writes; localStorage does not
support a transaction across tabs. Export before replacing the plan. The file
never goes to the server.

## Interface behaviour

- The header holds the loaded release count beside the user identity and the
  display-currency selector. Hide skipped remains part of the plan rather
  than an appearance preference, exposed in the View menu.
  Reset view options restores the menu defaults, expands Buy next and returns
  it to the default floating position, clears the explicit dark-mode choice so
  the browser setting applies, and turns Hide skipped off without deleting
  queue or skipped-release data.
- Selecting a wishlist stores the username in browser history state rather
  than the address bar. The link beside Refresh includes `?user=` for sharing.
  Opening that link takes precedence over the saved username. Switching lists
  or opening the demo removes the old query parameter. Back and Forward
  restore the selection for each entry.
- The table uses fixed layout. Natural release widths are measured in one
  batched max-content pass per release and cached until the list, font, compact
  table setting or interface size changes. By default Release uses the 85th
  percentile of those widths, capped at 500px and 45% of the table, so long
  compilation titles can wrap without narrowing the tags on every row. Wrapped
  titles balance their line lengths where the browser supports it. Price fits
  the widest visible formatted amount plus 4px, with a 44px minimum and a
  110px maximum. The genre tags column absorbs the remaining width.
- Wrapped genre tags balance their lines by exact partitioning. Native
  balancing does not even out rows of atomic inline-boxes, so the column
  fitting pass binary-searches the narrowest width still wrapping to the
  minimum line count and forces the split with explicit break elements in
  every browser. Chip widths are fractional layout measurements normalised
  for interface zoom. Integer widths and canvas text metrics both
  undershoot - the rounding accumulates across a row, and Firefox shapes
  glyphs wider than `measureText` reports - either error leaving rows
  marginally wider than the column outside the balancing gate to render
  greedy, one-chip overflow lines. Only rows whose computed
  split changes are rewritten, and trimmed tags never enter the DOM so the
  measured inventory always matches what renders.
- Try not to wrap genre tags and Try not to wrap release names expand the
  desktop wishlist into 12px outer margins once at least 701px of layout width
  remains after interface zoom, but only as far as the content needs. The
  fitting pass measures the natural no-wrap widths, adds what the default
  layout lacks and clamps the expanded width back down to exactly that -
  content that already fits changes nothing. They use a 330px sidebar when
  Buy next sits alongside the wishlist. Natural tag-chip widths are layout
  measurements. The allocator compares candidate Release widths against the
  flexible space, using the average estimated number of extra wrapped lines in
  each column. Tags-only never spends the extra width on Release, release-only
  never narrows Release below the default, and enabling both weights the two
  kinds of wrapping equally. Outliers can still wrap; the table stays inside
  its panel rather than scrolling under sticky prices and actions.
- Details are prefetched 600px beyond the viewport. Arriving details are
  batched, and wheel or touch scrolling defers row mutations until shortly
  after scrolling stops. When applied, row updates and column fitting preserve
  the position of a row about two-thirds down the viewport. Native scroll
  anchoring is disabled in the results panel so the two mechanisms do not
  double-compensate.
- Each release keeps its table row while the list is open. Filtering detaches
  rows and sorting moves them. Queue edits update changed position buttons
  without rebuilding the table, so artwork, expanded tags and focus survive.
- Buy next placement applies while the panel is expanded. Top places it before
  the wishlist, Floating overlays the right edge of the viewport, End places
  it after the wishlist, and Side keeps the original sticky sidebar. At mobile
  container widths Floating falls back to the in-flow layout, since the
  bottom-anchored panel otherwise reaches over the page header on short
  viewports. The floating banner centres its content vertically. The
  floating panel's vertical-arrow slider can be dragged or adjusted with the
  arrow keys. Its distance from the bottom of the viewport is remembered and
  clamped in layout pixels after accounting for interface zoom. An open
  player reserves the bottom row for playback and navigation. An empty
  floating queue uses an 80px rather than 115px drop target. Compact Buy next
  reduces an expanded floating header to 40px with a 19px title and omits its
  explanatory paragraph, and tightens the header and totals vertical padding
  across placements. The crate illustration stands 40px clear of the right
  edge in the floating panel so it never crowds the repositioning handle.
  Folding always turns the queue into a compact strip above the
  list, and tighter section spacing slims the strip's inner vertical padding
  to 6px. Folding does not itself select the expanded width preferences; the
  floating layout keeps the same outer width and Release column, while a
  folded Side queue naturally leaves the sidebar column free for the table.
  Once pinned, the strip keeps the expanded floating panel's zoom-adjusted
  12px clearance from the viewport edge, even when that carries it beyond
  the wishlist column.
- The width preferences use 12px side margins on desktop and a 330px Buy next
  sidebar when the queue sits alongside the wishlist.
- The player uses 4px of vertical inner padding. Tighter section spacing
  reduces the search-row controls to 38px high and reduces the horizontal
  padding inside the search field to 10px. It also slims the page header to
  38px with 32px controls, shrinks the wordmark and drops the tagline. At
  700px or less of post-zoom
  layout width the player drops its title link and tightens its gaps so the
  embedded controls keep most of the width. Beyond 1000px of post-zoom width
  the search row gains proportional end margins of 2.5% up to 32px, unless
  tighter section spacing is keeping them flush.
- With at least 940px of layout width after zoom, the scroll arrows sit
  beside the open player. Otherwise they sit above it, left of an expanded
  floating queue. At 520px or less that queue hides the arrows. When the
  viewport is shorter than 600px after interface zoom, non-side Buy next
  layouts hide their explanatory text and drop target so entries retain the
  limited height.
- Row actions (queue, buy, skip) are always visible in a 128px right-aligned
  sticky column by default. Purchase actions remain links for valid release
  URLs; once details load, a release without a digital purchase option shows a
  struck-through currency symbol rather than replacing the action with text.
  The price column is sticky beside it in the default column order, keeping
  both available if the table ever scrolls horizontally within its panel.
  With Price before genre tags the price moves ahead of the tags and unpins,
  while the actions stay pinned in either order. Show
  row actions on hover only removes the action column's width when at least
  701px of post-zoom layout width remains on hover-capable devices; the
  buttons appear over the price on row hover or focus, hiding it. Devices
  without hover, and zoomed layouts using mobile rows, keep the actions
  visible.
- Keyboard-only operation starts with visually hidden shortcut buttons for
  search, Buy next and the player. Up and Down in the wishlist move the same
  kind of control between adjacent rows. Buy next entries are list items with
  release names and positions; their move and remove controls are named for
  the release. Queue, skip and reorder outcomes go to an aria-live status,
  and focus moves to the same control or a neighbour when rendering replaces
  an entry.
- The help ripple and playing indicator honour `prefers-reduced-motion`.
  Genre filters expose pressed state, the table and player have labels, and
  both dialogs have accessible names.
- Compact wishlist and Buy next rows are on by default, and the tag control
  starts on All. Queued rows use a tint of the selected theme and show their
  Buy next position in place of the add button.
  Clicking a genre tag filters by it, highlights matching tags across the
  table and clicking again clears the filter. The playing release keeps an
  accent-outlined cover with a pulsing indicator in both lists.
- Dragging a row dims it and gives it a dashed accent outline until the drag
  ends. The floating scroll controls hide only the arrow for the edge the
  page is already at, keeping the opposite direction available.
- Interface size scales the whole interface with CSS zoom in five steps:
  1, 1.15, 1.35, 1.6 and 1.9, defaulting to Medium (1.35). Primary
  width-responsive layout breakpoints use body container queries, so the
  remaining post-zoom width decides whether desktop table columns or mobile
  rows apply. The former
  0.85 setting falls back to XS (1).
- Dark mode follows the browser's preferred colour scheme until the user
  toggles it explicitly, after which the saved choice wins. The theme picker
  arranges eight accent themes in four columns, or two on narrow layouts.
  Each colour dot has a 2px dark separating ring so it remains visible on
  the selected label.

## Deployment checks

See [README](README.md) for local commands. Vercel uses
`vercel.json` to publish `public/` and the three Python endpoints in `api/`,
which each reuse the shared handler in `server.py`. `requirements.txt` pins
runtime dependencies. No Python service needs to run on the developer's
machine after deployment. The Python preset collects static paths before
the build. Stage hashed files locally before upload. The remote build checks
their bytes before publishing the stamped HTML.

`.github/workflows/checks.yml` runs the offline parser suite, stamps the page
with `scripts/stamp.mjs --write`, then runs `node scripts/smoke.mjs --built` with
the Ubuntu runner's preinstalled Chrome. The workflow uses no secrets or
project-specific services. Browser checks block external HTTPS requests so
artwork, embeds and exchange-rate availability do not make them flaky. They
also fail on browser exceptions and security or Content Security Policy reports.

Before deploying, run `node scripts/smoke.mjs` for the layout regression
checks and `python3 -m unittest discover -s tests` for the parser tests.
The smoke script reuses a running development server, but always replaces a
built-mode one - it registers hashed asset paths at startup and cannot see a
rebuild - finding occupants by socket lookup and validating the process
cmdline before killing, so no pgrep pattern can ever match the invoking
shell. It drives headless
Chromium against the deterministic demo list and exits non-zero on failure.
The demo rows carry real tag-rich releases from @mxmilkiib, so width tests
first neutralise every row's tags and titles, then craft the rows they
measure. `setAppearance` reloads the page and wipes in-page sample mutations,
so overrides belong after the final reload, and crafted tag lists need slack
against the column widths they exercise because fonts measure differently
across environments.
The parser tests run offline against trimmed real-world fixtures in
`tests/fixtures/`, regenerated with `python3 scripts/harvest_fixtures.py`; running it with `--check`
checks that both live pages and committed fixtures still parse without
overwriting them. It does not compare the fan's current releases or prices
with past values. The manual checks below cover pagination, deployment and
real imports that the demo and offline tests do not exercise.

1. Verify the account with `vercel whoami`, then run `node scripts/stamp.mjs --stage`
   and `vercel deploy --prod --skip-domain` from the project root. Keep the
   Python preset. Use `vercel curl` to compare the HTML and all four hashed
   assets with the local build before promotion.
2. On the candidate, import a public fan with multiple pages. Verify the avatar,
   later releases, tags and digital prices. HTTP 200 alone is insufficient:
   Bandcamp can return a browser challenge instead of release data.
3. Queue and skip releases, reload, and verify persistence. Check the floating
   top and bottom controls midway through the list at desktop and mobile widths.
4. Publish the verified candidate with `vercel promote <deployment-id>`. Record the URL
   and results here. Verify again on production because network behaviour can differ.

## Deployment log

2026-12-18 - deployed to https://bandcamp-wishlist-list.vercel.app through the
preview at bandcamp-wishlist-list-nyfwor9lt-milkii-brewsters-projects.vercel.app.
Preview deployments sit behind Vercel Authentication, so preview verification
used `vercel curl`: the wishlist endpoint returned the avatar, fan ID and 718
total with correct first-page items, `/api/more` paginated (page two yielded 100
further releases) and `/api/details` returned correct tags, prices and the
minimum-price flag against live Bandcamp.

Production verification afterwards, in headless Chromium against the live
site with the 718-release list: all rows rendered, the avatar image loaded,
tags and prices arrived for the visible rows, queue and skip entries survived
a reload, the floating scroll controls appeared midway through the list, and
the mobile grid stayed intact at 390px. The detail endpoint answered the first
request with `x-vercel-cache: MISS` and the repeat with `x-vercel-cache: HIT`,
confirming the shared edge cache works as designed. Vercel strips the
`s-maxage` and stale directives downstream after consuming them, so browsers
see only `public, max-age=0` - expected behaviour.

2026-12-18 (second deployment) - self-hosted fonts, Content Security Policy,
multi-tab plan sync, player-aware queue clamping and the fiat-only currency
menu. Verified on production in headless Chromium: all 718 rows, DM Sans
active from the same origin, Frankfurter rates loading through the CSP,
161 currency options with no crypto or metals, the player iframe created,
cover art decoding and zero CSP violations or error-level logs. The edge
cache still answers `x-vercel-cache: HIT` with a rising age. One real-world
find: a wishlist release deleted on Bandcamp answers 404, which now reads
"This release is no longer available." instead of the wishlist error.

2026-12-19 (third deployment) - five-step interface size scale, year-long
immutable caching for fonts and images, detail edge caching extended to a
day, edge caching for wishlist and pagination responses (thirty minutes
fresh, six hours of background refresh), and the refresh nonce bypass.
Verified on production: fonts, logo, favicon and og image answer
`max-age=31536000, immutable` while `style.css` and `app.js` keep
`must-revalidate`; the wishlist endpoint answers `x-vercel-cache: MISS`
then `HIT` on repeat organic requests, while a nonced request bypasses
with `MISS` against a warm cache. Errors remain uncached. The nonce's
propagation through the whole pagination chain was verified in a live
browser session locally.

2026-12-19 (fourth deployment) - the price column width now adapts to its
content instead of a fixed 60px, floored at 60px and capped at 110px.
Verified on production in headless Chromium with the live 718-release list:
the column width adapts as converted prices demand (72px for the initial
GBP-priced rows), no price wraps or clips in converted or original currency
modes at desktop or narrow widths, and the compact GBP-only case keeps the
60px floor.

2026-12-19 (fifth deployment) - the interface size scale shifts up a step,
each button applying the size of the next one down (XS 1, S 1.15, M 1.35,
L 1.6) with XL growing to 1.9, and the Buy next panel colours now derive
from the theme accent with oklch colour mixing instead of hardcoded ember
oranges. Verified locally in headless Chromium before deploying: all five
zooms apply and persist, stored legacy values land on matching buttons
(0.85 migrates to the new floor), and the banner tints correctly in ocean,
forest, plum, rose and teal in both light and dark modes while ember keeps
the original look. Verified on production after deploying: the served markup
carries the new radio values and the stylesheet the colour-mix rules.

2026-12-19 (sixth deployment) - replaceable caches move from localStorage
to IndexedDB while queues, skips and preferences remain in localStorage;
portable JSON backups export and restore those plans with a preview;
switching lists cancels obsolete wishlist, pagination, avatar and detail
requests; rows update incrementally; keyboard and accessibility support
expands; first-use defaults become compact Buy next and all tags; and
wrapped release titles balance their line lengths. Verified locally before
deploying with 62 browser checks, 19 offline parser checks and the live
Bandcamp fixture check. The detailed production browser verification below
covers the same client code together with the seventh deployment's build
identifier correction.

2026-12-19 (seventh deployment) - build identifiers now parse and normalise
`vercel.json` before hashing because Vercel injects project metadata and
canonicalises the configuration in its build workspace. Verified on
production: the build log and deployed Help marker both report
`871c3f2a82`, matching `node scripts/stamp.mjs` locally; wishlist,
pagination and detail endpoints return live Bandcamp data, with
`x-vercel-cache: HIT` and rising ages on repeat requests. A fresh headless
Chromium profile passed all nine production checks: the expected build
marker, Medium 1.35 zoom, compact wishlist and queue defaults, all-tags
default, balanced title wrapping, all 718 live rows with avatar, tags and
prices, incremental queue interaction, compact queue entries, a populated
fiat currency menu, queue persistence across reload, and no browser
exceptions or Content Security Policy reports.

2026-12-19 (eighth deployment) - added Help links, stable genre tag columns,
theme colours and a theme-aware Buy next crate. The build logged `97f8bdfb66`
but Vercel served the original `public/` rather than `dist/`. The browser
passed eight of nine checks, including the 718-release import and queue
persistence, but Help said Local development. The hashed stylesheet returned
404. Wishlist, pagination and detail endpoints all returned live data.

2026-12-19 (ninth deployment) - writing to `public/` under the Python preset
published the updated HTML (`12cab13013`) but not the four new asset paths.
All four returned 404 and the production browser timed out loading the demo.
All three API routes still worked. Promoted deployment eight again and
confirmed the original page and script were available.

2026-12-19 (tenth deployment) - staged the hashed assets before upload.
Attempts to disable the Python preset failed function detection before
deployment. Kept the preset and checked the HTML and all four files byte
for byte against the local build before promoting `dpl_HL75SfsstwQzdzS22TU7uY7ThmrB`
to https://bandcamp-wishlist-list.vercel.app/. Production Help reports
`77010d62de`. HTML revalidates; both scripts, CSS and crate SVG match their
filename hashes and return `max-age=31536000, immutable`. Live endpoints
returned 718 releases, 100 on the next page and seven tags with a USD 13
price. All nine production browser checks passed, including queue persistence
and no exceptions or CSP violations. Local checks: 66 development, 67 built
and 19 parser checks passed.

2026-12-19 (eleventh deployment) - inset wishlist actions by 10px and let
outside clicks dismiss Help. Verified the candidate HTML and all four hashed
assets against the local build and checked the wishlist API before promoting
`dpl_EBf36mEnhUwvViB3ZjLjAUfWvosE` to https://bandcamp-wishlist-list.vercel.app/.
Build `a79bf5791a` passed all 11 production browser checks, including both
changes and queue persistence. HTML revalidates and assets remain immutable.
Live endpoints returned 718 releases, 100 on the next page and seven tags
with a USD 13 price. Local checks: 67 built browser and 19 parser tests passed.

2026-12-19 (twelfth deployment) - added a share link beside Refresh, kept
wishlist selections out of the address bar, narrowed the price column and
reordered row actions to queue, buy, skip. Checked the candidate HTML and
four assets against the local build and verified the wishlist API before
promoting `dpl_3DHykvFD2ZuqNvvgynGxEKufgDmu` to https://bandcamp-wishlist-list.vercel.app/.
Build `b49b68d31c` passed all 12 production browser checks, including price
fit, action order, share URL and queue persistence. HTML revalidates and all
four assets remain immutable. Live endpoints returned 718 releases, 100 on
the next page and seven tags with a USD 13 price. Local checks: 71 built
browser and 19 parser tests passed.

2026-12-19 (thirteenth deployment) - let Never wrap genre tags use spare
screen width and let Wider expand long release titles while preserving tag
rows that fit. Checked the candidate HTML byte for byte against the local
build, matched all four hashed assets and verified wishlist, pagination and
release-detail API responses before promoting `dpl_4rY7TqqDYyr781i531RezWGkx5em`
to https://bandcamp-wishlist-list.vercel.app/. Build `f6630940ae` passed all
12 production browser checks, including table expansion, Release growth, tag
wrapping, price clearance and queue persistence. HTML revalidates, assets are
immutable and the wishlist API answered from the edge cache. Local checks: 74
built browser and 19 parser tests passed.

2026-12-20 (fourteenth deployment) - balanced the tag and release width
preferences, made width breakpoints follow the post-zoom layout width, added
the publication-age footer and shortened the empty floating queue. Checked the
candidate HTML byte for byte against the local build, matched all four hashed
assets and verified wishlist, pagination and release-detail API responses
before promoting `dpl_5gJrtUybXSajyUYcfTXvHCbzV25D` to
https://bandcamp-wishlist-list.vercel.app/. Build `1ec0b7572f` passed all 15
production browser checks, including footer age and exact publication time,
the 80px empty drop target, balanced width allocation, price clearance, all
718 live rows and queue persistence. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live endpoints
returned 718 releases, 100 on the next page and seven tags with a USD 13
price. Local checks: 79 built browser and 19 parser tests passed.

2026-12-20 (fifteenth deployment) - kept row purchase actions as links,
using a struck-through currency symbol only when a digital purchase is
unavailable, and rewrote detail failure recovery copy to name prices and
tags plainly. Checked the candidate HTML byte for byte against the local
build, matched all four hashed assets and verified wishlist, pagination and
release-detail API responses before promoting `dpl_J1s5VnGCEkScy8SkxKejQa2jxnmj`
to https://bandcamp-wishlist-list.vercel.app/. Build `bfd6a32528` passed all
17 production browser checks, including purchase links, explicit retry text,
footer age, width allocation, all 718 live rows and queue persistence. HTML
revalidates, all four assets are immutable and the wishlist API answered
from the edge cache. Live endpoints returned 718 releases, 100 on the next
page and seven tags with a USD 13 price. Local checks: 81 built browser and
19 parser tests passed.

2026-12-20 (sixteenth deployment) - grouped the View menu by interface,
wishlist and Buy next controls, added a reset link that restores view
defaults without deleting queue or skip choices, made folding independent
of width preferences, and aligned hover-only action and short-viewport
breakpoints with the post-zoom layout. Checked the candidate HTML byte for
byte against the local build, matched all four hashed assets and verified
wishlist, pagination and release-detail API responses before promoting
`dpl_GNekTeGhqVKGy86onNm37japhAFe` to
https://bandcamp-wishlist-list.vercel.app/. Build `81408d5098` passed all 24
production browser checks, including reset state preservation, folding width
stability, zoomed hover actions, all 718 live rows and queue persistence.
HTML revalidates, all four assets are immutable and the wishlist API answered
from the edge cache. Live endpoints returned 718 releases, 100 on the next
page and seven tags with a USD 13 price. Local checks: 88 built browser and
19 parser tests passed.

2026-12-20 (seventeenth deployment) - regrouped the View menu into
logical Appearance, Wishlist and Buy next sections, with plan backups and
Reset view options at the bottom. Checked the candidate HTML byte for byte
against the local build, matched all four hashed assets and verified
wishlist, pagination and release-detail API responses before promoting
`dpl_BZPmgdH1j3PEXRdZ3yExX483tVL7` to
https://bandcamp-wishlist-list.vercel.app/. Build `bbea49768f` passed all
26 production browser checks, including menu section ordering and reset
visibility at mobile and desktop widths, reset state preservation, folding
width stability, all 718 live rows and queue persistence. HTML revalidates,
all four assets are immutable and the wishlist API answered from the edge
cache. Live endpoints returned 718 releases, 100 on the next page and seven
tags with a USD 13 price. Local checks: 88 built browser and 19 parser tests
passed.

2026-12-20 (eighteenth deployment) - moved Buy next placement and density
controls into the View menu's Appearance section, kept genre-tag wrapping
before release-name wrapping, and right-aligned Reset view options below a
divider. Checked the candidate HTML byte for byte against the local build,
matched all four hashed assets and verified wishlist, pagination and
release-detail API responses before promoting
`dpl_B498Xz5KTkZpQbGj5YSvjQe9ubsE` to
https://bandcamp-wishlist-list.vercel.app/. Build `59d778a407` passed all 27
production browser checks, including menu ordering, reset alignment and
divider styling, mobile and desktop reset visibility, all 718 live rows and
queue persistence. HTML revalidates, all four assets are immutable and the
wishlist API answered from the edge cache. Live endpoints returned 718
releases, 100 on the next page and seven tags with a USD 13 price. Local
checks: 89 built browser and 19 parser tests passed.

2026-12-20 (nineteenth deployment) - moved hover-only row actions beside
Compact wishlist, widened the selected theme swatch ring, reduced the compact
floating Buy next header to 54px by omitting its explanatory paragraph, and
aligned the pinned folded strip with the expanded floating panel's viewport
edge spacing across interface sizes. Checked the candidate HTML byte for byte
against the local build, matched all four hashed assets and verified wishlist,
pagination and release-detail API responses before promoting
`dpl_8RvJhdygQ2nyckdy84d2h171o2Jf` to
https://bandcamp-wishlist-list.vercel.app/. Build `e75745e2c6` passed all 29
production browser checks, including the reordered menu, swatch ring, compact
floating header, folded edge spacing, reset state preservation, folding width
stability, all 718 live rows and queue persistence. HTML revalidates, all four
assets are immutable and the wishlist API answered from the edge cache. Live
endpoints returned 718 releases, 100 on the next page and seven tags with a
USD 13 price. Local checks: 92 built browser and 19 parser tests passed.

2026-12-20 (twentieth deployment) - separated Buy next placement and density
controls into their own View menu section between Appearance and Wishlist.
Checked the candidate HTML byte for byte against the local build, matched all
four hashed assets and verified wishlist, pagination and release-detail API
responses before promoting `dpl_9ZaJgfLYQDLNvFvDxFzsG3EjURUS` to
https://bandcamp-wishlist-list.vercel.app/. Build `12c1c61815` passed all 29
production browser checks, including the Appearance, Buy next, Wishlist and
Plan backups heading sequence at mobile and desktop widths, reset visibility,
all 718 live rows and queue persistence. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live endpoints
returned 718 releases, 100 on the next page and seven tags with a USD 13
price. Local checks: 92 built browser and 19 parser tests passed.

2026-12-20 (twenty-first deployment) - centred the selected theme swatch ring
by replacing the rasterised box-shadow with a true 2px border on a 12px
circle, and moved the Buy next section below the Wishlist section in the View
menu. Checked the candidate HTML byte for byte against the local build,
matched all four hashed assets and verified wishlist, pagination and
release-detail API responses before promoting
`dpl_CWJFfzw9LJzLv51pNuywHTfEUcP2` to
https://bandcamp-wishlist-list.vercel.app/. Build `2db3d18f64` passed all 29
production browser checks, including the Appearance, Wishlist, Buy next and
Plan backups heading sequence at mobile and desktop widths, the centred
swatch ring measured independently of interface zoom (Chromium resolves
border widths divided by zoom), reset visibility, all 718 live rows and
queue persistence. HTML revalidates, all four assets are immutable and the
wishlist API answered from the edge cache. Live endpoints returned 718
releases, 100 on the next page and seven tags with a USD 13 price. Local
checks: 92 built browser and 19 parser tests passed.

2026-12-20 (twenty-second deployment) - inset the search row ends
proportionally (2.5% up to 32px) beyond 1000px of post-zoom page width
unless tighter spacing is active, tightened the compact Buy next banner to
50px with 8px vertical padding when floating, reduced compact totals
padding to 6px and the compact estimated-total figure to 17px. Checked the
candidate HTML byte for byte against the local build, matched all four
hashed assets and verified wishlist, pagination and release-detail API
responses before promoting `dpl_M1UdkDiqpiT7MXqCrB6CivdBKFt8` to
https://bandcamp-wishlist-list.vercel.app/. Build `5fb3bcbd9e` passed all
31 production browser checks, including the wide search-row inset, the
compact inner-edge measurements, all 718 live rows and queue persistence.
HTML revalidates, all four assets are immutable and the wishlist API
answered from the edge cache. Live endpoints returned 718 releases, 100 on
the next page and seven tags with a USD 13 price. Resolved padding and
font-size values are not zoom-adjusted in Chromium the way border widths
are, so the harnesses measure them uncorrected. Local checks: 95 built
browser and 19 parser tests passed.

2026-12-20 (twenty-third deployment) - removed the slack below the compact
floating Buy next title by reducing its header to 44px (the crate artwork
never affected layout; it is painted behind the content), shifted the
floating crate 40px clear of the right edge so the repositioning handle
sits on plain header background, and slimmed the tight-mode page header to
38px with 32px controls, a smaller wordmark and no tagline. Checked the
candidate HTML byte for byte against the local build, matched all four
hashed assets and verified wishlist, pagination and release-detail API
responses before promoting `dpl_2ibaHGP5YaNiaPntQnY8hFGNWuF6` to
https://bandcamp-wishlist-list.vercel.app/. Build `be078aea21` passed all
33 production browser checks, including the banner height, crate-handle
clearance, tight header geometry, all 718 live rows and queue persistence.
HTML revalidates, all four assets are immutable and the wishlist API
answered from the edge cache. Live endpoints returned 718 releases, 100 on
the next page and seven tags with a USD 13 price. Local checks: 97 built
browser and 19 parser tests passed.

2026-12-20 (twenty-fourth deployment) - balanced wrapped genre-tag lines by
moving the chips from flex wrapping to balanced inline layout (flex lines
cannot be balanced; the column allocator now reads chip margins instead of
the vanished flex gap), closed the default-spacing header toward the search
row (layout margin 22 to 10px, search row 12 to 8px) and slimmed the
default header bar to 60px with the View menu inset to match. The View
button now pulses like the help icon until first use, the compact floating
banner dropped to 40px, and the queue list no longer reserves 80px of
height it does not need, so a lone entry sits flush above the drop target.
Checked the candidate HTML byte for byte against the local build, matched
all four hashed assets and verified wishlist, pagination and
release-detail API responses before promoting
`dpl_232ca1NNUz7p3TKEYr7eHcCPY33B` to
https://bandcamp-wishlist-list.vercel.app/. Build `7622a234a5` passed all
35 production browser checks, including the first-use pulse, banner height,
zero single-entry list slack, all 718 live rows and queue persistence. HTML revalidates, all four assets are immutable and the
wishlist API answered from the edge cache. Live endpoints returned 718
releases, 100 on the next page and seven tags with a USD 13 price. Local
checks: 101 built browser and 19 parser tests passed.

2026-12-20 (twenty-fifth deployment) - fixed balanced tag wrapping in
Firefox, where `text-wrap:balance` is a complete no-op for atomic
inline-boxes (proven with a controlled replica: byte-identical output
balanced or not, while plain text in the same page balanced correctly).
No engine can be trusted with the chips, so the fitting pass now
partitions them exactly itself: canvas-measured widths, a binary search
for the narrowest width still wrapping to the minimum line count, and
explicit break elements forcing the split. Only rows whose computed
split changes are rewritten. Both engines now produce identical
partitions, verified end to end in headless Firefox through a
hand-written Marionette client and in Chromium. Checked the candidate
HTML byte for byte against the local build, matched all four hashed
assets and verified wishlist, pagination and release-detail API
responses before promoting `dpl_DpvASgue4S4HYmwsKqBuFqvPjR3k` to
https://bandcamp-wishlist-list.vercel.app/. Build `efdb1f1820` passed
all 36 production browser checks, including a new assertion that every
multi-line live tag row carries its forced breaks. HTML revalidates,
all four assets are immutable and the wishlist API answered from the
edge cache. Live endpoints returned 718 releases, 100 on the next page
and seven tags with a USD 13 price. Local checks: 101 built browser and
19 parser tests passed.

2026-12-21 (twenty-sixth deployment) - made the width preferences expand
the layout only as far as the measured content needs rather than to the
viewport edges unconditionally, gave the pulsing View button a
persistent glowing outline (the help ripple dissipates too quickly to
read around a wide rectangle), unified the menu section headings at the
Appearance size, shrank the compact floating Buy next title to 19px and
slimmed the folded strip to 6px inner vertical padding under tighter
section spacing. Checked the candidate HTML byte for byte against the
local build, matched all four hashed assets and verified wishlist,
pagination and release-detail API responses before promoting
`dpl_FVhvZ6jXxqWywgYwpkRasZgkCpYn` to
https://bandcamp-wishlist-list.vercel.app/. Build `37c23be4f2` passed
all 36 production browser checks. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live
endpoints returned 718 releases, 100 on the next page and seven tags
with a USD 13 price. Local checks: 104 built browser and 19 parser
tests passed.

2026-12-21 (twenty-seventh deployment) - recruited the demo list from
@mxmilkiib's real wishlist: eleven albums carrying nine to sixteen tags
each instead of the old two-to-three-tag curation, with authentic
artwork, mixed currencies and Bandcamp's own title messiness (zero-width
spaces included, written as visible escapes in the source). The seeded
first-use queue moved to the corresponding new releases. The width-preference
tests needed recalibration rather than plain updates: rows under measurement
are now neutralised except the crafted ones, crafted tag lists sit centrally
in their viable width windows with slack for cross-environment font metrics,
and the tag-balance test builds deterministic chips instead of cloning the
richest row. The production harness turned out never to have been committed
and was lost with the uncommitted tree, so `scripts/production.mjs` is now
reconstructed and tracked: leaner than its predecessor but covering the live
API, edge caching, immutable assets, first-use geometry, the demo render,
queue persistence and live-row tag balancing. Checked the candidate HTML
byte for byte against the local build, matched all four hashed assets and
verified wishlist, pagination and release-detail responses before promoting
`dpl_31RCfNMAzRA4wFnDmENeEHR6G8K8` to
https://bandcamp-wishlist-list.vercel.app/. Build `405ab07a47` passed
all 25 production checks. HTML revalidates, all four assets are immutable
and the wishlist API answered from the edge cache. Live endpoints returned
855 releases, 100 on the next page and live details with tags and prices.
Local checks: 103 development browser, 104 built browser and 19 parser
tests passed.

2026-12-22 (fortieth deployment) - retried exchange-rate fetches with
widening gaps and scripted the deployment pipeline. A failed frankfurter
fetch at page load had stranded conversion for the whole session; the
fetch now retries after two, eight and thirty seconds, verified with
network-level interception failing two full batches before recovery. The
stamp now wipes its generated asset directories rather than accumulating
stale hashes, and this deployment was the first end-to-end run of
`scripts/deploy.mjs`: both suites, stamping, upload with output captured
to a file, byte verification against dist, promotion, the EXPECTED_BUILD
update, propagation polling and this harness, exiting at the first
failure. Checked the candidate HTML byte for byte against the local
build, matched all four hashed assets and the og image, and verified
the wishlist API before promoting `dpl_4hnGnvL111gZAwBMnrWxDdEXJU4u` to
https://bandcamp-wishlist-list.vercel.app/. Build `85e385ce59` passed
all 25 production checks. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live
endpoints returned 857 releases and live details with tags and prices.
Local checks: 106 development browser and 107 built browser, both run
inside the pipeline itself.

2026-12-22 (thirty-ninth deployment) - made Buy next one shared queue
across wishlists. The per-user queues silently dropped entries absent
from the open list on every load and save, so visiting another wishlist
lost them; the queue now persists under one shared key, entries carry
metadata snapshots (title, artist, artwork and link) so releases from
other lists render anywhere, and startup merges legacy per-user plans
once, preferring the last-opened user's order and enriching snapshots
from the cached lists the legacy keys name. Entries arriving without
snapshots from version 1 backups render as placeholders that heal when
their wishlist is visited. Backups are version 2 with the shared plan;
version 1 files still import, merging their per-username queues in file
order. The migration itself is exercised end to end in the smoke suite:
cache move, key merge, enrichment and foreign rendering in the demo.
Checked the candidate HTML byte for byte against the local build,
matched all four hashed assets and the og image, and verified the
wishlist API before promoting `dpl_3rqUx8LB12aXKMKAuDrpy4AbEsXi` to
https://bandcamp-wishlist-list.vercel.app/. Build `1dd580751a` passed
all 25 production checks. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live
endpoints returned 857 releases and live details with tags and prices.
Local checks: 106 development browser, 107 built browser and a ten-step
cross-user browser pass covering persistence into a live wishlist view,
snapshot rendering, the round trip back and a reload.

2026-12-21 (thirty-eighth deployment) - moved the build publication line
into the help dialog and centred its demo button, and linked the AGPL
rationale from the license line. The page footer is gone; the bottom of
the help now reads the build label and age as one line, locally stating
not published as before. The license line gained a parenthetical link to
the case for the AGPL, the demo wishlist button sits centred, and the
help keeps the Harmonic Wheel see-also below it. Checked the candidate
HTML byte for byte against the local build, matched all four hashed
assets and verified the wishlist API before promoting
`dpl_27CX5JXCdMhDhGbajbxL67zq7QKh` to
https://bandcamp-wishlist-list.vercel.app/. Build `1b0ee664f3` passed
all 25 production checks. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live
endpoints returned 855 releases, 100 on the next page and live details
with tags and prices. Local checks: 104 development browser, 105 built
browser and 19 parser tests passed.

2026-12-21 (thirty-seventh deployment) - corrected the width fitting
under Price before genre tags, refreshed stale comments and docs, and
linked Harmonic Wheel at the bottom of the help. The layout width
fitting had kept a positional reference to the third and fourth header
cells as the fixed-width columns, so with the reorder active it counted
the tags column as fixed rather than the price; both are now found by
class and end position, measuring 184px in either order where the
positional assumption read 902 reordered. The tag balancing comment no
longer claims only Firefox needs manual breaks, the measurement notes
describe fractional layout widths rather than integer, and the help,
README and architecture notes now cover the mobile floating fallback,
the price column order and the see-also link. Checked the candidate HTML
byte for byte against the local build, matched all four hashed assets
and verified the wishlist API before promoting
`dpl_8pKVN9qgyntovodCnM2ax1K45eWA` to
https://bandcamp-wishlist-list.vercel.app/. Build `42080ba0e7` passed
all 25 production checks. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live
endpoints returned 855 releases, 100 on the next page and live details
with tags and prices. Local checks: 104 development browser, 105 built
browser and 19 parser tests passed.

2026-12-21 (thirty-sixth deployment) - narrowed the floating banner
centring to vertical only and rebuilt test server lifecycle management.
The floating Buy next banner keeps its content vertically centred but
the title returned to its natural left alignment. The browser suite now
finds port occupants by socket lookup and validates the process cmdline
before killing, replacing the pgrep pattern matching that could never
distinguish a server from the shell running it; the built-mode server is
always replaced rather than reused since it registers hashed asset paths
at startup and cannot see a rebuild, while the dev server reads public/
fresh per request and is reused as before. Checked the candidate HTML
byte for byte against the local build, matched all four hashed assets
and the og image, and verified the wishlist API before promoting
`dpl_D7upK566cAVJcMSebjyiJmkNBvWH` to
https://bandcamp-wishlist-list.vercel.app/. Build `bf532f5acc` passed
all 25 production checks. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live
endpoints returned 855 releases, 100 on the next page and live details
with tags and prices. Local checks: 104 development browser, 105 built
browser and 19 parser tests passed.

2026-12-21 (thirty-fifth deployment) - centred the floating Buy next
banner content and replaced the social preview image with a screenshot
of the application itself. The floating banner title now sits centred
in the panel; the crate artwork and drag handle keep their absolute
positions. The og image is regenerated from a capture of the demo in
dark mode at the standard 1200x630, and the sharing metadata gained
`og:site_name`, `og:image:type` and `twitter:image:alt` while the alt
text was rewritten to describe the screenshot rather than the logo it
replaced. Checked the candidate HTML byte for byte against the local
build, matched all four hashed assets and the og image, and verified
the wishlist API before promoting `dpl_2dtAioeX17WWsZViDTT15d9fQLyx`
to https://bandcamp-wishlist-list.vercel.app/. Build `2e96b54399`
passed all 25 production checks. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live
endpoints returned 855 releases, 100 on the next page and live details
with tags and prices. Local checks: 104 development browser, 105 built
browser and 19 parser tests passed.

2026-12-21 (thirty-fourth deployment) - stopped the floating Buy next
panel from burying the mobile header. Below the mobile container width
the floating placement now falls back to the in-flow layout, since the
bottom-anchored panel reached over the header on small viewports and
hid the username form behind itself; floating on desktop is unchanged.
The browser suite's mobile assertion inverted to match, and the mobile
price cell pinning plus the price header width now select by class so
the price-before-tags reorder cannot misplace them. Checked the
candidate HTML byte for byte against the local build, matched all four
hashed assets and verified the wishlist API before promoting
`dpl_HhFACtRiJDtVLU5rkVy1zRLmC968` to
https://bandcamp-wishlist-list.vercel.app/. Build `18775709e2` passed
all 25 production checks. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live
endpoints returned 855 releases, 100 on the next page and live details
with tags and prices. Local checks: 104 development browser, 105 built
browser and 19 parser tests passed.

2026-12-21 (thirty-third deployment) - trimmed the first-use queue
and fixed the restore dialog race the browser suite traced last session.
Eyes of Madness left the seeds and Ahuacatl moved to the skipped set,
leaving Plasticman, the Wannabe remix, Charlie B and Green Boson queued
with EXTENDED and Ahuacatl skipped. The restore dialog no longer
releases its backup when a cancel's asynchronous close event arrives
after a later preview has already reopened it, ending the intermittent
built-suite timeout whose trace showed incoming nulled before the apply
click. Checked the candidate HTML byte for byte against the local
build, matched all four hashed assets and verified the wishlist API
before promoting `dpl_89QmKXh1kgn5dhvodE7wAAhyGHXT` to
https://bandcamp-wishlist-list.vercel.app/. Build `c1d41d1d00` passed
all 25 production checks. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live
endpoints returned 855 releases, 100 on the next page and live details
with tags and prices. Local checks: 104 development browser, 105 built
browser and 19 parser tests passed.

2026-12-21 (thirty-second deployment) - seeded Tell Me What You Want
(Spice Girls - Wannabe RMX) in the first-use Buy next queue after
Ahuacatl, growing the demo queue to six entries in list order. Checked
the candidate HTML byte for byte against the local build, matched all
four hashed assets and verified the wishlist API before promoting
`dpl_8rSdnP79s1xqLu1teiFS9nTtj5Yg` to
https://bandcamp-wishlist-list.vercel.app/. Build `0973c6cb3c` passed
all 25 production checks. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live
endpoints returned 855 releases, 100 on the next page and live details
with tags and prices. Local checks: 104 development browser, 105 built
browser and 19 parser tests passed.

2026-12-21 (thirty-first deployment) - fixed the marginal balance
escape the thirtieth deployment's harness caught and swapped the demo
POLO LILLI track. Tag chips are now measured fractionally through
zoom-normalised bounding rectangles rather than integer-rounded offset
widths, closing the band where a row's true width overflows while its
measured width fits; the live Getstacked EP row that wrapped greedily
now balances. The demo list replaces the Re-Rewind edit with Tell Me
What You Want (Spice Girls - Wannabe RMX), another free eleven-tag
Bristol track. Checked the candidate HTML byte for byte against the
local build, matched all four hashed assets and verified the wishlist
API before promoting `dpl_B7n9bL8MGzVbwj8o38nAz1ScMJWN` to
https://bandcamp-wishlist-list.vercel.app/. Build `819a909fc6` passed
all 25 production checks. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live
endpoints returned 855 releases, 100 on the next page and live details
with tags and prices. Local checks: 104 development browser, 105 built
browser and 19 parser tests passed.

2026-12-21 (thirtieth deployment) - added a price-before-tags column
order option and finished the demo curation. The new appearance switch
moves the price column ahead of the genre tags, unpinning it from the
right edge while actions stay sticky, and the width fitter and live
price updates now find cells by class rather than fixed index. Volume 1
left the demo list, and Eyes of Madness, Charlie B and Green Boson joined
the seeded first-use queue, which now holds five entries. The width
preference tests were rewritten to measure the layout and iteratively
craft their inputs at runtime instead of relying on fixed strings, after
demo churn broke their calibration for the third time; a permanently
demanding long title now creates the width competition inherently. The
intermittent restore-backup timeout struck the built suite again and the
new wait instrumentation captured a genuine null-incoming failure inside
the restore dialog, so the browser suite now traces close and preview
events through the sequence for the next occurrence. Checked the
candidate HTML byte for byte against the local build, matched all four
hashed assets and verified the wishlist API before promoting
`dpl_6KXEnqf12xaJ9wwBzETvekFiZ9tE` to
https://bandcamp-wishlist-list.vercel.app/. Build `334b08dd21` passed 24
of 25 production checks: the live balance check caught one row (a
Getstacked EP with ten chips) wrapping greedily without explicit breaks,
traced to integer rounding in the chip measurements and fixed in the
thirty-first deployment. HTML revalidates, all four assets are
immutable and the wishlist API answered from the edge cache. Live
endpoints returned 855 releases, 100 on the next page and live details
with tags and prices. Local checks: 104 development browser, 105 built
browser and 19 parser tests passed.

2026-12-21 (twenty-ninth deployment) - fixed the unbalanced tag wrapping
reported from Firefox and refreshed the demo list again. Tag chip widths
now come from layout rather than canvas, closing the gate escape that left
marginally overflowing rows greedy in Firefox; verified end to end in
Firefox 162 over WebDriver BiDi with every wrapping production row carrying
forced breaks at line ratios near 0.9. The demo list replaces Dead Jungle
with Volume 1, Fiber-Optic Fur with Flaming June and Charlie B with Green
Boson E.P., then reinserts Charlie B and adds the audient void ahead of it
for thirteen rows. Tests now select their last row at runtime instead of
naming index ten, and the production harness relaxed its every-row tag
minimum since the curated list deliberately includes sparse rows. Checked
the candidate HTML byte for byte against the local build, matched all four
hashed assets and verified wishlist and pagination responses before
promoting `dpl_91YwVKMR8yWumuwEdHXakSfWWpg3` to
https://bandcamp-wishlist-list.vercel.app/. Build `cb8b1ff2d2` passed all
25 production checks. HTML revalidates, all four assets are immutable and
the wishlist API answered from the edge cache. Live endpoints returned 855
releases, 100 on the next page and live details with tags and prices.
Local checks: 103 development browser, 104 built browser and 19 parser
tests passed.

2026-12-21 (twenty-eighth deployment) - swapped four demo albums for
tag-rich tracks from @mxmilkiib's wishlist: EXTENDED - DJ Sliink (Football
Anthem), Ahuacatl, Charlie B - Little Man 160 Rework and the POLO LILLI
Re-Rewind edit replace the CoLD SToRAGE, Hi5ghost / Yuseemi, Calanhi and
Signum entries. Demo paths are now type-qualified so tracks build /track/
urls, and ids are stored as full strings since tracks carry t prefixes.
The title-balance test no longer names a specific release; it measures
whichever title wraps to two lines at runtime, so future demo changes
cannot break it. Browser waits that time out now report the stuck page
state (rows, dialog, currency, readyState) instead of a bare message,
laying a trap for the intermittent restore-wait flake seen in built-mode
runs. Checked the candidate HTML byte for byte against the local build,
matched all four hashed assets and verified wishlist, pagination and
release-detail responses before promoting `dpl_9fBQSqgA6ccVsVLDkNUwinYDLHN2`
to https://bandcamp-wishlist-list.vercel.app/. Build `234eff856d` passed
all 25 production checks. HTML revalidates, all four assets are immutable
and the wishlist API answered from the edge cache. Live endpoints returned
855 releases, 100 on the next page and live details with tags and prices.
Local checks: 103 development browser, 104 built browser and 19 parser
tests passed.

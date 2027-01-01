# AINEWS

An independent AI news reader and quota tracker with a [GitHub Pages frontend](https://riemann-chow-product.github.io/ainews/) and a [public data service](https://ainews-riemann-service.coros-4365.chatgpt.site/). The original Codex monitor stays at the project root. The AINEWS wordmark opens [Featured](https://riemann-chow-product.github.io/ainews/featured/).

## Using the site

- [Platform status](https://riemann-chow-product.github.io/ainews/status/) shows provider announcements and incident history for OpenAI, Claude, Google Cloud (Vertex AI and Gemini), DeepSeek, GitHub Copilot and Mistral AI. A saved report is never treated as a live all-clear. Each official source is checked independently through `/api/v1/platform-status`. The view refreshes every three minutes while visible and treats data older than fifteen minutes as unverified. Run `node scripts/seed-status.mjs` to update the archive.
- [Model finder](https://riemann-chow-product.github.io/ainews/advisor/) compares published API rates against the total token volume and budget you enter. It uses Arena coding or creative writing ranks for those tasks. Reasoning uses the mean of the math and hard-prompt ranks as a proxy. Results exclude missing data and collapse repeated configurations for the same provider ID. Run `node scripts/seed-tasks.mjs` to update the fallback.
- [Quota overview](https://riemann-chow-product.github.io/ainews/monitors/) compares all five calendars. Select a colored day for its sources or choose a product to see distributions for 30 days, 90 days or all records.

- [Reset calendars](https://riemann-chow-product.github.io/ainews/codex-reset/) cover Codex, Antigravity, Claude, Grok Bot and MiniMax. Use the arrow keys, Page Up and Page Down to move through days and months. Each date has a shareable URL. Confirmed events, credits and forecasts are separate. The 90-day interval calculation uses unique automatic reset dates in Beijing time. Separately announced banked grants count individually, including two on the same day. A rollout in progress is kept out of confirmed totals.
- [All news](https://riemann-chow-product.github.io/ainews/all/) supports keyword, category, first-party, topic, date, score and publisher filters. Press `/` to search. Open an item to read the summary and follow the original source. You can save items, mark them read and follow [topics](https://riemann-chow-product.github.io/ainews/topics/). Each of the 96 timelines combines the latest articles with relevant sourced milestones. Filter by year or focus on historical events.
- [Trending](https://riemann-chow-product.github.io/ainews/hot/) groups related articles over 48 hours. Each publisher contributes once. The weight of a report halves every 24 hours. The [story archive](https://riemann-chow-product.github.io/ainews/stories/) follows events reported by multiple publishers. [Daily, weekly and monthly digests](https://riemann-chow-product.github.io/ainews/daily/) include an archive, browser speech synthesis when available and Markdown export.
- [Model rankings](https://riemann-chow-product.github.io/ainews/leaderboard/) show 50 configurations per category across eight Arena categories. Compare up to four models, price a workload, plot the cost and performance frontier, or export CSV. Missing prices are excluded from the frontier.
- [Free credits](https://riemann-chow-product.github.io/ainews/free-tokens/) lists 55 allowances with provider terms, daily, weekly and monthly cycles, and a personal record of claims. Redemption takes place with the provider. Only offers with a published conversion are included in totals. CNY estimates use [ECB reference rates](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml), refreshed on demand every six hours. You can set a custom exchange rate or switch to USD.
- [Prompts](https://riemann-chow-product.github.io/ainews/prompts/) are original editable templates. Star frequently used ones or fill in placeholders. Shared links and QR posters exclude personal prompt inputs.
- [Account](https://riemann-chow-product.github.io/ainews/more/) includes appearance, language, reading data export and import, and user-initiated ChatGPT sync. [Feedback](https://riemann-chow-product.github.io/ainews/feedback/) is private and returns a receipt.
- [Integrations](https://riemann-chow-product.github.io/ainews/agent/) provides a downloadable [Skill](agent/SKILL.md), live JSON examples, six main RSS feeds, category subscriptions, [Markdown](llms.txt), [OpenAPI](openapi-v1.json) and a public [Streamable HTTP MCP endpoint](https://ainews-riemann-service.coros-4365.chatgpt.site/api/mcp) with read-only tools.

## Design and data boundaries

AIHOT inspired the original tracker. The layout uses the space beside the navigation rail for the calendar and selected day, a continuous feed with a trending list, and side-by-side digest entries on wide screens. AINEWS has independent branding, data processing, account records, editorial selections and prompt text. It does not embed the reference application or query its APIs. Every section has its own static entry point. Links to publishers, provider terms, original social posts, this repository and the AINEWS data service are intentional.

News consists of headline metadata, short excerpts and links. Chinese readers see matching Chinese titles and short summaries from `data/news-zh.json` first. The dictionary uses `itemKey(originalText)` so a changed headline never inherits its predecessor's wording. The device Translator API fills missing translations when a language pack is already installed. A download needs an explicit click. News that cannot be translated stays in the original language. Use the reading language control to switch back. No reading history, drafts or article text are posted to a translation service. See the [source status page](https://riemann-chow-product.github.io/ainews/sources/) for publisher availability. Scores and summaries can differ from those of other services. Digests are deterministic selections from the retained public feeds. A public metadata archive preserves article links, saved items and digest history as the live feed rotates. Its coverage begins with the imported feeds, and can have gaps when a publisher is unavailable.

Reset data comes from [Tooloy MCP](https://tooloy.com/docs/mcp), public posts and dated editorial annotations in `records.js`, `data/event-notes.json` and `lib/resets.js`. A forecast with no fixed time is shown under the date of the announcement until a matching grant is reported. Historical delivery observations attributed to AIHOT are individual reports. A published time may differ from the delivery time for a particular account. The app never reads the visitor’s quota or credentials.

Rankings use [LMArena leaderboard data](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), filtered by benchmark, joined and rounded. Prices are matched to a single provider and model in [Models.dev](https://models.dev/) under its [MIT license](data/MODELS-DEV-LICENSE). The five local product icons come from [Lobe Icons](https://github.com/lobehub/lobe-icons) under its [MIT license](vendor/LOBE-ICONS-LICENSE). The included [uqr license](vendor/UQR-LICENSE) covers the QR encoder in the browser bundle. Third-party publications, marks and data retain their original rights and licenses.

## Architecture

The repository root is published by GitHub Pages from `main`. `scripts/build.mjs` renders all entry points with relative asset paths and cache versions. There is no path rewrite, iframe, backend proxy to the reference site or catch-all redirect. `app.js` and `pages/` are browser source files. `lib/` contains the shared route catalog, calendar adapters, search, classification, ranking utilities and sync rules.

The ES module Worker in `service/index.js` uses D1 through the `DB` binding. Its schema is under `service/drizzle/`. Traffic triggers bounded, per-source refreshes with leases, backoff and last-good data. News sources use 20–60 minute intervals, calendars use 15 minutes, and the leaderboard uses 12 hours. Static seed data in `data/` remains available if a source or the service is unreachable. The public archive indexes headlines, URLs and excerpts when a feed changes. Batch requests to `/api/v1/items?ids=...` resolve up to 80 public article IDs at a time. The tracker can also query the public Tooloy MCP service from the browser. Offers are a reviewed catalog maintained in `data/offers.json`. Topic history is curated in `data/milestones.json`.

Hosted identity is provided by Sites. The top-level account window merges reading state only after confirmation. Both windows check the origin and the specific window sending each message. Account identifiers, emails, credentials and sign-in cookies stay off the Pages origin. Each account retains up to 4,000 item changes, including deletions. Users can clear local data in Account and erase cloud data in the signed-in window. Feedback is validated, rate-limited and stored separately.

The public base URL is `https://ainews-riemann-service.coros-4365.chatgpt.site`. Read `/api/v1/` for the resource index, `/feed.xml` for featured posts, `/api/mcp` for the public MCP transport and `/health` for database availability. The selection endpoint keeps the most recent 48 requested editions. Start with `/api/v1/selected/snapshot`. Follow `page.nextCursor` and use the final `cursor` for `/api/v1/selected/changes`. A 410 response means the edition has expired. Reuse ETags as `If-None-Match` to avoid transferring unchanged responses. The platform-managed `/mcp` path is used by the Sites integration.

## Development

Use Node.js 22.13 or newer. The tests use the built-in SQLite module. Run the following from the repository root.

```sh
npm ci
npm run build
npm run check
npm test
npm run serve
```

Open [the local preview](http://127.0.0.1:48081/ainews/). For browser tests, set `CHROME` to a Chrome executable or install Chromium with `npx playwright install chromium`. Run the following in another terminal.

```sh
npm run test:layout
FALLBACK=1 npm run test:routes
FALLBACK=1 MOCK=1 npm run test:flows
SITE_URL=https://riemann-chow-product.github.io/ainews/ npm run test:routes
SITE_URL=https://riemann-chow-product.github.io/ainews/ npm run test:flows
```

The layout suite uses the bundled archive, a fixed Beijing date and twelve screen sizes from 320 to 3440 pixels to exercise both themes, two languages, font settings, and calendar and reading layouts. Desktop checks measure both gutters against the available space beside the sidebar and verify how digest entries wrap. The local mock test isolates feedback and authenticated sync in disposable SQLite. Live checks use a fresh browser context, inspect the anonymous sign-in link and never submit feedback. Set `CAPTURE_DIR` to a temporary directory to save route screenshots and measurements. The route audit verifies that the reference host is absent from links and network activity. `npm run check` also verifies the built artifacts, cross-links, calendar dates, healthy seed structure and license metadata.

## Publishing changes

1. Run `npm run build` and `npm run check`. Include the updated entry points and `assets/app.js` in the commit. Push to `main` to update Pages.
2. When changing the API, run `npm run build:service` to produce the module Worker and D1 migrations under `dist/api`. For an existing Sites Worker checkout, `node scripts/service.mjs /path/to/site-checkout` writes the same files and preserves its project identity. Publish the checkout as a new Sites version.
3. To refresh the public seed files, run `npm run seed` with network access. Use `npm run seed -- --news-only` for news alone. Inspect sources and licenses before committing data updates. Keep credentials and hosted project control files out of this repository.

For a fork, update the frontend URLs in `lib/routes.js`, the trusted Pages origin and project path in `service/reader.js` and the links in `agent/SKILL.md`. Use a fresh database and a host that authenticates identity headers.

### Reset subscriptions

Use the bell on a reset calendar for device alerts while AINEWS is open. Browser notification access is requested only after the user enables the feature. Unsupported or denied permission falls back to the in-page notice. The site does not receive an email address or a chat identifier. To receive updates while the page is closed, subscribe to `/feed/resets/{id}.xml` on the public service with a reader such as [Blogtrottr](https://blogtrottr.com/) or [RustRssBot](https://github.com/iovxw/rssbot). Confirm and manage delivery in the reader. Supported feed IDs are `codex`, `antigravity`, `claude`, `grok` and `minimax`. Events are public observations, never checks of the visitor's own account.

### Model prices

The price view and individual model dialogs compare observed USD rates per million tokens, keyed by exact provider and model ID. The [Models.dev](https://models.dev/) samples are covered by the [included MIT license](data/MODELS-DEV-LICENSE). Each historical import records its upstream commit. To inspect a date, use `python3 scripts/sample-prices.py 2026-12-15` with Python 3.11 or newer and curl. The tool only reads the matching data entries from the public archive.

`GET /api/v1/price-history` returns the latest prices. Pass `?model=deepseek%2Fdeepseek-v4-pro` for dated observations. A read may refresh the shared cache in the background at most once every six hours after a successful check. AINEWS keeps up to 180 UTC daily samples in addition to the historical import. Missing observations are never treated as a zero rate. Local notification preferences stay in the browser. Credit reminders can also be exported as one-time calendar files.

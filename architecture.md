# Wayback Archive Explorer — Architecture & Design

## Architecture

The app retains its React 19 / TypeScript / Vite client, existing archive and media routes, responsive archive-observatory visual design, and checked-in source snapshots. The existing Express server becomes the application host for both Vite development and the production-built client. Backend routes under `/api/archive/*` validate profile submissions, create Manus Open API tasks, expose bounded task progress, and return newly indexed data to the existing search/media views.

The server calls Manus Open API with the protected `MANUS_OPEN_API_KEY`. It discovers the user's API-visible connectors and requires the Wayback MCP connector to be present before accepting a crawl. Each task explicitly attaches that connector. The server never returns the API key or a full connector inventory to the browser. If the Wayback MCP is unavailable to API-created tasks, submissions stop with an actionable notice; do not silently switch to direct CDX scraping.

The archive baseline remains the normalized JSON generated from retained CSVs in `source-data/`. New Manus task results are returned in a strict structured-output schema and stored additively in the managed MySQL database: task/job state, account collection metadata, archive records, and returned media metadata. New records are merged with baseline data in the client for keyword/date filtering and CSV export. Database updates use idempotent keys so a completed Manus result cannot create duplicate records on a retry. For transient Wayback retrieval failures, the task refreshes or reopens and retries up to two additional times; URLs containing `*` are also retried without the asterisk. Persistent failures remain clearly labeled rather than represented as successful recoveries.

The browser submits a public X/Twitter username (optionally prefixed with `@`) or profile URL. Express validates the input, canonicalizes it to `https://twitter.com/{username}`, and starts the asynchronous Manus task; the page polls the app's job endpoint for status and completion, not Manus directly. Server polling is bounded/cached, task responses are validated before ingestion, and submission limits cap active and daily requests. The managed database persists the job and results across restarts.

The previously static starter already contains Express, Drizzle/MySQL, migration scaffolding, a production Dockerfile, and both static and server entry points. Enable the managed server and database, use `pnpm dev` in Preview, and serve the Vite-built client from the Express production container. Keep `/` and `/media` listed in `client/public/manus-routes.json`. Database schema changes are additive migrations and are tested in an isolated database because Preview and any later published app share the managed database.

The platform's project API secret is created through the protected `MANUS_OPEN_API_KEY` input flow and read only by the server process. Keep the app unpublished; automatic publication remains off. A later public release needs a separate visibility and abuse-control review because Manus API usage is billed to the project owner's access.

The three existing media packages remain in Manus public project object storage and outside Git/static build. The site retains evidence-focused notes for unavailable text, missing post dates, duplicate captures, and the distinction between searchable text indexes and archive-only inventories.

## Data and API flow

1. Visitor enters a username, `@username`, or X/Twitter profile URL; server validates the handle, converts it to `https://twitter.com/{username}`, and checks submission limits.
2. Server confirms the Wayback MCP connector is available to the configured Manus Open API identity, then creates a Manus task with the connector and archive-processing instructions.
3. Server stores a job row and returns a site-local job ID. The browser polls that job; the server throttles Manus status reads and reports only sanitized status/messages.
4. Once the API task has stopped and no background job remains, server reads its structured-output result, validates it, and idempotently persists collection, archive rows, and media metadata.
5. Archive and media loaders combine persisted additions with the original project snapshot. All existing search, filters, links, previews, and CSV export continue to work across both.

## Optional provider-neutral MCP server

The repository also includes `mcp-server/`, a local stdio MCP package for users who want to connect their own MCP-capable AI client. It is independent from the website and does not call Manus. It queries Internet Archive CDX and replay endpoints, extracts available text and media references, and stores results in a per-user SQLite database. Tools expose bounded account indexing, local keyword search, media listing, and collection summaries. Coverage is best-effort and limited to public captures Wayback still serves; direct CDX access must not replace the website's Manus-plus-Wayback-connector flow.

## Design direction (retained)

- **Design movement:** Contemporary digital humanities archive—quietly editorial, but built for repeated search rather than passive reading.
- **Core principles:** Evidence before ornament; account context stays visible; text and capture metadata remain scannable; gaps are labeled as carefully as recovered content.
- **Color philosophy:** Paper and charcoal create a restrained reading surface; oxblood recalls the archive brand and highlights actions; muted sage is reserved for recovered states, while pale amber labels partial coverage.
- **Layout paradigm:** A narrow account index anchors the left edge on wide screens, with a broad records/work area and a small collection-status rail; on mobile the account picker and filters stack above results.
- **Signature elements:** A framed Wayback wordmark tile; fine capture-time rules and timeline ticks; compact status pills for readable, unavailable, and inventory-only records.
- **Interaction philosophy:** Search responds immediately with explicit counts; active filters are visible and removable; source URLs stay first-class and open in a new tab. The add-account form now starts and tracks processing directly in the website.
- **Animation:** Limit motion to short opacity/height transitions for filter panels and image-detail overlays. Respect reduced-motion preferences. Do not animate archive numbers.
- **Typography:** Use the system sans stack for UI and a clear system serif for the large editorial headline; use tabular numerals and compact mono/sans metadata for timestamps and URLs. No external font dependency.
- **Brand essence:** “A calm research desk for finding and reviewing records preserved in the Wayback archive.” Personality: meticulous, legible, grounded.
- **Brand voice:** Headlines state the archive work directly; microcopy explains evidence and limitations. Examples: “Records, reconstructed.” / “Search what was captured—and see what could not be recovered.”
- **Wordmark & logo:** Use the searched Wayback Machine logotype in a compact square frame beside the custom “Archive Explorer” name; retain a small capture-tick motif in headings and status metadata.
- **Signature brand color:** Oxblood `#9e2f3c`, used sparingly for the logo tile, active collection, and primary links.

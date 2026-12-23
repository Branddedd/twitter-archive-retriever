# Wayback Archive Explorer — Architecture & Design

## Architecture

The site uses the existing Manus-managed React 19 / TypeScript / Vite starter as a static app on the initialized port 3000. Server and database remain disabled. Stable routes are `/` for search/browse and `/media` for the visual media library; publish their route manifest in `client/public/manus-routes.json` before starting Preview.

The supplied CSV indexes and archive-link inventories are retained in `source-data/` and normalized by `scripts/build_archive_data.py` into UTF-8 JSON under `client/public/data/`. The browser fetches that bundle once and filters/paginates records locally. Text indexes are joined to account link inventories by post ID so replay links use Wayback's rendered page URL, not raw JSON replay. Capture inventory rows remain explicit records. Search uses text, handle, URLs and IDs; date filters use capture date (UTC), which exists even when a source post date is missing. CSV export serializes the current filtered result set in-browser.

A compact media manifest and browser-sized preview images power the media page. The generated gallery has 314 individual asset previews (261 photos and 53 video frames); contact sheets in the ZIPs are not counted as individual assets. The three original packages stay in Manus project public object storage and are never copied into the static build or Git. Stable package addresses are `/manus-storage/public/a7ubmama_wayback_media_package_f33cee4e.zip`, `/manus-storage/public/choocolateramen_wayback_media_package_b021db83.zip`, and `/manus-storage/public/swaglcious_wayback_media_package_08e23d87.zip`.

New-account handling is intentionally Manus-assisted rather than a browser-to-MCP integration. The website URL field creates a complete request string and copies it to the clipboard; the user pastes it into the current Manus project chat, where the Wayback tools can run. When that task returns a processed CSV/media result, Manus updates `source-data/`, reruns the import/generation steps, adds previews/manifest entries and (if needed) uploads the media ZIP, so the collection becomes searchable in the same site. The web app itself does not call Wayback endpoints, Manus APIs, or task-scoped MCP tools. Do not present the copy action as a crawl or claim that background processing has started.

No additional services, login, database, app secrets, runtime dependencies, or persistent job queue are required. The Manus relationship is the bound Webdev project and its connected project chat workflow, not an embedded chat-agent runtime.

## Design options considered

- **Archive observatory / editorial records desk — 0.07:** A warm-paper, ink-and-oxblood archive interface with compact catalog metadata, practical search controls, and quiet Wayback-inspired visual cues.
- **Night-shift data terminal — 0.04:** A dark, high-density operations console with electric accents and graph-like capture signals.
- **Early-web scrapbook — 0.03:** A playful, nostalgic browser-era collage with saturated buttons, dotted rules, and archival clippings.

## Chosen direction: Archive observatory / editorial records desk

- **Design movement:** Contemporary digital humanities archive—quietly editorial, but built for repeated search rather than passive reading.
- **Core principles:** Evidence before ornament; account context stays visible; text and capture metadata remain scannable; gaps are labeled as carefully as recovered content.
- **Color philosophy:** Paper and charcoal create a restrained reading surface; oxblood recalls the archive brand and highlights actions; muted sage is reserved for recovered states, while pale amber labels partial coverage.
- **Layout paradigm:** A narrow account index anchors the left edge on wide screens, with a broad records/work area and a small collection-status rail; on mobile the account picker and filters stack above results.
- **Signature elements:** A framed Wayback wordmark tile; fine capture-time rules and timeline ticks; compact status pills for readable, unavailable, and inventory-only records.
- **Interaction philosophy:** Search responds immediately with explicit counts; active filters are visible and removable; source URLs stay first-class and open in a new tab. The new-account helper explicitly tells the user to paste its copied request into Manus chat.
- **Animation:** Limit motion to short opacity/height transitions for filter panels and image-detail overlays. Respect reduced-motion preferences. Do not animate archive numbers.
- **Typography:** Use the system sans stack for UI and a clear system serif for the large editorial headline; use tabular numerals and compact mono/sans metadata for timestamps and URLs. No external font dependency.
- **Brand essence:** “A calm research desk for finding and reviewing records preserved in the Wayback archive.” Personality: meticulous, legible, grounded.
- **Brand voice:** Headlines state the archive work directly; microcopy explains evidence and limitations. Examples: “Records, reconstructed.” / “Search what was captured—and see what could not be recovered.”
- **Wordmark & logo:** Use the searched Wayback Machine logotype in a compact square frame beside the custom “Archive Explorer” name; retain a small capture-tick motif in headings and status metadata.
- **Signature brand color:** Oxblood `#9e2f3c`, used sparingly for the logo tile, active collection, and primary links.

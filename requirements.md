# Wayback Archive Explorer — Requirements

## Product goal

Build a searchable, Manus-managed home for the existing Wayback archive project. Visitors can find posts and captures across account collections, inspect original and Wayback links, browse recovered media, and download available packages. For a new account, the user can enter an X/Twitter profile URL in the site, copy a ready-to-send processing request, and paste it into this project's Manus chat. Manus then performs the Wayback lookup and processing and adds the resulting records/media to the project.

## In-scope behavior

- Summarize the four existing collections, their row counts, text coverage, capture-date ranges, media counts, and known gaps.
- Browse all accounts or one account; search post text, account, URL, and record identifier; filter by capture date and text availability.
- Show the capture timestamp, original/source URL, Wayback replay link, and availability outcome for each record. Keep capture-level rows distinct from unique post counts.
- Provide a separate media library with visual previews, photo/video labels, related source/capture links when the archive manifest contains them, and package downloads.
- Export the currently filtered archive rows as CSV.
- Include an “Add another account” helper: accept a profile URL, generate/copy a clear Manus chat request, and explain that the user must paste it into the current Manus chat to run processing. Do not show a fake in-site crawl status.
- Make source provenance and limitations visible: missing text, missing post dates, duplicate captures, and the difference between a searchable text index and an archive-only inventory.
- Work on mobile and desktop, with stable routes for the archive and media views.

## Verified source coverage at implementation time

| Account | Archive rows | Readable text | Supplied post-date span | Recovered media |
|---|---:|---:|---|---|
| a7ubmama | 1,428 | 1,377 | 2025-03-09 to 2026-11-13 | 10 (9 photos, 1 video) |
| ChoOcolateRamen | 7,517 | 6,363 | 2024-05-03 to 2025-06-23 | 299 (247 photos, 52 videos) |
| swaglcious | 83 | 83 | 2026-08-12 to 2026-12-18 | 5 photos |
| SSSOULJAWITCH_ | 1,926 capture rows; 1,920 original URLs | No text index supplied | 2022-01-22 to 2022-09-08 | No media package supplied |
| **Total** | **10,954** | **7,823** | — | **314** |

The media count refers to individually previewed recovered assets and excludes contact sheets. Archive row counts are not guaranteed unique-post totals. SSSOULJAWITCH_ is a capture inventory, not a searchable post-text collection.

## Platform and integration boundaries

The website is a static archive browser connected to the Manus-managed project. The active Wayback tools are available to the Manus agent in this task, not directly to page JavaScript; the new-account helper therefore prepares a request for the project's Manus chat rather than claiming that the website itself runs a Wayback crawl. Once the user sends that request in chat, Manus can process the URL and update the project data and media manifest.

Do not add an unapproved API key, private MCP credentials, user login, database, or backend. Do not publish the site or change its publishing configuration. Treat the existing data as a snapshot, and do not invent content for unavailable captures.

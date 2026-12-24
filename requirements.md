# Wayback Archive Explorer — Requirements

## Product goal

Provide two ways to use the Twitter archive workflow: a Manus-managed website and a separate local MCP server that lets users connect their own MCP-capable AI client. The website continues to search the four existing collections, browse media, and submit public X/Twitter accounts. The MCP package independently indexes public Wayback captures and searches them locally.

## In-scope behavior

- Summarize the four existing collections, their row counts, text coverage, capture-date ranges, media counts, and known gaps.
- Browse all accounts or one account; search post text, account, URL, and record identifier; filter by capture date and text availability.
- Show capture timestamps, original/source URLs, Wayback replay links, and availability outcomes. Keep capture-level rows distinct from unique-post counts.
- Provide a separate media library with visual previews, photo/video labels, related source/capture links when available, and existing package downloads.
- Export the currently filtered archive rows as CSV.
- Accept a public X/Twitter username by itself (optionally prefixed with `@`) or a profile URL. Normalize it to `https://twitter.com/{username}` and submit it to a server-side Manus Open API task using the Wayback MCP connector available to that API task.
- Provide a separate local stdio MCP server with tools to index bounded sets of public Wayback X/Twitter captures, search locally indexed post text, list media references, and report collection counts. It uses the Internet Archive CDX and replay endpoints directly and stores its index in a local SQLite database.
- Show the task's real processing state in the website. On successful completion, ingest its structured results into persistent project data so the account's indexed records and available media appear in search and the media library.
- Preserve unavailable captures as labeled gaps; do not invent post text or media.
- Retry transient Wayback retrieval failures by refreshing or reopening the capture for up to two additional attempts before marking it unavailable. If a failed URL contains `*`, also try it without the asterisk; do not retry indefinitely.
- Enforce server-side submission limits so anonymous or shared access cannot create unbounded tasks.
- Keep source provenance and coverage limits visible. Work on mobile and desktop with stable routes for archive and media views.

## Verified source coverage at implementation time

| Account | Archive rows | Readable text | Supplied post-date span | Recovered media |
|---|---:|---:|---|---:|
| a7ubmama | 1,428 | 1,377 | 2025-03-09 to 2026-11-13 | 10 (9 photos, 1 video) |
| ChoOcolateRamen | 7,517 | 6,363 | 2024-05-03 to 2025-06-23 | 299 (247 photos, 52 videos) |
| swaglcious | 83 | 83 | 2026-08-12 to 2026-12-18 | 5 photos |
| SSSOULJAWITCH_ | 1,926 capture rows; 1,920 original URLs | No text index supplied | 2022-01-22 to 2022-09-08 | No media package supplied |
| **Total** | **10,954** | **7,823** | — | **314** |

The media count refers to individually previewed recovered assets and excludes contact sheets. Archive row counts are not guaranteed unique-post totals. SSSOULJAWITCH_ is a capture inventory, not a searchable post-text collection.

## Integration and operational constraints

- The website backend must call Manus Open API; the API credential remains server-only. Visitors should not have to visit Manus or provide an API key.
- Use the Wayback MCP only if it is available to Manus API-created tasks. Verify connector availability before starting archive jobs; if unavailable, show a clear setup error and do not silently switch to a different Wayback implementation.
- Keep the local MCP server's direct Internet Archive requests separate from the website routes. The local package does not require Manus credentials and must not be described as accessing private-at-publication content or guaranteeing complete account histories.
- Persist job status, ingested archive records, and returned media metadata in the managed project database. Treat the checked-in archive JSON and existing media manifest as the immutable baseline collection.
- The project has approved one-way server and managed-database enablement. Development Preview and future published runtime share the same database; do not publish the site as part of this work.
- Rate-limit account submissions and cap active/daily work. Avoid exposing API credentials, private Manus task data, or connector listings to browsers.
- Public publishing/visibility and the final public-service quota policy remain separate owner-controlled decisions.

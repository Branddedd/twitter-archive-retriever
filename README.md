# Twitter Archive Retriever

Twitter Archive Retriever offers a Manus-backed web app and a separate local MCP server for MCP-capable AI clients. The MCP server lets a user's chosen assistant index publicly archived X/Twitter posts, search recovered text, and list media references while preserving capture and source links.

Posts captured while an account was public may remain recoverable even if the posts were later deleted or the account was later deactivated or made private. Recovery is not guaranteed or complete: the app can only return material Wayback captured that remains retrievable. It cannot access posts that were private when published or content that was never archived.

## How an archive search works

1. Enter a handle such as `a7ubmama` or `@a7ubmama`, or paste an X/Twitter profile URL.
2. The server validates the handle and normalizes it to `https://twitter.com/a7ubmama`.
3. The server checks whether the Wayback Machine MCP connector is available to its Manus API identity. If it is, Manus starts a private archive task and reports its progress to the site.
4. The task discovers archived status pages, recovers readable text and media where possible, and returns structured results. The site saves completed results and adds them to the searchable archive and media library.

Wayback requests can fail temporarily. Archive tasks are instructed to refresh or reopen a failed capture and retry up to two more times. If a URL contains `*`, they also try a version without the asterisk. Captures that still fail are labeled as unavailable.

## Features

- **Username-only input:** Accepts a handle, `@handle`, or supported X/Twitter profile URL.
- **Searchable archive:** Search post text, account names, status IDs, and source URLs. Filter by account, capture date, and text availability.
- **Capture provenance:** View capture timestamps, original URLs, Wayback replay links, and unavailable-capture notes.
- **Media library:** Browse recovered photos and video preview frames, filter by account or media type, and follow source links when present. GIFs and other formats are available only when captured and supported by the current retrieval workflow.
- **CSV export:** Export the archive records matching the current search and filters.
- **Background processing:** Track archive task status while the site continues to serve existing collections.
- **Persistent additions:** Store completed account results in the project's managed database so they remain searchable after a restart.
- **Bounded submissions:** The current server permits one active archive job and up to five submissions in a rolling 24-hour period across the site.

## Input examples

| What you enter | URL sent to the archive task |
| --- | --- |
| `a7ubmama` | `https://twitter.com/a7ubmama` |
| `@ChoOcolateRamen` | `https://twitter.com/ChoOcolateRamen` |
| `https://x.com/example_account` | `https://twitter.com/example_account` |
| `https://twitter.com/example_account` | `https://twitter.com/example_account` |

After indexing, search the archive for a word or phrase such as `coffee`, choose an account to narrow the results, or open **Media** and filter to photos or videos. Each available result can include the post text, capture time, original link, and Wayback snapshot link. Some fields may be missing when the archived page did not preserve them.

## Bundled archive snapshot

The repository includes a baseline dataset for four account collections. Counts describe the checked-in source snapshot, not a promise that every row is a unique post.

| Collection | Archive rows | Readable text | Recovered media |
| --- | ---: | ---: | ---: |
| `a7ubmama` | 1,428 | 1,377 | 10 |
| `ChoOcolateRamen` | 7,517 | 6,363 | 299 |
| `swaglcious` | 83 | 83 | 5 |
| `SSSOULJAWITCH_` | 1,926 capture rows | Not included in the supplied text index | Not included |
| **Total** | **10,954** | **7,823** | **314** |

The data files and preview media are part of this repository. Anyone who can access the repository can access those files. Review them before changing the repository's visibility.

## Use with AI clients

The repository includes a local stdio MCP server in [`mcp-server/`](mcp-server/README.md). It queries public Wayback CDX and replay pages directly, stores its index in a local SQLite database, and does not require a Manus API key. See the [MCP setup guide](mcp-server/README.md) for Claude, Gemini CLI, OpenAI Codex CLI, and ChatGPT desktop configuration.

The website remains a separate integration: its backend calls the Manus Open API and attaches the configured **Wayback Machine** MCP connector to archive tasks. The local server and website use different retrieval paths.

For an example of a Wayback MCP server's tool and client setup, see [`lakshyamehta03/wayback-machine-mcp`](https://github.com/lakshyamehta03/wayback-machine-mcp).

## Run and check the app

This project uses React, TypeScript, Vite, Express, Drizzle ORM, and MySQL. It uses pnpm 10.18.0.

```sh
corepack enable
pnpm install
pnpm dev
```

The website's archive-job workflow needs a server-side `MANUS_OPEN_API_KEY`, a database connection, and a Manus API identity that can use the Wayback Machine MCP connector. Configure credentials in the deployment environment; do not commit keys to this repository. The local MCP server does not use this key.

Useful commands:

```sh
pnpm check       # TypeScript checks
pnpm test        # Run the test suite
pnpm build       # Build the client and server
pnpm start       # Serve the production build
pnpm db:migrate  # Apply checked-in database migrations
```

GitHub stores the project source. A push does not by itself make the website public; hosting and publication are controlled separately in Manus Webdev.

## Limits and data handling

- Results depend on what the Wayback Machine captured and what can be retrieved later. Missing captures and media remain gaps; the app does not invent them.
- A public-era capture may show a post that was later deleted or an account that was later deactivated or made private; this does not provide access to content that was private when posted.
- The archive can be incomplete, and media recovery depends on saved assets and supported formats. Do not treat the results as a complete or authoritative account history.
- The current submission limit is shared across site visitors: one active job and five new jobs in a rolling 24-hour period.
- The Manus API key stays on the server and must never be exposed in client code, committed files, or browser responses.

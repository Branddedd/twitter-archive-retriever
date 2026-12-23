import { and, eq, gte, inArray } from "drizzle-orm";
import type { Express, Request, Response } from "express";
import { nanoid } from "nanoid";
import { archiveJobs } from "../drizzle/schema";
import { getDb } from "./db";

const API = "https://api.manus.ai/v2";
const WAYBACK_CONNECTOR_NAME = "Wayback Machine";
const MAX_JOBS_PER_DAY = 5;
const MAX_ACTIVE_JOBS = 1;
const POLL_INTERVAL_MS = 12_000;
const apiKey = () => process.env.MANUS_OPEN_API_KEY;

const recordSchema = {
  type: "object", additionalProperties: false,
  properties: {
    postId: { type: "string" }, text: { type: "string" }, recordType: { type: "string", enum: ["post", "capture"] },
    postDate: { type: "string" }, captureTimestamp: { type: "string" }, originalUrl: { type: "string" },
    waybackUrl: { type: "string" }, rawJsonUrl: { type: "string" }, captureResult: { type: "string" },
    sourceStatus: { type: "string" }, mimeType: { type: "string" },
  },
  required: ["postId", "text", "recordType", "postDate", "captureTimestamp", "originalUrl", "waybackUrl", "rawJsonUrl", "captureResult", "sourceStatus", "mimeType"],
} as const;
const mediaSchema = {
  type: "object", additionalProperties: false,
  properties: {
    id: { type: "string" }, kind: { type: "string", enum: ["photo", "video"] }, filename: { type: "string" },
    previewUrl: { type: "string" }, sizeBytes: { type: "integer" }, postText: { type: "string" },
    originalUrl: { type: "string" }, waybackUrl: { type: "string" },
  },
  required: ["id", "kind", "filename", "previewUrl", "sizeBytes", "postText", "originalUrl", "waybackUrl"],
} as const;
const resultSchema = {
  type: "object", additionalProperties: false,
  properties: {
    account: { type: "string" }, profileUrl: { type: "string" }, coverageNote: { type: "string" },
    records: { type: "array", items: recordSchema }, media: { type: "array", items: mediaSchema },
  },
  required: ["account", "profileUrl", "coverageNote", "records", "media"],
} as const;

function payloadOf(body: any) { return body?.data ?? body; }
async function manus(path: string, init: RequestInit = {}) {
  const key = apiKey();
  if (!key) throw new Error("Manus task authorization is not configured on the server.");
  const response = await fetch(`${API}/${path}`, {
    ...init,
    headers: { "content-type": "application/json", "x-manus-api-key": key, ...init.headers },
    signal: AbortSignal.timeout(30_000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body?.ok === false) {
    const code = body?.error?.code || `HTTP_${response.status}`;
    throw new Error(`Manus API request failed (${String(code).slice(0, 60)}).`);
  }
  return payloadOf(body);
}

let connectorCache: { id: string; checkedAt: number } | null = null;
async function waybackConnector() {
  if (connectorCache && Date.now() - connectorCache.checkedAt < 60_000) return connectorCache.id;
  const data = await manus("connector.list");
  const connectors = Array.isArray(data) ? data : data?.connectors ?? [];
  const item = connectors.find((entry: any) => entry?.name === WAYBACK_CONNECTOR_NAME && entry?.type === "mcp");
  if (!item?.id) return null;
  connectorCache = { id: item.id, checkedAt: Date.now() };
  return item.id as string;
}

export function canonicalProfile(value: unknown) {
  if (typeof value !== "string" || value.length > 500) return null;
  const input = value.trim();
  let handle: string;
  if (/^@?[A-Za-z0-9_]{1,15}$/.test(input)) {
    handle = input.replace(/^@/, "");
  } else {
    try {
      const url = new URL(input);
      const host = url.hostname.toLowerCase().replace(/^www\./, "");
      const parts = url.pathname.split("/").filter(Boolean);
      if (url.protocol !== "https:" || !["x.com", "twitter.com"].includes(host) || parts.length !== 1) return null;
      handle = parts[0].replace(/^@/, "");
    } catch { return null; }
  }
  if (!/^[A-Za-z0-9_]{1,15}$/.test(handle) || ["home", "explore", "search", "i", "hashtag"].includes(handle.toLowerCase())) return null;
  return { handle, url: `https://twitter.com/${handle}` };
}

function publicJob(row: any) {
  return { id: row.id, handle: row.handle, profileUrl: row.profileUrl, status: row.status, message: row.statusMessage ?? "", error: row.errorMessage ?? null, createdAt: row.createdAt };
}
function sendError(res: Response, status: number, message: string) { res.status(status).json({ error: message }); }

async function pollJob(row: any) {
  if (["completed", "failed"].includes(row.status)) return row;
  const db = await getDb();
  if (!db) throw new Error("The archive database is not available.");
  const now = new Date();
  if (row.lastPolledAt && now.getTime() - new Date(row.lastPolledAt).getTime() < POLL_INTERVAL_MS) return row;
  await db.update(archiveJobs).set({ lastPolledAt: now }).where(eq(archiveJobs.id, row.id));
  const [detailData, messageData] = await Promise.all([
    manus(`task.detail?task_id=${encodeURIComponent(row.manusTaskId)}`),
    manus(`task.listMessages?task_id=${encodeURIComponent(row.manusTaskId)}&order=desc&limit=200`),
  ]);
  const task = detailData?.task ?? detailData;
  const messages = Array.isArray(messageData?.messages) ? messageData.messages : [];
  const statusEvent = messages.find((event: any) => event?.type === "status_update" && event?.status_update?.agent_status);
  const status = statusEvent?.status_update?.agent_status ?? task?.agent_status ?? task?.status ?? "running";
  const statusMessage = statusEvent?.status_update?.status_detail?.waiting_description ?? (status === "running" ? "Manus is searching Wayback captures and recovering post details." : status === "waiting" ? "The Manus task needs attention before it can continue." : "Manus task status updated.");
  if (status === "error") {
    await db.update(archiveJobs).set({ status: "failed", statusMessage, errorMessage: "The Manus task could not complete." }).where(eq(archiveJobs.id, row.id));
  } else if (status === "stopped" && task?.has_running_background_jobs === false) {
    const event = messages.find((item: any) => item?.type === "structured_output_result" || item?.structured_output_result);
    const structured = event?.structured_output_result ?? event;
    if (!structured?.success || !structured?.value || !Array.isArray(structured.value.records) || !Array.isArray(structured.value.media)) {
      await db.update(archiveJobs).set({ status: "failed", statusMessage: "Manus finished without returning a valid archive index.", errorMessage: structured?.error || "Structured archive result unavailable." }).where(eq(archiveJobs.id, row.id));
    } else {
      const result = structured.value;
      await db.update(archiveJobs).set({ status: "completed", statusMessage: `Indexed ${result.records.length} archive rows and ${result.media.length} media items.`, resultJson: JSON.stringify(result), errorMessage: null }).where(eq(archiveJobs.id, row.id));
    }
  } else {
    await db.update(archiveJobs).set({ status: status === "waiting" ? "waiting" : "running", statusMessage }).where(eq(archiveJobs.id, row.id));
  }
  const updated = await db.select().from(archiveJobs).where(eq(archiveJobs.id, row.id)).limit(1);
  return updated[0] ?? row;
}

export function registerArchiveManusRoutes(app: Express) {
  app.get("/api/archive/capabilities", async (_req, res) => {
    try { res.json({ waybackAvailable: Boolean(await waybackConnector()) }); }
    catch { sendError(res, 503, "Manus is not ready to start archive jobs yet."); }
  });

  app.post("/api/archive/jobs", async (req: Request, res: Response) => {
    const profile = canonicalProfile(req.body?.profileUrl);
    if (!profile) return sendError(res, 400, "Enter a valid X/Twitter username or profile URL, such as username or https://twitter.com/username.");
    const db = await getDb();
    if (!db) return sendError(res, 503, "The archive service database is not available yet.");
    try {
      const connectorId = await waybackConnector();
      if (!connectorId) return sendError(res, 503, "The Wayback MCP connector is not available to website-triggered Manus tasks.");
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const [recent, active] = await Promise.all([
        db.select({ id: archiveJobs.id }).from(archiveJobs).where(gte(archiveJobs.createdAt, since)).limit(MAX_JOBS_PER_DAY),
        db.select({ id: archiveJobs.id }).from(archiveJobs).where(inArray(archiveJobs.status, ["running", "waiting"])).limit(MAX_ACTIVE_JOBS),
      ]);
      if (active.length >= MAX_ACTIVE_JOBS) return sendError(res, 429, "An archive job is already running. Wait for it to finish before starting another.");
      if (recent.length >= MAX_JOBS_PER_DAY) return sendError(res, 429, "The site has reached its daily archive-job limit. Try again tomorrow.");
      const taskData = await manus("task.create", {
        method: "POST",
        body: JSON.stringify({
          title: `Wayback archive: @${profile.handle}`,
          share_visibility: "private",
          message: {
            content: `Process this public X/Twitter profile for the Wayback Archive Explorer: ${profile.url}\n\nUse the connected Wayback Machine MCP. Find archived status URLs, retrieve available archived post text and capture timestamps, and identify recoverable photos/videos. Wayback retrieval failures can be transient: before marking a capture unavailable, refresh or reopen it and retry up to 2 additional times (3 attempts total), using a short pause when supported. If a failed URL contains an asterisk (*), also retry a version with the asterisk removed. Do not retry indefinitely; only label the capture unavailable after these bounded retries fail, and note the retry outcome. Preserve capture-only or unavailable entries without inventing text. Return a complete machine-readable index in the required structured output: one records[] entry per archived status/capture, each with its original URL and Wayback replay URL where available; return media[] entries with a browser-loadable preview URL (for videos prefer a recovered preview frame), kind, post text, and related source links. Include coverage limitations honestly. Do not claim an asset was recovered if it could not be loaded.`,
            connectors: [connectorId],
          },
          structured_output_schema: resultSchema,
        }),
      });
      const taskId = taskData?.task_id ?? taskData?.task?.task_id;
      if (!taskId) return sendError(res, 502, "Manus accepted the request but returned no task ID.");
      const id = nanoid(20);
      const inserted = await db.insert(archiveJobs).values({ id, handle: profile.handle, profileUrl: profile.url, manusTaskId: taskId, status: "running", statusMessage: "Manus is preparing the Wayback archive search." });
      void inserted;
      const rows = await db.select().from(archiveJobs).where(eq(archiveJobs.id, id)).limit(1);
      return res.status(201).json({ job: publicJob(rows[0]) });
    } catch (error) {
      console.error("[Archive] Job creation failed:", error instanceof Error ? error.message : "unknown");
      return sendError(res, 502, error instanceof Error ? error.message : "Could not start a Manus archive task.");
    }
  });

  app.get("/api/archive/jobs", async (_req, res) => {
    const db = await getDb();
    if (!db) return sendError(res, 503, "The archive service database is not available yet.");
    const rows = await db.select().from(archiveJobs).orderBy(archiveJobs.createdAt).limit(20);
    res.json({ jobs: rows.map(publicJob) });
  });

  app.get("/api/archive/jobs/:id", async (req, res) => {
    const db = await getDb();
    if (!db) return sendError(res, 503, "The archive service database is not available yet.");
    const rows = await db.select().from(archiveJobs).where(eq(archiveJobs.id, req.params.id)).limit(1);
    if (!rows.length) return sendError(res, 404, "Archive job not found.");
    try { res.json({ job: publicJob(await pollJob(rows[0])) }); }
    catch (error) { sendError(res, 502, error instanceof Error ? error.message : "Could not read Manus task status."); }
  });

  app.get("/api/archive/data", async (_req, res) => {
    const db = await getDb();
    if (!db) return sendError(res, 503, "The archive service database is not available yet.");
    const rows = await db.select().from(archiveJobs).where(eq(archiveJobs.status, "completed")).orderBy(archiveJobs.createdAt);
    const records: any[] = [];
    const assets: any[] = [];
    const collections: any[] = [];
    for (const row of rows) {
      try {
        const result = JSON.parse(row.resultJson || "{}");
        const handle = String(result.account || row.handle);
        const rowRecords = Array.isArray(result.records) ? result.records : [];
        const rowAssets = Array.isArray(result.media) ? result.media : [];
        collections.push({ handle, label: `@${handle}`, rowCount: rowRecords.length, readableCount: rowRecords.filter((item: any) => !!item.text).length, unavailableTextCount: rowRecords.filter((item: any) => !item.text).length, dateStart: "", dateEnd: "", archiveOnly: false, sourceFile: "Manus website job", coverageNote: result.coverageNote || "Added by a website-triggered Manus Wayback task." });
        for (const item of rowRecords) records.push({ ...item, key: `live-${row.id}-${records.length}`, account: handle, hasText: Boolean(item.text), captureDate: String(item.captureTimestamp || "").slice(0, 8).replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3"), recordType: item.recordType === "capture" ? "capture" : "post" });
        for (const item of rowAssets) assets.push({ ...item, id: item.id || `live-${row.id}-${assets.length}`, account: handle });
      } catch { /* Preserve other successful jobs if one older result is malformed. */ }
    }
    res.json({ records, collections, media: { assetCount: assets.length, assets } });
  });
}

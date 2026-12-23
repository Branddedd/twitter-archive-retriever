export interface ArchiveRecord {
  key: string;
  account: string;
  recordType: "post" | "capture";
  postId: string;
  text: string;
  hasText: boolean;
  postDate: string;
  captureTimestamp: string;
  captureDate: string;
  originalUrl: string;
  waybackUrl: string;
  rawJsonUrl: string;
  captureResult: string;
  sourceStatus: string;
  mimeType: string;
}

export interface CollectionSummary {
  handle: string;
  label: string;
  rowCount: number;
  readableCount: number;
  unavailableTextCount: number;
  dateStart: string;
  dateEnd: string;
  archiveOnly: boolean;
  sourceFile: string;
  coverageNote: string;
}

export interface ArchivePayload {
  recordCount: number;
  readableTextCount: number;
  collections: CollectionSummary[];
  records: ArchiveRecord[];
}

export interface MediaAsset {
  id: string;
  account: string;
  kind: "photo" | "video";
  filename: string;
  previewUrl: string;
  sizeBytes: number;
  postText: string;
  originalUrl: string;
  waybackUrl: string;
}

export interface MediaPayload {
  assetCount: number;
  assets: MediaAsset[];
}

let archiveRequest: Promise<ArchivePayload> | undefined;
let mediaRequest: Promise<MediaPayload> | undefined;

export function loadArchiveData() {
  archiveRequest ??= fetch("/data/archive-records.json")
    .then((response) => {
      if (!response.ok) throw new Error(`Archive data could not be loaded (${response.status}).`);
      return response.json() as Promise<ArchivePayload>;
    })
    .catch((error) => {
      archiveRequest = undefined;
      throw error;
    });
  return archiveRequest;
}

export function loadMediaData() {
  mediaRequest ??= fetch("/data/media-manifest.json")
    .then((response) => {
      if (!response.ok) throw new Error(`Media list could not be loaded (${response.status}).`);
      return response.json() as Promise<MediaPayload>;
    })
    .catch((error) => {
      mediaRequest = undefined;
      throw error;
    });
  return mediaRequest;
}

export function formatCapture(timestamp: string) {
  const digits = timestamp.replace(/\D/g, "");
  if (digits.length < 14) return timestamp || "Timestamp unavailable";
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)} · ${digits.slice(8, 10)}:${digits.slice(10, 12)}:${digits.slice(12, 14)} UTC`;
}

export function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes > 20 * 1024 * 1024 ? 0 : 1)} MB`;
}

const csvFields: Array<[string, keyof ArchiveRecord]> = [
  ["Account", "account"], ["Record type", "recordType"], ["Post ID", "postId"],
  ["Post date (UTC)", "postDate"], ["Capture date (UTC)", "captureDate"],
  ["Capture timestamp (UTC)", "captureTimestamp"], ["Post text", "text"],
  ["Original URL", "originalUrl"], ["Wayback snapshot URL", "waybackUrl"],
  ["Raw JSON replay URL", "rawJsonUrl"], ["Availability", "captureResult"],
  ["Source status", "sourceStatus"], ["MIME type", "mimeType"],
];

export function exportRecordsCsv(records: ArchiveRecord[]) {
  const quote = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const csv = [csvFields.map(([label]) => quote(label)).join(","), ...records.map((row) => csvFields.map(([, field]) => quote(row[field])).join(","))].join("\r\n");
  const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = "wayback-archive-search-results.csv";
  anchor.click();
  URL.revokeObjectURL(href);
}

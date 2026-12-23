import { useEffect, useMemo, useState } from "react";
import { Archive, ArrowDownToLine, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, CircleHelp, ExternalLink, FileText, Search, Sparkles, X } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { ArchivePayload, ArchiveRecord, CollectionSummary, exportRecordsCsv, formatCapture, loadArchiveData, loadMediaData, refreshArchiveData } from "@/lib/archive";

const PAGE_SIZE = 12;
type ArchiveJobView = { id: string; handle: string; status: string; message: string; error?: string | null };

function safePercent(part: number, whole: number) {
  return whole ? Math.round((part / whole) * 100) : 0;
}

export default function Home() {
  const [data, setData] = useState<ArchivePayload | null>(null);
  const [mediaCount, setMediaCount] = useState(314);
  const [error, setError] = useState("");
  const [account, setAccount] = useState("all");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [textMode, setTextMode] = useState("all");
  const [page, setPage] = useState(1);
  const [profileUrl, setProfileUrl] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [job, setJob] = useState<ArchiveJobView | null>(null);
  const [waybackAvailable, setWaybackAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    loadArchiveData().then(setData).catch((reason: Error) => setError(reason.message));
    loadMediaData().then((media) => setMediaCount(media.assetCount)).catch(() => undefined);
    fetch("/api/archive/capabilities").then((response) => response.ok ? response.json() : null).then((value) => setWaybackAvailable(Boolean(value?.waybackAvailable))).catch(() => setWaybackAvailable(false));
    fetch("/api/archive/jobs").then((response) => response.ok ? response.json() : null).then((value) => {
      const active = [...(value?.jobs ?? [])].reverse().find((item: ArchiveJobView) => ["running", "waiting"].includes(item.status));
      if (active) setJob(active);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!job || ["completed", "failed"].includes(job.status)) return;
    let active = true;
    const check = async () => {
      try {
        const response = await fetch(`/api/archive/jobs/${encodeURIComponent(job.id)}`);
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not update archive job status.");
        if (!active) return;
        setJob(body.job);
        if (body.job.status === "completed") {
          const [archive, media] = await refreshArchiveData();
          if (active) { setData(archive); setMediaCount(media.assetCount); setAccount(body.job.handle); }
        }
      } catch (reason) {
        if (active) setRequestMessage(reason instanceof Error ? reason.message : "Could not update archive job status.");
      }
    };
    void check();
    const timer = window.setInterval(check, 12_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [job?.id, job?.status]);

  const collections = data?.collections ?? [];
  const filtered = useMemo(() => {
    if (!data) return [];
    const term = query.trim().toLocaleLowerCase();
    return data.records.filter((row) => {
      if (account !== "all" && row.account !== account) return false;
      if (textMode === "text" && !row.hasText) return false;
      if (textMode === "missing" && row.hasText) return false;
      if (from && row.captureDate < from) return false;
      if (to && row.captureDate > to) return false;
      if (term && ![row.text, row.account, row.postId, row.originalUrl, row.waybackUrl, row.captureResult].join(" ").toLocaleLowerCase().includes(term)) return false;
      return true;
    });
  }, [data, account, query, from, to, textMode]);

  useEffect(() => setPage(1), [account, query, from, to, textMode]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const shown = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selected = collections.find((item) => item.handle === account);

  async function startArchiveJob() {
    setRequestMessage("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/archive/jobs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ profileUrl }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not start the archive job.");
      setJob(body.job);
      setRequestMessage(`Manus is processing @${body.job.handle}. You can stay on this page; results will appear here when indexing finishes.`);
    } catch (reason) {
      setRequestMessage(reason instanceof Error ? reason.message : "Could not start the archive job.");
    } finally {
      setSubmitting(false);
    }
  }

  const totals = data?.collections.reduce((sum, item) => ({ rows: sum.rows + item.rowCount, text: sum.text + item.readableCount }), { rows: 0, text: 0 });

  return (
    <div className="site-shell">
      <SiteHeader />
      <main className="page-wrap">
        <section className="hero-row">
          <div>
            <div className="eyebrow"><span className="eyebrow-tick" /> WAYBACK RESEARCH DESK <span className="eyebrow-muted">· {collections.length} ACCOUNTS</span></div>
            <h1>Records, <em>reconstructed.</em></h1>
            <p className="hero-deck">Search preserved posts, compare capture dates, and follow the source back to its Wayback snapshot.</p>
          </div>
          <div className="hero-note"><span className="note-icon"><Archive size={17} /></span><div><strong>Project archive index</strong><span>Saved records plus Manus-processed additions</span></div></div>
        </section>

        {error && <div className="error-banner" role="alert">{error}</div>}
        {!data ? <div className="loading-line">Loading archive index…</div> : <>
          <section className="stats-strip" aria-label="Archive summary">
            <div className="stat-cell"><span>ARCHIVE ROWS</span><strong>{totals?.rows.toLocaleString()}</strong><small>Across {collections.length} account collections</small></div>
            <div className="stat-cell"><span>READABLE POST TEXT</span><strong>{totals?.text.toLocaleString()}</strong><small>Searchable text records</small></div>
            <div className="stat-cell"><span>RECOVERED MEDIA</span><strong>{mediaCount.toLocaleString()}</strong><small>Photos and video files · 3 packages</small></div>
            <div className="stat-cell stat-callout"><span>COLLECTION NOTES</span><strong>{collections.length} <small>accounts</small></strong><small>Some captures may not include readable text</small></div>
          </section>

          <section className="catalog-layout">
            <aside className="collection-rail">
              <div className="rail-heading"><span>COLLECTIONS</span><span className="rail-count">{collections.length.toString().padStart(2, "0")}</span></div>
              <button className={`collection-option ${account === "all" ? "selected" : ""}`} onClick={() => setAccount("all")}>
                <span className="account-avatar all-avatar">∑</span><span className="collection-label"><strong>All archives</strong><small>Every source record</small></span><span className="collection-count">{data.recordCount.toLocaleString()}</span>
              </button>
              {collections.map((collection) => <CollectionButton key={collection.handle} collection={collection} active={account === collection.handle} onClick={() => setAccount(collection.handle)} />)}
              <div className="rail-note"><CircleHelp size={15} /><span>Counts reflect source rows; some URLs have multiple archived captures.</span></div>
              <div className="account-request">
                <div className="request-heading"><Sparkles size={15} /><span>ADD AN ACCOUNT</span></div>
                <p>Run a Wayback archive search with Manus and add the results to this index.</p>
                <label className="sr-only" htmlFor="profile-link">X/Twitter username or profile URL</label>
                <input id="profile-link" className="request-input" value={profileUrl} onChange={(e) => { setProfileUrl(e.target.value); setRequestMessage(""); }} placeholder="username or @username" />
                <small className="request-footnote">A username is sent to the archive AI as https://twitter.com/username.</small>
                <button className="request-button" onClick={startArchiveJob} disabled={!profileUrl.trim() || submitting || waybackAvailable === false || job?.status === "running" || job?.status === "waiting"}>{submitting ? "Starting Manus…" : "Start archive search"}</button>
                {waybackAvailable === false && <p className="request-status" role="status">The Wayback MCP is not available to website-triggered Manus tasks right now.</p>}
                {requestMessage && <p className={`request-status ${job?.status === "completed" ? "success" : ""}`} role="status">{requestMessage}</p>}
                {job && <small className="request-footnote">Job for @{job.handle}: {job.status}. {job.status === "waiting" ? "This task needs attention." : job.message}</small>}
                <small className="request-footnote">Manus runs in the background; stay here to see the status and search completed results.</small>
              </div>
            </aside>

            <section className="record-workspace">
              <div className="workspace-title-row">
                <div><div className="section-kicker">{selected ? `@${selected.handle}` : "THE ARCHIVE INDEX"}</div><h2>{selected ? "Collection records" : "Search the archive"}</h2></div>
                <button className="outline-button export-button" onClick={() => exportRecordsCsv(filtered)} disabled={!filtered.length}><ArrowDownToLine size={15} /> Export results</button>
              </div>
              {selected && <div className="coverage-banner"><span className="coverage-dot" /><p>{selected.coverageNote} <b>Coverage: {selected.archiveOnly ? "capture inventory" : `${safePercent(selected.readableCount, selected.rowCount)}% text available`}</b></p></div>}
              <div className="searchbar"><Search size={18} /><input aria-label="Search archived records" placeholder="Search post text, links, IDs, or accounts…" value={query} onChange={(e) => setQuery(e.target.value)} /><span className="search-shortcut">ENTER</span></div>
              <div className="filter-row">
                <label className="filter-label"><FileText size={14} /><select aria-label="Text availability" value={textMode} onChange={(e) => setTextMode(e.target.value)}><option value="all">All records</option><option value="text">Readable text</option><option value="missing">Text unavailable</option></select></label>
                <label className="date-field"><CalendarDays size={14} /><span>From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Capture date from" /></label>
                <label className="date-field"><span>To</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Capture date to" /></label>
                {(query || from || to || textMode !== "all") && <button className="clear-filters" onClick={() => { setQuery(""); setFrom(""); setTo(""); setTextMode("all"); }}><X size={14} /> Clear</button>}
              </div>
              <div className="results-meta"><span><b>{filtered.length.toLocaleString()}</b> matching records {account !== "all" ? `in @${account}` : "across all accounts"}</span><span>Dates use capture time · UTC</span></div>
              <div className="record-list">
                {shown.map((record) => <RecordCard key={record.key} record={record} />)}
                {!shown.length && <div className="empty-state"><Search size={23} /><strong>No matching records</strong><span>Try another keyword, account, or capture-date range.</span></div>}
              </div>
              <div className="pagination"><span>Showing {filtered.length ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length.toLocaleString()}</span><div><button aria-label="Previous page" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1}><ChevronLeft size={16} /></button><span>{page} / {pageCount}</span><button aria-label="Next page" onClick={() => setPage(Math.min(pageCount, page + 1))} disabled={page >= pageCount}><ChevronRight size={16} /></button></div></div>
            </section>
          </section>
          <footer className="site-footer"><span>WAYBACK ARCHIVE EXPLORER</span><span>Source files retained in this Manus project · {data.recordCount.toLocaleString()} rows</span></footer>
        </>}
      </main>
    </div>
  );
}

function CollectionButton({ collection, active, onClick }: { collection: CollectionSummary; active: boolean; onClick: () => void }) {
  return <button className={`collection-option ${active ? "selected" : ""}`} onClick={onClick}>
    <span className={`account-avatar ${collection.archiveOnly ? "inventory-avatar" : ""}`}>{collection.handle.slice(0, 1).toUpperCase()}</span>
    <span className="collection-label"><strong>@{collection.handle}</strong><small>{collection.archiveOnly ? "Capture inventory" : `${collection.readableCount.toLocaleString()} text records`}</small></span>
    <span className="collection-count">{collection.rowCount.toLocaleString()}</span>
  </button>;
}

function RecordCard({ record }: { record: ArchiveRecord }) {
  return <article className="record-card">
    <div className="record-topline"><div><span className="record-account">@{record.account}</span><span className={`status-pill ${record.hasText ? "status-ready" : "status-gap"}`}>{record.hasText ? "Text indexed" : record.recordType === "capture" ? "Capture only" : "Text unavailable"}</span></div><time>{formatCapture(record.captureTimestamp)}</time></div>
    {record.hasText ? <p className="record-text" dir="auto">{record.text}</p> : <p className="record-placeholder">{record.recordType === "capture" ? "Archive capture is listed, but no post-text index is included for this collection." : "No readable text was recovered for this record. The capture and source links are retained."}</p>}
    <div className="record-bottom"><span className="record-id">{record.postId ? `STATUS ${record.postId}` : record.mimeType || "ARCHIVE CAPTURE"}</span><div className="record-links">
      {record.originalUrl && <a href={record.originalUrl} target="_blank" rel="noreferrer">Original <ExternalLink size={13} /></a>}
      {record.waybackUrl && <a className="snapshot-link" href={record.waybackUrl} target="_blank" rel="noreferrer">Wayback snapshot <ArrowUpRight size={14} /></a>}
    </div></div>
  </article>;
}

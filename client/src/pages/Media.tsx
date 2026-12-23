import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpRight, ChevronLeft, ChevronRight, ExternalLink, Film, Image, Images, Search, X } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { formatBytes, loadMediaData, MediaAsset, MediaPayload } from "@/lib/archive";

const PAGE_SIZE = 36;
const packages = [
  { account: "a7ubmama", path: "/manus-storage/public/a7ubmama_wayback_media_package_f33cee4e.zip", size: "1.2 MB", count: 10 },
  { account: "ChoOcolateRamen", path: "/manus-storage/public/choocolateramen_wayback_media_package_b021db83.zip", size: "148 MB", count: 299 },
  { account: "swaglcious", path: "/manus-storage/public/swaglcious_wayback_media_package_08e23d87.zip", size: "730 KB", count: 5 },
];

export default function Media() {
  const [data, setData] = useState<MediaPayload | null>(null);
  const [error, setError] = useState("");
  const [account, setAccount] = useState("all");
  const [kind, setKind] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<MediaAsset | null>(null);
  useEffect(() => { loadMediaData().then(setData).catch((reason: Error) => setError(reason.message)); }, []);
  const assets = data?.assets ?? [];
  const visible = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return assets.filter((asset) => (account === "all" || asset.account === account) && (kind === "all" || asset.kind === kind) && (!term || `${asset.account} ${asset.filename} ${asset.postText} ${asset.originalUrl} ${asset.waybackUrl}`.toLocaleLowerCase().includes(term)));
  }, [assets, account, kind, query]);
  useEffect(() => setPage(1), [account, kind, query]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setSelected(null); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const pageAssets = visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const photos = assets.filter((asset) => asset.kind === "photo").length;
  const videos = assets.filter((asset) => asset.kind === "video").length;
  const accounts = [...new Set(assets.map((asset) => asset.account))].sort((a, b) => a.localeCompare(b));

  return <div className="site-shell">
    <SiteHeader />
    <main className="page-wrap media-page">
      <section className="hero-row media-hero"><div><div className="eyebrow"><span className="eyebrow-tick" /> RECOVERED FILES <span className="eyebrow-muted">· MEDIA LIBRARY</span></div><h1>Media in the <em>archive.</em></h1><p className="hero-deck">Browse recovered photos and video preview frames, then open the preserved post or capture when available.</p></div><div className="media-total"><strong>{data?.assetCount ?? 314}</strong><span>MEDIA ITEMS</span></div></section>
      {error && <div className="error-banner" role="alert">{error}</div>}
      {!data ? <div className="loading-line">Loading media previews…</div> : <>
        <div className="media-summary"><span><Image size={16} /> {photos} photo previews</span><span><Film size={16} /> {videos} video preview frames</span><span>From {accounts.length} archive accounts</span></div>
        <section className="package-row" aria-label="Download media packages">{packages.map((item) => <a className="package-card" href={item.path} key={item.account} download><span className="package-icon"><Images size={17} /></span><span className="package-info"><strong>@{item.account}</strong><small>{item.count} previewed assets · {item.size} ZIP</small></span><ArrowDownToLine size={16} /></a>)}</section>
        <div className="media-tools"><div className="searchbar media-search"><Search size={18} /><input placeholder="Find media by account, filename, or post text…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search media" />{query && <button className="clear-query" onClick={() => setQuery("")} aria-label="Clear media search"><X size={16} /></button>}</div><div className="media-filters"><select aria-label="Filter media by account" value={account} onChange={(e) => setAccount(e.target.value)}><option value="all">All accounts</option>{accounts.map((handle) => <option key={handle} value={handle}>@{handle}</option>)}</select><div className="segmented"><button className={kind === "all" ? "active" : ""} onClick={() => setKind("all")}>All <span>{assets.length}</span></button><button className={kind === "photo" ? "active" : ""} onClick={() => setKind("photo")}>Photos</button><button className={kind === "video" ? "active" : ""} onClick={() => setKind("video")}>Videos</button></div></div></div>
        <div className="media-results"><span><b>{visible.length}</b> matching media items</span><span>Video tiles show a recovered preview frame where available.</span></div>
        <div className="media-grid">{pageAssets.map((asset) => <button className="media-card" key={asset.id} onClick={() => setSelected(asset)} aria-label={`Preview ${asset.kind} ${asset.filename}`}>
          <span className="media-image-wrap"><img src={asset.previewUrl} alt={`${asset.kind === "video" ? "Video frame" : "Photo"} from @${asset.account}`} loading="lazy" />{asset.kind === "video" && <span className="video-mark"><Film size={15} /> VIDEO</span>}</span>
          <span className="media-card-meta"><span><strong>@{asset.account}</strong><small>{asset.filename} · {formatBytes(asset.sizeBytes)}</small></span><ArrowUpRight size={15} /></span>
        </button>)}{!pageAssets.length && <div className="empty-state media-empty"><Search size={23} /><strong>No media matches</strong><span>Adjust the account, media type, or search phrase.</span></div>}</div>
        <div className="pagination"><span>Showing {visible.length ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, visible.length)} of {visible.length}</span><div><button aria-label="Previous media page" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1}><ChevronLeft size={16} /></button><span>{page} / {pageCount}</span><button aria-label="Next media page" onClick={() => setPage(Math.min(pageCount, page + 1))} disabled={page >= pageCount}><ChevronRight size={16} /></button></div></div>
        <p className="media-disclaimer">Preview tiles come from recovered archive media. ZIP downloads are available for the existing collections listed above; a missing source link means the recovered item could not be mapped to a post.</p>
      </>}
    </main>
    {selected && <div className="lightbox" role="dialog" aria-modal="true" aria-label="Media preview" onClick={() => setSelected(null)}><div className="lightbox-panel" onClick={(e) => e.stopPropagation()}><button className="lightbox-close" onClick={() => setSelected(null)} aria-label="Close preview"><X size={18} /></button><img src={selected.previewUrl} alt={`${selected.kind} preview from @${selected.account}`} /><div className="lightbox-details"><div className="lightbox-title"><span className="section-kicker">@{selected.account} · {selected.kind === "video" ? "VIDEO FRAME" : "PHOTO"}</span><strong>{selected.filename}</strong><small>{selected.kind === "video" ? "Recovered video preview frame. Follow the source links below when available." : `Recovered file · ${formatBytes(selected.sizeBytes)}`}</small></div>{selected.postText && <p dir="auto">{selected.postText}</p>}<div className="record-links">{selected.originalUrl && <a href={selected.originalUrl} target="_blank" rel="noreferrer">Original post <ExternalLink size={14} /></a>}{selected.waybackUrl && <a className="snapshot-link" href={selected.waybackUrl} target="_blank" rel="noreferrer">Wayback capture <ArrowUpRight size={14} /></a>}</div></div></div></div>}
  </div>;
}

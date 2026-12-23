import { Archive, Images, Search } from "lucide-react";
import { Link, useLocation } from "wouter";

export default function SiteHeader() {
  const [location] = useLocation();
  return (
    <header className="site-header">
      <Link href="/" className="brand-lockup" aria-label="Wayback Archive Explorer home">
        <span className="brand-mark"><img src="/assets/images/wayback-mark.png" alt="Wayback Machine" /></span>
        <span className="brand-copy"><strong>Wayback</strong><span>ARCHIVE EXPLORER</span></span>
      </Link>
      <nav className="main-nav" aria-label="Main navigation">
        <Link href="/" className={location === "/" ? "nav-link active" : "nav-link"}><Search size={15} /> Records</Link>
        <Link href="/media" className={location === "/media" ? "nav-link active" : "nav-link"}><Images size={15} /> Media library</Link>
      </nav>
      <div className="project-stamp"><Archive size={14} /> MANUS PROJECT</div>
    </header>
  );
}

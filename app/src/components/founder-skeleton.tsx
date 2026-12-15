import { FounderShell } from "./founder-shell";
import styles from "./founder.module.css";

type Shell = { active: string; title: string; subtitle: string };

// Loading state: the real shell (sidebar, title, nav) around placeholder content, so a refresh
// never flashes a generic card before the page. Titles must match each page's own FounderShell props.
export function FounderSkeleton({ children, ...shell }: Shell & { children: React.ReactNode }) {
  return (
    <FounderShell {...shell}>
      <div role="status" aria-busy="true" className={styles.skelStack}>
        <span className="sr-only">Memuat…</span>
        {children}
      </div>
    </FounderShell>
  );
}

export function Bar({ w = "100%", h = 14 }: { w?: string | number; h?: number }) {
  return <span className={styles.skel} style={{ width: w, height: h }} />;
}

export function SkelTiles({ count = 4, hero = false }: { count?: number; hero?: boolean }) {
  return (
    <div className={styles.metricGrid}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={styles.skelTile} data-variant={hero && i === 0 ? "hero" : undefined}>
          <Bar w="45%" h={12} /><Bar w="60%" h={28} /><Bar w="70%" h={12} />
        </div>
      ))}
    </div>
  );
}

export function SkelPanel({ rows = 4, title = true }: { rows?: number; title?: boolean }) {
  return (
    <article className={styles.panel}>
      {title && <div className={styles.skelHead}><Bar w="40%" h={18} /><Bar w="60%" h={12} /></div>}
      {Array.from({ length: rows }, (_, i) => <div key={i} className={styles.skelRow}><Bar w="55%" /><Bar w="20%" /></div>)}
    </article>
  );
}

export function SkelTabs({ count = 4 }: { count?: number }) {
  return <div className={styles.tabs} aria-hidden="true">{Array.from({ length: count }, (_, i) => <Bar key={i} w={96} h={44} />)}</div>;
}

export function SkelGrid({ children }: { children: React.ReactNode }) {
  return <section className={styles.dashboardGrid}>{children}</section>;
}

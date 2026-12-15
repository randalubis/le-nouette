import { Bar, FounderSkeleton, SkelTabs } from "@/components/founder-skeleton";
import styles from "@/components/founder.module.css";

export default function Loading() {
  return (
    <FounderSkeleton active="Pesanan" title="Pesanan" subtitle="Siapkan, serahkan, dan catat pembayaran">
      <SkelTabs count={4} />
      {[0, 1, 2].map((i) => (
        <div key={i} className={styles.orderCard}><Bar w="35%" h={16} /><Bar w="60%" /><Bar w="45%" /><Bar w="25%" h={44} /></div>
      ))}
    </FounderSkeleton>
  );
}

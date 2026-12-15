import { FounderSkeleton, SkelGrid, SkelPanel } from "@/components/founder-skeleton";

export default function Loading() {
  return (
    <FounderSkeleton active="Kalender" title="Kalender & status toko" subtitle="Tanggal operasional dan jeda pemesanan">
      <SkelGrid><SkelPanel rows={6} /><SkelPanel rows={3} /></SkelGrid>
    </FounderSkeleton>
  );
}

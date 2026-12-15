import { FounderSkeleton, SkelGrid, SkelPanel, SkelTiles } from "@/components/founder-skeleton";

export default function Loading() {
  return (
    <FounderSkeleton active="Keuangan" title="Keuangan" subtitle="Omzet, pembayaran, dan piutang operasional">
      <SkelTiles count={3} />
      <SkelGrid><SkelPanel rows={5} /><SkelPanel rows={4} /></SkelGrid>
    </FounderSkeleton>
  );
}

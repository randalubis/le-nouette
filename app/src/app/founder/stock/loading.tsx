import { FounderSkeleton, SkelGrid, SkelPanel, SkelTiles } from "@/components/founder-skeleton";

export default function Loading() {
  return (
    <FounderSkeleton active="Stok" title="Stok & bahan" subtitle="Stok fisik, reservasi, dan tersedia untuk pesanan baru">
      <SkelTiles count={3} />
      <SkelGrid><SkelPanel rows={5} /><SkelPanel rows={5} /></SkelGrid>
    </FounderSkeleton>
  );
}

import { FounderSkeleton, SkelGrid, SkelPanel, SkelTiles } from "@/components/founder-skeleton";

export default function Loading() {
  return (
    <FounderSkeleton active="Beranda" title="Beranda" subtitle="Ringkasan operasional hari ini">
      <SkelTiles hero />
      <SkelGrid><SkelPanel rows={5} /><SkelPanel rows={4} /></SkelGrid>
    </FounderSkeleton>
  );
}

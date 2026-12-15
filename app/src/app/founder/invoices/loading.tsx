import { FounderSkeleton, SkelPanel } from "@/components/founder-skeleton";

export default function Loading() {
  return (
    <FounderSkeleton active="Invoice" title="Invoice" subtitle="Buat dan unduh invoice PDF">
      <SkelPanel rows={6} />
    </FounderSkeleton>
  );
}

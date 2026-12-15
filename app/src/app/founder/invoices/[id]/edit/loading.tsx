import { FounderSkeleton, SkelPanel } from "@/components/founder-skeleton";

export default function Loading() {
  return (
    <FounderSkeleton active="Invoice" title="Edit Invoice" subtitle="Memuat…">
      <SkelPanel rows={5} />
    </FounderSkeleton>
  );
}

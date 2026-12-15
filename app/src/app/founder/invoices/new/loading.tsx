import { FounderSkeleton, SkelPanel } from "@/components/founder-skeleton";

export default function Loading() {
  return (
    <FounderSkeleton active="Invoice" title="Buat Invoice" subtitle="Empat langkah menuju PDF">
      <SkelPanel rows={5} />
    </FounderSkeleton>
  );
}

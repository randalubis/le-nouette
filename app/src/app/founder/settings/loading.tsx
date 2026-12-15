import { FounderSkeleton, SkelPanel } from "@/components/founder-skeleton";

export default function Loading() {
  return (
    <FounderSkeleton active="Pengaturan" title="Pengaturan" subtitle="Info perusahaan untuk invoice">
      <SkelPanel rows={5} />
    </FounderSkeleton>
  );
}

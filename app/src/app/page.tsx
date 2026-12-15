import { Storefront } from "@/components/storefront";
import { getState } from "@/lib/db/get-state";
import { products, type ProductId } from "@/lib/domain/catalog";
import { allSoldOut, batchRemaining } from "@/lib/domain/operations";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await getState();
  const remaining = Object.fromEntries(products.map((p) => [p.id, Math.max(batchRemaining(session, p.id), 0)])) as Record<ProductId, number>;
  // Derived, not stored: every product sold out shows the sold-out popup even if the stored status is still OPEN.
  return <Storefront storeStatus={allSoldOut(session) ? "PAUSED" : session.storeStatus} calendar={session.calendar} remaining={remaining} />;
}

"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle, Package, Wallet, WarningCircle } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { formatAvailable, formatQuantity, formatRupiah, formatShortage, products } from "@/lib/domain/catalog";
import * as op from "@/lib/domain/operations";
import { formatDate } from "@/lib/domain/schedule";
import { completeBatchAction } from "@/lib/domain/actions";
import { MetricCard } from "@/components/ui/metric-card";
import styles from "./founder.module.css";

export function DashboardSummary({ session }: { session: op.State }) {
  const active = session.orders.filter((o) => o.status === "NEEDS_PREPARATION" || o.status === "READY_FOR_HANDOVER");
  const unpaid = session.orders.filter((o) => o.status !== "CANCELLED" && !op.isPaid(o));
  const revenue = op.financeSummary(session).monthRevenue;
  const lowStock = op.balances(session).filter((item) => item.available < item.threshold);
  const nextBatch = op.pendingBatchDates(session)[0];
  const unpaidReady = unpaid.filter((o) => o.status === "READY_FOR_HANDOVER");
  const allClear = active.length === 0 && lowStock.length === 0 && unpaidReady.length === 0;

  return (
    <>
      {session.storeStatus === "PAUSED" && <p className={`status status-danger ${styles.banner}`}><WarningCircle size={16} /> Pemesanan sedang dijeda. <Link href="/founder/availability">Buka kalender</Link></p>}
      {session.storeStatus === "OPEN" && op.allSoldOut(session) && <p className={`status status-danger ${styles.banner}`}><WarningCircle size={16} /> Semua produk habis. Pelanggan melihat layar Habis. <Link href="/founder/stock" className={styles.nowrap}>Isi stok batch</Link></p>}
      {allClear ? <p className={styles.batchDone}><CheckCircle size={16} weight="fill" /> Semua beres hari ini</p> : <section className={styles.metricGrid}>
        {nextBatch && <MetricCard variant="hero" href="/founder/availability" label="Batch packing berikutnya" value={formatDate(nextBatch, "short")} hint="Cut-off harian 18.00 WIB" />}
        <MetricCard href="/founder/orders" label="Pesanan aktif" value={active.length} hint={`${active.filter((o) => o.status === "NEEDS_PREPARATION").length} perlu disiapkan`} />
        <MetricCard href="/founder/finance" label="Omzet bulan ini" value={formatRupiah(revenue)} hint="Pesanan selesai" />
        <MetricCard href="/founder/finance" label="Belum dibayar" value={formatRupiah(unpaid.reduce((sum, o) => sum + op.receivable(o), 0))} hint={`Selesai ${formatRupiah(unpaid.filter((o) => o.status === "COMPLETED").reduce((sum, o) => sum + op.receivable(o), 0))} · berjalan ${formatRupiah(unpaid.filter((o) => o.status !== "COMPLETED").reduce((sum, o) => sum + op.receivable(o), 0))}`} alert={unpaid.length > 0} />
      </section>}

      <section className={styles.dashboardGrid}>
        <PackingPanel session={session} />
        {!allClear && <article className={styles.panel}>
          <div className={styles.panelHeader}><div><h2>Perlu perhatian</h2><p>Tindakan yang disarankan hari ini</p></div></div>
          <div className={styles.attentionList}>
            {lowStock.length > 2 && (
              <div className={styles.attention}><span className={`${styles.attnIcon} ${styles.warn}`} aria-hidden><Package size={18} /></span><Link href="/founder/stock"><strong>{lowStock.length} bahan di bawah ambang</strong></Link><span>{lowStock.map((item) => `${item.name} ${formatAvailable(item.id, item.available)}${formatShortage(item.id, item.available) ? ` (${formatShortage(item.id, item.available)})` : ""}`).join(" · ")}</span><Link href="/founder/stock" className="btn btn-quiet">Pesan ulang</Link></div>
            )}
            {lowStock.length <= 2 && lowStock.map((item) => (
              <div className={styles.attention} key={item.id}><span className={`${styles.attnIcon} ${styles.warn}`} aria-hidden><Package size={18} /></span><Link href="/founder/stock"><strong>{item.name} di bawah ambang</strong></Link><span>{item.available < 0 ? `${formatAvailable(item.id, item.available)} tersedia · ${formatShortage(item.id, item.available)}` : `${formatQuantity(item.id, item.available)} tersedia setelah reservasi`}</span><Link href="/founder/stock" className="btn btn-quiet">Pesan ulang</Link></div>
            ))}
            {unpaidReady.map((o) => (
              <div className={styles.attention} key={o.id}><span className={`${styles.attnIcon} ${styles.danger}`} aria-hidden><Wallet size={18} /></span><Link href="/founder/orders?tab=READY_FOR_HANDOVER"><strong>Pembayaran {o.id}</strong></Link><span>{o.fulfillment === "DELIVERY" ? "Belum lunas: kirim butuh konfirmasi, sisa jadi piutang" : "Jatuh tempo saat serah terima"}</span><span className="status status-danger">{formatRupiah(op.receivable(o))}</span></div>
            ))}
            {lowStock.length === 0 && unpaidReady.length === 0 && <p className={styles.empty}>Tidak ada yang mendesak.</p>}
          </div>
        </article>}
      </section>
    </>
  );
}

export function PackingPanel({ session }: { session: op.State }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const date = op.pendingBatchDates(session)[0];
  const orders = session.orders.filter((o) => o.status === "NEEDS_PREPARATION" && o.currentReadyDate === date);
  const ids = new Set(orders.map((o) => o.id));
  const units = Object.fromEntries(products.map((p) => [p.id, orders.flatMap((o) => o.items).filter((i) => i.productId === p.id).reduce((sum, i) => sum + i.quantity - (i.readyQuantity ?? 0), 0)]));
  const rawCheese = session.reservations.filter((r) => ids.has(r.orderId) && r.state === "ACTIVE" && r.itemId === "raw_cheese").reduce((sum, r) => sum + r.quantity, 0);
  const cheese = op.balances(session)[0];

  const complete = () => {
    if (!window.confirm(`Semua produk untuk ${orders.length} pesanan sudah dipacking? Stok bahan akan dikurangi dan pesanan pindah ke Siap Diserahkan.`)) return;
    startTransition(async () => {
      const { error } = await completeBatchAction(date);
      setError(error);
    });
  };

  return (
    <article className={`${styles.panel} ${styles.slip}`}>
      <div className={styles.panelHeader}><div><h2>Batch packing berikutnya</h2><p>{date ? `${formatDate(date)} · ${orders.length} pesanan` : "Belum ada pesanan untuk dipacking"}</p></div><Link href="/founder/orders" className={styles.textLink}>Buka pesanan <ArrowRight size={16} /></Link></div>
      {date ? <>
        <dl className={styles.ledger}>
          {products.map((p) => <div key={p.id} className={styles.ledgerMain}><dt>{p.name}<small>{p.netGrams}g</small></dt><dd><b>{units[p.id]}</b>pcs<small>{(units[p.id] * p.netGrams).toLocaleString("id-ID")}g bersih</small></dd></div>)}
        </dl>
        <div className={styles.perf} aria-hidden="true" />
        <dl className={styles.ledger}>
          <div><dt>Kebutuhan bahan baku</dt><dd>{formatQuantity("raw_cheese", rawCheese)} cheese stick</dd></div>
          <div><dt>Quality-selection Milieu</dt><dd>±{formatQuantity("raw_cheese", units.milieu * (products[0].recipe.raw_cheese - products[0].netGrams * 100))} untuk konsumsi pribadi</dd></div>
        </dl>
        {cheese.onHand < rawCheese && <p className={styles.hint}>Stok fisik {formatQuantity("raw_cheese", cheese.onHand)} belum cukup untuk batch ini.</p>}
        <button className={`btn btn-primary ${styles.batchButton}`} disabled={pending} onClick={complete}>{pending ? "Memproses..." : `Selesaikan batch · ${orders.length} pesanan`}</button>
        {error && <p role="alert" className={styles.hint}>{error}</p>}
      </> : <p className={styles.batchDone}><CheckCircle size={16} weight="fill" /> Semua batch selesai.</p>}
    </article>
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, MapPin, Minus, Package, Plus, QrCode, ShareNetwork, ShoppingBag, Storefront as StoreIcon, Truck, WhatsappLogo, type Icon } from "@phosphor-icons/react";
import { useEffect, useRef, useState, useTransition } from "react";
import { formatRupiah, products, type ProductId } from "@/lib/domain/catalog";
import { normalizeFulfillment, type CustomerOrderView, type Fulfillment, type State } from "@/lib/domain/operations";
import { createOrderAction, saveReferralAction, trackOrdersAction } from "@/lib/domain/actions";
import { formatDate, promisedReadyDate } from "@/lib/domain/schedule";
import { useTranslation, type Key } from "@/lib/i18n";
import { addOrder, readOrders, removeOrder, type MyOrder } from "@/lib/my-orders";
import { markAsked, wasAsked } from "@/lib/referral";
import { readRemembered, saveRemembered } from "@/lib/remembered";
import styles from "./storefront.module.css";

type Step = "shop" | "details" | "success" | "tracking";
type Placed = CustomerOrderView & { publicToken: string };

// ponytail: NEXT_PUBLIC_ is inlined at build time; unset => no WhatsApp button.
const waNumber = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
type Option = { id: Fulfillment; title: Key; sub: Key; icon: Icon };

const waLink = (text: string) => `https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`;
const whatsappRe = /^(\+62|62|0)8[0-9 \-]{7,14}$/;
const productImage: Record<ProductId, string> = { milieu: "/le-nouette/milieu.png", grande: "/le-nouette/grande.png" };

// ponytail: plain refresh poll, no push channel; 30s is the worst-case delay before a reopened store unlocks.
const REOPEN_POLL_MS = 30_000;

const fulfillmentOptions: Option[] = [
  { id: "PICKUP", title: "pickup", sub: "pickupHint", icon: StoreIcon },
  { id: "DELIVERY", title: "delivery", sub: "deliveryFee", icon: Truck },
];

export function Storefront({ storeStatus, calendar, remaining }: { storeStatus: State["storeStatus"]; calendar: State["calendar"]; remaining: Record<ProductId, number> }) {
  const { t, locale, setLocale } = useTranslation();
  const [step, setStep] = useState<Step>("shop");
  const [prevStep, setPrevStep] = useState<Step>("shop");
  async function invite() {
    const text = t("inviteText");
    const url = window.location.origin;
    const fallback = () => void window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank", "noopener");
    if (!navigator.share) return fallback();
    try { await navigator.share({ title: "Le Nouette", text, url }); } catch (e) { if ((e as Error).name !== "AbortError") fallback(); }
  }
  const [cart, setCart] = useState<Record<ProductId, number>>({ milieu: 0, grande: 0 });
  // When a refresh shrinks what is left, write the clamp into the cart. Adjusting state during render, guarded by a comparison, so it settles in one extra pass (no effect).
  const qty: Record<ProductId, number> = { milieu: Math.min(cart.milieu, remaining.milieu), grande: Math.min(cart.grande, remaining.grande) };
  if (qty.milieu !== cart.milieu || qty.grande !== cart.grande) setCart(qty);
  const [fulfillment, setFulfillment] = useState<Fulfillment>("PICKUP");
  const [remembered] = useState(() => (typeof window === "undefined" ? null : readRemembered()));
  const [form, setForm] = useState({ name: remembered?.name ?? "", whatsapp: remembered?.whatsapp ?? "", address: "", note: "" });
  const [remember, setRemember] = useState(remembered !== null);
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [placedName, setPlacedName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showQris, setShowQris] = useState(false);
  const [pending, startTransition] = useTransition();
  const [attempted, setAttempted] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); }, [step]); // braces: scrollTo may return a Promise, which React would treat as a cleanup fn

  const referralRef = useRef<HTMLDialogElement>(null);
  const [referralSource, setReferralSource] = useState<string>("");
  const [referralName, setReferralName] = useState("");
  // Opens once per device after an order is placed. Guarded by .open so a StrictMode re-run can't double-open.
  useEffect(() => {
    const dialog = referralRef.current;
    if (step === "success" && placed && dialog && !dialog.open && !wasAsked()) dialog.showModal();
  }, [step, placed]);
  const successTitleRef = useRef<HTMLHeadingElement>(null);
  const focusSuccess = () => successTitleRef.current?.focus();
  useEffect(() => { if (step === "success" && !referralRef.current?.open) focusSuccess(); }, [step, placed]);
  const resetReferral = () => { setReferralSource(""); setReferralName(""); };
  const closeReferral = () => { markAsked(); referralRef.current?.close(); };
  const sendReferral = () => {
    if (placed && referralSource) void saveReferralAction({ id: placed.id, token: placed.publicToken, source: referralSource, name: referralName }).catch(() => {}); // never blocks the buyer
    closeReferral();
  };

  const total = products.reduce((sum, product) => sum + product.price * qty[product.id], 0);
  const count = qty.milieu + qty.grande;
  const paused = storeStatus === "PAUSED";
  const router = useRouter();
  // Also runs while shopping so the "Sisa N" counts stay fresh.
  useEffect(() => {
    if (!paused && step !== "shop") return;
    const timer = setInterval(() => router.refresh(), REOPEN_POLL_MS);
    return () => clearInterval(timer);
  }, [paused, step, router]);
  // The server speaks Indonesian; map its two stock errors so the English storefront reads English. Anything else passes through.
  const localizeStockError = (message: string) => {
    const left = /^Stok (.+) tinggal (\d+)\.$/.exec(message);
    if (left) return t("errStockLeft", { product: left[1], n: left[2] });
    const out = /^(.+) habis\.$/.exec(message);
    return out ? t("errSoldOut", { product: out[1] }) : message;
  };
  const readyLabel = formatDate(promisedReadyDate(new Date(), calendar), "long", locale);
  const placedQty = { milieu: 0, grande: 0, ...Object.fromEntries((placed?.items ?? []).map((item) => [products.find((product) => product.name === item.name)?.id, item.quantity])) } as Record<ProductId, number>;

  const updateQty = (id: ProductId, delta: number) => !(paused && delta > 0) && setCart({ ...qty, [id]: Math.min(remaining[id], Math.max(0, qty[id] + delta)) });
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value })) });

  const errors: { id: string; msg: Key }[] = [];
  if (!form.name.trim()) errors.push({ id: "f-name", msg: "errNameRequired" });
  if (!whatsappRe.test(form.whatsapp.trim())) errors.push({ id: "f-whatsapp", msg: "errWhatsappInvalid" });
  if (fulfillment === "DELIVERY" && !form.address.trim()) errors.push({ id: "f-address", msg: "errAddressRequired" });
  const fieldProps = (id: string) => {
    const bad = attempted && errors.some((e) => e.id === id);
    return { id, "aria-invalid": bad || undefined, "aria-describedby": bad ? `${id}-err` : undefined, className: bad ? styles.fieldInvalid : undefined };
  };
  const fieldError = (id: string) => { const e = attempted && errors.find((x) => x.id === id); return e ? <span id={`${id}-err`} role="alert" className={styles.fieldError}>{t(e.msg)}</span> : null; };
  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setAttempted(true);
    if (errors.length) {
      const el = document.getElementById(errors[0].id);
      el?.scrollIntoView({ block: "center" });
      el?.focus({ preventScroll: true });
      return;
    }
    submit();
  };

  const toggleRemember = (checked: boolean) => {
    setRemember(checked);
    if (!checked) saveRemembered(null);
  };

  const idempotencyKey = useRef<string | null>(null);
  const submit = () => {
    startTransition(async () => {
      // Same key across retries: if the first attempt reached the server but the reply was lost, a retry must not create a duplicate order (§19.7).
      const key = (idempotencyKey.current ??= crypto.randomUUID());
      let result: Awaited<ReturnType<typeof createOrderAction>>;
      try {
        result = await createOrderAction({ idempotencyKey: key, ...form, fulfillment, quantities: qty });
      } catch {
        setError(t("submitNetworkError"));
        return;
      }
      const { error, order } = result;
      setError(error && localizeStockError(error));
      if (error) router.refresh(); // counts may have changed under the buyer
      if (error || !order) return;
      idempotencyKey.current = null;
      saveRemembered(remember ? { name: form.name.trim(), whatsapp: form.whatsapp.replace(/[\s-]/g, "") } : null);
      addOrder({ id: order.id, token: order.publicToken });
      setPlacedName(form.name.trim());
      setPlaced(order);
      setStep("success");
    });
  };

  const startOver = () => {
    setCart({ milieu: 0, grande: 0 });
    setForm((current) => ({ ...current, address: "", note: "" }));
    setPlaced(null);
    resetReferral();
    setShowQris(false);
    setAttempted(false);
    setStep("shop");
  };

  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        {(step === "details" || step === "tracking") && <button className={styles.back} aria-label={t("back")} onClick={() => setStep(step === "tracking" ? prevStep : "shop")}><ArrowLeft size={20} /></button>}
        <Link href="/" className={styles.wordmark}>LE NOUETTE</Link>
        <div className={styles.tools}>
          <button className={styles.trackBtn} aria-label={t("trackOrders")} title={t("trackOrders")} onClick={() => { if (step !== "tracking") { setPrevStep(step); setStep("tracking"); } }}><Package size={20} /><span>{t("trackShort")}</span></button>
          <div className={styles.locale} role="group" aria-label={t("langSwitch")}>
            {(["ID", "EN"] as const).map((option) => (
              <button key={option} aria-pressed={locale === option} className={locale === option ? styles.localeActive : ""} onClick={() => setLocale(option)}>{option}</button>
            ))}
          </div>
        </div>
      </header>

      {step === "shop" && (
        <>
          <div inert={paused} className={`${styles.shopGrid} fade-up`}>
          <section className={styles.hero}>
            <div className={styles.heroImg}><Image src="/le-nouette/hero.png" alt="Le Nouette cheese sticks" fill priority quality={60} sizes="(max-width: 899px) 100vw, 560px" /></div>
            <div className={styles.heroShade} />
            <div className={styles.heroCopy}>
              <p>{t("eyebrow")}</p>
              <h1 className="display">{t("heroTitle")}</h1>
              {!paused && <span>{t("heroSub")}</span>}
            </div>
          </section>

          <section className={styles.catalog} aria-labelledby="products-title">
            {!paused && <div className={styles.promise}><span>{t("openForOrders")}</span><strong>{t("readyEstimate", { date: readyLabel })}</strong></div>}
            <h2 id="products-title" className="display">{t("catalogTitle")}</h2>
            {products.map((product) => (
              <article className={`${styles.product} ${paused || remaining[product.id] <= 0 ? styles.productPaused : ""} ${qty[product.id] > 0 ? styles.productSelected : ""}`} key={product.id}>
                <div className={styles.productVisual}>
                  <Image src={productImage[product.id]} alt={`${product.name} ${t(`${product.id}Detail`)}`} fill quality={60} sizes="(max-width: 899px) 100px, 140px" />
                  {qty[product.id] > 0 && <span key={qty[product.id]} className={styles.inCart} aria-hidden="true">{qty[product.id]}</span>}
                </div>
                <div className={styles.productCopy}>
                  <h3 className="display">{product.name}</h3>
                  <p className={styles.detail}>{t(`${product.id}Detail`)}</p>
                  <p className={styles.blurb}>{t(`${product.id}Blurb`)}</p>
                  <p className={`${styles.stock} ${remaining[product.id] <= 0 ? styles.stockOut : ""}`}>{remaining[product.id] > 0 ? t("stockLeft", { n: remaining[product.id] }) : t("stockOut")}{remaining[product.id] > 0 && qty[product.id] === remaining[product.id] && ` · ${t("stockMax", { n: remaining[product.id] })}`}</p>
                </div>
                <div className={styles.productFoot}>
                  <strong>{formatRupiah(product.price)}</strong>
                  <div className={styles.stepper} role="group" aria-label={t("quantityOf", { product: product.name })}>
                    <button onClick={() => updateQty(product.id, -1)} disabled={qty[product.id] === 0} aria-disabled={qty[product.id] === 0} aria-label={t("decrease", { product: product.name })}><Minus size={16} /></button>
                    <span
                      role="spinbutton"
                      tabIndex={0}
                      aria-valuenow={qty[product.id]}
                      aria-valuemin={0}
                      aria-valuemax={remaining[product.id]}
                      aria-live="polite"
                      onKeyDown={(event) => {
                        if (event.key === "ArrowUp") { event.preventDefault(); updateQty(product.id, 1); }
                        if (event.key === "ArrowDown") { event.preventDefault(); updateQty(product.id, -1); }
                      }}
                    >{qty[product.id]}</span>
                    <button className={styles.plus} disabled={paused || qty[product.id] >= remaining[product.id]} onClick={() => updateQty(product.id, 1)} aria-label={t("increase", { product: product.name })}><Plus size={16} /></button>
                  </div>
                </div>
              </article>
            ))}
          </section>
          </div>
          {paused && (
            <div className={styles.soldOutLayer}>
              <section className={`${styles.soldOut} fade-up`} role="dialog" aria-labelledby="sold-out-title">
                <div className={styles.soldOutPhoto}>
                  <div className={styles.soldOutImg}><Image src="/le-nouette/hero.png" alt="" fill quality={60} sizes="(max-width: 560px) 100vw, 560px" /></div>
                  <div className={styles.soldOutShade} />
                  <Image className={styles.soldOutStamp} src="/le-nouette/stamp.png" alt="" width={132} height={132} />
                  <div className={styles.soldOutHead}>
                    <p>{t("eyebrow")}</p>
                    <h2 id="sold-out-title" className="display">{t("soldOutTitle")}</h2>
                  </div>
                </div>
                <div className={styles.soldOutBody}>
                  <p>{t("soldOutBody")}</p>
                  {waNumber && <a className={`${styles.soldOutCta} btn`} href={waLink(t("waNotifyMessage"))} target="_blank" rel="noopener noreferrer"><WhatsappLogo size={18} weight="fill" /> {t("soldOutNotify")}</a>}
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {step === "details" && (
        <form id="checkout" noValidate className={`${styles.checkoutGrid} fade-up`} onSubmit={onSubmit}>
          <div className={styles.pageIntro}>
            <span>{t("yourOrder")}</span>
            <h1 className="display">{t("fulfillmentQuestion")}</h1>
            <p>{t("readyEstimateSentence", { date: readyLabel })}</p>
          </div>
          <fieldset className={styles.choices}>
            <legend className="sr-only">{t("fulfillmentLegend")}</legend>
            {fulfillmentOptions.map(({ id, title, sub, icon: ChoiceIcon }) => (
              <label key={id} className={`${styles.choice} ${fulfillment === id ? styles.choiceActive : ""}`}>
                <input type="radio" className="sr-only" name="fulfillment" value={id} checked={fulfillment === id} onChange={() => setFulfillment(id)} />
                <ChoiceIcon size={24} /><span><strong>{t(title)}</strong><small>{t(sub)}</small></span><i aria-hidden="true">{fulfillment === id && <Check size={14} weight="bold" />}</i>
              </label>
            ))}
          </fieldset>
          <div className={styles.fields}>
            <h2>{t("customerSection")}</h2>
            <label>{t("name")}<input required autoComplete="name" {...fieldProps("f-name")} {...field("name")} />{fieldError("f-name")}</label>
            <label>{t("whatsapp")}<input required type="tel" autoComplete="tel" pattern={whatsappRe.source} title={t("whatsappHint")} placeholder="0812 3456 7890" {...fieldProps("f-whatsapp")} {...field("whatsapp")} />{fieldError("f-whatsapp")}</label>
            {fulfillment === "DELIVERY" && <label>{t("address")}<textarea required rows={3} autoComplete="street-address" placeholder={t("addressPlaceholder")} {...fieldProps("f-address")} {...field("address")} />{fieldError("f-address")}</label>}
            <label>{t("note")}<textarea rows={2} maxLength={180} placeholder={t("notePlaceholder")} {...field("note")} /></label>
            <label className={styles.remember}><input type="checkbox" checked={remember} onChange={(event) => toggleRemember(event.target.checked)} /> {t("remember")}</label>
          </div>
          {error && <p role="alert" className={`${styles.payNote} ${styles.formError}`}>{error}</p>}
          <OrderSummary t={t} qty={qty} total={total} delivery={fulfillment === "DELIVERY"} />
        </form>
      )}

      {step === "success" && placed && (
        <section className={`${styles.success} fade-up`}>
          <div className={styles.check}><Check size={42} weight="bold" /></div>
          <p>{t("successEyebrow")}</p>
          <h1 ref={successTitleRef} tabIndex={-1} className="display">{t("thanks", { name: placedName.split(" ")[0] })}</h1>
          <strong className={styles.orderNo}>{placed.id}</strong>
          <span>{t("readyOn", { date: formatDate(placed.promisedReadyDate, "long", locale) })}</span>
          <div className={styles.successCard}>
            <div><MapPin size={22} /><strong>{t(fulfillmentOptions.find((option) => option.id === placed.fulfillment)!.title)}</strong></div>
            <OrderSummary t={t} qty={placedQty} total={placed.total} delivery={placed.fulfillment === "DELIVERY"} compact />
          </div>
          {showQris ? (
            <div className={styles.qris}>
              <strong>{t("qrisTitle")}</strong>
              <Image className={styles.qrisCode} src="/le-nouette/qris.jpg" alt={t("qrisTitle")} width={1135} height={1600} sizes="280px" />
              <p>{t("qrisNote")}</p>
            </div>
          ) : (
            <button className={`${styles.previewLink} btn btn-secondary`} onClick={() => setShowQris(true)}><QrCode size={18} /> {t("payWithQris")}</button>
          )}
          <div className={styles.whatsapp}><WhatsappLogo size={26} weight="fill" /><span>{t("whatsappUpdates")}<small>{t("successTrackHint")}</small></span></div>
          <button className={`${styles.previewLink} btn btn-quiet`} onClick={startOver}>{t("orderAgain")}</button>
          <button className={`${styles.previewLink} btn btn-quiet`} onClick={invite}><ShareNetwork size={18} /> {t("inviteFriends")}</button>
          <dialog ref={referralRef} className={styles.referral} aria-labelledby="referral-title" onClose={() => { markAsked(); resetReferral(); focusSuccess(); }}>
            <h2 id="referral-title" className="display">{t("referralTitle")}</h2>
            <div className={styles.referralChips}>
              {([["TEMAN_KELUARGA", "referralTeman"], ["INSTAGRAM", "referralInstagram"], ["WHATSAPP", "referralWhatsapp"], ["LAINNYA", "referralOther"]] as const).map(([value, label]) => (
                <label key={value} className={referralSource === value ? styles.referralChipActive : ""}>
                  <input type="radio" className="sr-only" name="referral" value={value} checked={referralSource === value} onChange={() => setReferralSource(value)} />{t(label)}
                </label>
              ))}
            </div>
            <input className={styles.referralInput} maxLength={60} aria-label={t("referralName")} placeholder={t("referralName")} value={referralName} onChange={(event) => setReferralName(event.target.value)} />
            <div className={styles.referralActions}>
              <button type="button" className="btn btn-quiet" onClick={closeReferral}>{t("referralSkip")}</button>
              <button type="button" className="btn btn-primary" disabled={!referralSource} onClick={sendReferral}>{t("referralSend")}</button>
            </div>
          </dialog>
        </section>
      )}

      {step === "tracking" && <Tracking t={t} locale={locale} />}

      {waNumber && (step === "shop" || step === "success" || step === "tracking") && (
        <a className={`${styles.waChat} btn btn-secondary`} href={`https://wa.me/${waNumber}?text=${encodeURIComponent(step === "success" && placed ? t("waMessageOrder", { id: placed.id }) : t("waMessage"))}`} target="_blank" rel="noopener noreferrer"><WhatsappLogo size={18} weight="fill" /> {t("whatsappChat")}</a>
      )}

      {step !== "success" && step !== "tracking" && (step !== "shop" || (count > 0 && !paused)) && (
        <footer className={styles.sticky}>
          <div><ShoppingBag size={22} /><span>{t("itemCount", { count })}</span><strong>{formatRupiah(total)}</strong></div>
          <button key={step} className="btn btn-primary" disabled={count === 0 || paused || pending} type={step === "shop" ? "button" : "submit"} form={step === "shop" ? undefined : "checkout"} onClick={step === "shop" ? () => setStep("details") : undefined}>{step === "shop" ? t("continue") : t("placeOrder")}<ArrowRight size={18} /></button>
        </footer>
      )}
    </main>
  );

}

// ponytail: "Bayar sekarang dengan QRIS" shows the static QRIS artwork once it exists; it never changes payment status (§11.3).
function OrderSummary({ t, qty, total, delivery, compact = false }: { t: (key: Key, vars?: Record<string, string | number>) => string; qty: Record<ProductId, number>; total: number; delivery: boolean; compact?: boolean }) {
  return (
    <div className={`${styles.summary} ${compact ? styles.summaryCompact : ""}`}>
      <h2>{t("summaryTitle")}</h2>
      {products.filter((product) => qty[product.id] > 0).map((product) => <div key={product.id} className={styles.summaryItem}><div className={styles.summaryThumb}><Image src={productImage[product.id]} alt={product.name} fill quality={60} sizes="52px" /></div><span className={styles.summaryName}>{qty[product.id]} × {product.name}<small>{t(`${product.id}Detail`)}</small></span><strong>{formatRupiah(qty[product.id] * product.price)}</strong></div>)}
      <div className={styles.total}><span>{t("total")}</span><strong>{formatRupiah(total)}</strong></div>
      <p className={`${styles.payNote} ${styles.payBanner}`}>{delivery ? t("payOnDelivery") : t("payOnReceipt")}</p>
    </div>
  );
}

type Translate = (key: Key, vars?: Record<string, string | number>) => string;

// Fetches once on mount (= each page load / opening this view); no polling.
function Tracking({ t, locale }: { t: Translate; locale: "ID" | "EN" }) {
  const [initial] = useState<MyOrder[]>(readOrders); // only mounted client-side, on click
  const [stored, setStored] = useState(initial);
  const [views, setViews] = useState<CustomerOrderView[]>([]);
  const [state, setState] = useState<"loading" | "done" | "error">(initial.length === 0 ? "done" : "loading");
  const [nonce, setNonce] = useState(0); // bumped by the Refresh button only
  useEffect(() => {
    if (initial.length === 0) return;
    let stale = false; // ignore a slower, older response (Refresh pressed again, or dev StrictMode remount)
    trackOrdersAction(initial).then((result) => { if (!stale) { setViews(result); setState("done"); } }, () => { if (!stale) setState("error"); });
    return () => { stale = true; };
  }, [initial, nonce]);
  const refresh = () => { setState("loading"); setNonce((n) => n + 1); };
  const fulfillmentKey = { PICKUP: "pickup", DELIVERY: "delivery" } as const;
  const statusKey = (o: CustomerOrderView): Key =>
    o.status === "CANCELLED" ? "statusCancelled" : o.status === "COMPLETED" ? "statusCompleted" : o.dispatchedAt ? "statusDispatched" : o.status === "READY_FOR_HANDOVER" ? (o.fulfillment === "DELIVERY" ? "statusReadyDelivery" : "statusReady") : "statusNeedsPreparation";
  const when = (iso?: string) => iso ? new Intl.DateTimeFormat(locale === "EN" ? "en-GB" : "id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso)) : "";
  const timeline = (v: CustomerOrderView) => {
    const steps = [
      { key: "trackStepReceived", at: v.createdAt, done: true },
      { key: "trackStepPacked", at: v.readyAt, done: v.status === "READY_FOR_HANDOVER" || v.status === "COMPLETED" || !!v.readyAt },
      { key: "trackStepDispatched", at: v.dispatchedAt, done: !!v.dispatchedAt },
      { key: "trackStepCompleted", at: v.completedAt, done: v.status === "COMPLETED" },
    ] as const;
    const current = steps.findLastIndex((step) => step.done); // last completed step; the next one stays a muted upcoming dot
    return (
      <ol className={styles.timeline} aria-label={v.id}>
        {steps.map((step, i) => (
          <li key={step.key} className={`${styles.step} ${step.done ? styles.stepDone : ""}`} aria-current={i === current ? "step" : undefined}>
            <span className={styles.stepDot} aria-hidden="true">{step.done && <Check size={12} weight="bold" />}</span>
            <span className={styles.stepText}>{t(step.key)}{step.done && step.at && <small>{when(step.at)}</small>}</span>
          </li>
        ))}
      </ol>
    );
  };
  const forget = (id: string) => { removeOrder(id); setStored((c) => c.filter((o) => o.id !== id)); };
  return (
    <section className={`${styles.formPage} fade-up`}>
      <div className={styles.pageIntro}><h1 className="display">{t("trackTitle")}</h1></div>
      {state === "loading" && <p role="status" className={styles.trackNote}>{t("trackLoading")}</p>}
      {state === "error" && <><p role="alert" className={`${styles.trackNote} ${styles.trackError}`}>{t("trackError")}</p><button className="btn btn-secondary" onClick={refresh}>{t("trackRefresh")}</button></>}
      {state === "done" && stored.length > 0 && <button className={`btn btn-quiet ${styles.trackRefresh}`} onClick={refresh}>{t("trackRefresh")}</button>}
      {state === "done" && stored.length === 0 && <p className={styles.trackNote}>{t("trackEmpty")}</p>}
      {state === "done" && stored.map((o) => {
        const v = views.find((view) => view.id === o.id);
        if (!v) return <div key={o.id} className={`${styles.summary} ${styles.trackCard}`}><div className={styles.trackHead}><h2>{o.id}</h2></div><p className={styles.payNote}>{t("trackNotFound")} {t("trackNotFoundHelp")}</p><div className={styles.trackActions}>{waNumber && <a className="btn btn-secondary" href={waLink(t("waMessageOrder", { id: o.id }))} target="_blank" rel="noopener noreferrer"><WhatsappLogo size={18} weight="fill" /> {t("whatsappChat")}</a>}<button className="btn btn-quiet" onClick={() => forget(o.id)}>{t("trackRemove")}</button></div></div>;
        return (
          <div key={o.id} className={`${styles.summary} ${styles.trackCard}`}>
            <div className={styles.trackHead}>
              <h2>{v.id}</h2>
              <span className={`${styles.chip} ${v.status === "CANCELLED" ? styles.chipDanger : v.status === "COMPLETED" ? styles.chipNeutral : v.dispatchedAt || v.status === "READY_FOR_HANDOVER" ? styles.chipSafe : styles.chipWarn}`}>{t(statusKey(v))}</span>
            </div>
            <p className={styles.payNote}>{t(fulfillmentKey[normalizeFulfillment(v.fulfillment)])}</p>
            {v.fulfillment === "DELIVERY" && (v.status === "CANCELLED" ? <p className={styles.payNote}>{t("trackCancelledOn", { date: when(v.cancelledAt) })}</p> : timeline(v))}
            {v.status === "NEEDS_PREPARATION" && <p className={styles.payNote}>{t("readyDate", { date: formatDate(v.currentReadyDate, "long", locale) })}</p>}
            {v.items.map((item) => <div key={item.name}><span>{item.quantity} × {item.name}</span></div>)}
            <div className={styles.total}><span>{t("total")}</span><strong>{formatRupiah(v.total)}</strong></div>
            {v.status !== "CANCELLED" && <p className={`${styles.payNote} ${v.isPaid ? styles.paid : ""}`}>{t(v.isPaid ? "paidYes" : "paidNo")}</p>}
            {v.status !== "CANCELLED" && !v.isPaid && <p className={styles.payNote}>{t(v.status === "COMPLETED" ? "payAfterComplete" : "payOnReceipt")}</p>}
          </div>
        );
      })}
    </section>
  );
}

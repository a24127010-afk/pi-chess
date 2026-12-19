import { useEffect, useState } from "react";

type Props = { apiBase?: string; sessionToken: string; uid?: string };

type PiPaymentApi = {
  createPayment(data: { amount: number; memo: string; metadata: Record<string, string> }, callbacks: {
    onReadyForServerApproval(paymentId: string): void | Promise<void>;
    onReadyForServerCompletion(paymentId: string, txid: string): void | Promise<void>;
    onCancel(paymentId: string): void;
    onError(error: Error, payment?: unknown): void;
  }): void;
};

const env = (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env;
const premiumPrice = Number(env.VITE_PREMIUM_MONTHLY_PI || 0);

export default function PiPaymentsPanel({ apiBase, sessionToken, uid }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [membership, setMembership] = useState<{ active?: number | boolean; expires_at?: string | null } | null>(null);
  const configured = Number.isFinite(premiumPrice) && premiumPrice > 0;

  useEffect(() => {
    if (!apiBase || !sessionToken) return;
    let cancelled = false;
    fetch(apiBase + "/api/membership", { headers: { Authorization: "Bearer " + sessionToken } })
      .then(async response => response.ok ? response.json() as Promise<{ membership: { active?: number | boolean; expires_at?: string | null } }> : null)
      .then(data => { if (!cancelled && data) setMembership(data.membership); })
      .catch(() => { if (!cancelled) setMessage("تعذر تحميل حالة العضوية حالياً."); });
    return () => { cancelled = true; };
  }, [apiBase, sessionToken]);

  async function subscribe() {
    if (!apiBase || !sessionToken || !uid || !configured || busy) return;
    const pi = (window as Window & { Pi?: PiPaymentApi }).Pi;
    if (!pi) { setMessage("افتح PiChess داخل Pi Browser لإجراء الدفع."); return; }
    setBusy(true);
    setMessage("جارٍ فتح محفظة Pi…");
    pi.createPayment({
      amount: premiumPrice,
      memo: "PiChess Premium — one month",
      metadata: { product: "premium_monthly", uid }
    }, {
      onReadyForServerApproval: async paymentId => {
        const response = await fetch(apiBase + "/api/payments/approve", {
          method: "POST",
          headers: { "content-type": "application/json", Authorization: "Bearer " + sessionToken },
          body: JSON.stringify({ paymentId, product: "premium_monthly" })
        });
        const data = await response.json() as { error?: string };
        if (!response.ok) throw new Error(data.error || "تعذرت الموافقة على الدفع من الخادم.");
      },
      onReadyForServerCompletion: async (paymentId, txid) => {
        try {
          const response = await fetch(apiBase + "/api/payments/complete", {
            method: "POST",
            headers: { "content-type": "application/json", Authorization: "Bearer " + sessionToken },
            body: JSON.stringify({ paymentId, txid })
          });
          const data = await response.json() as { error?: string };
          if (!response.ok) throw new Error(data.error || "لم يكتمل تأكيد الدفع.");
          setMembership({ active: true, expires_at: null });
          setMessage("تم تأكيد الدفع وتفعيل العضوية المميزة لمدة شهر.");
        } catch (error) {
          setMessage(error instanceof Error ? error.message : "تعذر إكمال الدفع.");
        } finally { setBusy(false); }
      },
      onCancel: () => { setMessage("تم إلغاء عملية الدفع."); setBusy(false); },
      onError: error => { setMessage(error.message || "حدث خطأ أثناء الدفع."); setBusy(false); }
    });
  }

  return <section className="hub-card pi-premium-panel">
    <div className="hub-card-heading"><b>عضوية PiChess المميزة</b><span>PI PAYMENTS</span></div>
    <p>ادعم تطوير الساحة واحصل على مزايا العضوية المميزة. الدفع بعملة Pi فقط، وتفعيل العضوية بعد تأكيد الخادم.</p>
    {!sessionToken ? <p className="hub-empty">سجّل الدخول بحساب Pi لعرض العضوية والاشتراك.</p> : <>
      <p className="membership-state">{membership?.active ? "عضويتك المميزة نشطة" : "لا توجد عضوية مميزة نشطة حالياً."}</p>
      {membership?.expires_at && <small>تنتهي في: {new Date(membership.expires_at).toLocaleString()}</small>}
      <button className="action-button primary" onClick={subscribe} disabled={!configured || busy}>
        {busy ? "جارٍ تنفيذ الدفع…" : configured ? "اشترك شهرياً — " + premiumPrice + " Pi" : "الاشتراك غير متاح حالياً"}
      </button>
      {!configured && <small>يلزم ضبط VITE_PREMIUM_MONTHLY_PI في إعدادات البناء، وضبط PREMIUM_MONTHLY_PI على خادم Cloudflare بنفس القيمة.</small>}
    </>}
    {message && <small className="connection-status" role="status">{message}</small>}
  </section>;
}

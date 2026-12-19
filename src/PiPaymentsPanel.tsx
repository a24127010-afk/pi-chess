type Props = { apiBase?: string; sessionToken: string; uid?: string };

export default function PiPaymentsPanel({ sessionToken }: Props) {
  return <section className="hub-card pi-premium-panel">
    <div className="hub-card-heading"><b>عضوية PiChess المميزة</b><span>PI PAYMENTS</span></div>
    <p>الدفع بعملة Pi سيُفعّل بعد نقل واجهات الموافقة وإكمال الدفع والتحقق من المعاملة إلى خادم Railway واختبارها بأمان.</p>
    {!sessionToken
      ? <p className="hub-empty">سجّل الدخول بحساب Pi لعرض مزايا العضوية عند تفعيلها.</p>
      : <p className="membership-state" role="status">الاشتراكات والمدفوعات متوقفة مؤقتاً أثناء استكمال ترحيل الخادم. لن يتم خصم أي Pi حالياً.</p>}
  </section>;
}

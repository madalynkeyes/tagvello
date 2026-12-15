// "Should I buy it?" The answer to the question every sale tag raises.
export default function DealVerdict({ deal }) {
  return (
    <section className={`verdict verdict-${deal.kind}`} aria-labelledby="verdict-title">
      <p className="verdict-eyebrow">Should I buy it?</p>
      <h2 id="verdict-title" className="verdict-head">
        <span>{deal.label}.</span> {deal.advice}.
      </h2>
      <p className="verdict-reason">{deal.reason}</p>
    </section>
  );
}

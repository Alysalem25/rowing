export default function Hero({ label, range, quote, done, total }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const C = 2 * Math.PI * 42;
  return (
    <section className="hero">
      <svg className="hero-art" viewBox="0 0 400 120" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
        <path d="M0 70 Q50 50 100 70 T200 70 T300 70 T400 70 V120 H0Z" fill="#2dd4bf" opacity=".18" />
        <path d="M0 88 Q50 68 100 88 T200 88 T300 88 T400 88 V120 H0Z" fill="#2dd4bf" opacity=".3" />
        <path d="M0 106 Q50 90 100 106 T200 106 T300 106 T400 106 V120 H0Z" fill="#0e7c86" opacity=".7" />
        <path d="M230 56 H380 Q366 70 346 70 H250 Q236 70 230 56Z" fill="#ff5a1f" />
        <circle cx="306" cy="38" r="8" fill="#ffd9c2" />
        <path d="M306 46 L296 56 M306 46 L322 52" stroke="#eaf6f7" strokeWidth="7" strokeLinecap="round" />
        <line x1="322" y1="52" x2="392" y2="84" stroke="#eaf6f7" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <div className="hero-body">
        <div>
          <p className="hero-label">{label}</p>
          <h1 className="hero-title">{range}</h1>
          <p className="quote" key={quote}>{quote}</p>
        </div>
        <div className="ring" role="img" aria-label={`${pct}% complete`}>
          <svg viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="42" className="ring-bg" />
            <circle cx="50" cy="50" r="42" className="ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} />
          </svg>
          <div className="ring-text"><b>{pct}%</b><span>{done}/{total} done</span></div>
        </div>
      </div>
      {total > 0 && done === total && <div className="crushed">🔥 Week crushed. Every session done!</div>}
    </section>
  );
}

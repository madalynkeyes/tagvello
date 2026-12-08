import { Link } from "react-router-dom";

// Placeholder mark: a V whose right stroke carries a price tag.
// Swap for the final Illustrator logo (export as SVG into src/assets).
export function Mark({ size = 28, ink = "var(--ink)", tag = "var(--violet)", hole = "var(--canvas)" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <path d="M6.5 9 L17.5 31 L27 12" fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26.5 3.5h8.2a2 2 0 0 1 2 2v8.2l-7.6 7.6-10.2-10.2z" fill={tag} />
      <circle cx="32.2" cy="8" r="1.9" fill={hole} />
    </svg>
  );
}

export default function Logo({ to = "/", hole }) {
  return (
    <Link to={to} className="logo" aria-label="Tagvello home">
      <Mark hole={hole} />
      <span>Tagvello</span>
    </Link>
  );
}

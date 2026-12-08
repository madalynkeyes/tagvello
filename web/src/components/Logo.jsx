import { Link, useLocation } from "react-router-dom";

const TAG = "M13 5h21a3.5 3.5 0 0 1 3.5 3.5v23A3.5 3.5 0 0 1 34 35H13L3.5 20z";

// The Tagvello mark: a price tag with a rounded capital T.
export function Mark({ size = 30, tag = "var(--accent)", letter = "#fff", hole = "var(--canvas)", title }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <path d={TAG} fill={tag} />
      <circle cx="11.5" cy="20" r="2.4" fill={hole} />
      <path d="M17.5 12.5h14M24.5 12.5v16" fill="none" stroke={letter} strokeWidth="4.4" strokeLinecap="round" />
    </svg>
  );
}

export default function Logo({ to = "/", hole, light = false }) {
  const { pathname } = useLocation();
  // Already on this page: scroll back to the top instead of doing nothing.
  const onClick = (e) => {
    if (pathname === to) {
      e.preventDefault();
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    }
  };
  return (
    <Link to={to} onClick={onClick} className={`logo ${light ? "logo-light" : ""}`} aria-label="Tagvello home">
      <Mark hole={hole} />
      <span>tagvello</span>
    </Link>
  );
}

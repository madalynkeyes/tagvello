import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Logo, { Mark } from "../components/Logo";
import PriceLine from "../components/PriceLine";
import { BasketIcon, GoogleIcon, MailIcon, SearchIcon } from "../components/Icons";
import { api, apiConfigured } from "../lib/api";
import { authConfigured, finishSignIn, getSession, signIn } from "../lib/auth";
import { money } from "../lib/format";
import { sampleHistory, sampleStats, sampleStorePrices } from "../lib/sample";
import "./landing.css";

const TARGET = 11.99;
const heroHistory = sampleHistory(1);
const heroSeries = [1, 2, 3, 4, 5].map((sid) => ({
  key: sid,
  label: heroHistory.find((p) => p.store_id === sid).city,
  emphasis: sid === 2,
  points: heroHistory.filter((p) => p.store_id === sid).map((p) => ({ t: p.observed_at, price: p.price })),
}));
const storeRows = sampleStorePrices(1);
const eggStats = sampleStats(2).find((s) => s.city === "Orem");

const PENDING_KEY = "tagvello.pendingTrack";

function startTracking(navigate, krogerId) {
  if (getSession()) {
    if (krogerId) sessionStorage.setItem(PENDING_KEY, krogerId);
    navigate("/watchlist");
  } else if (authConfigured) {
    if (krogerId) sessionStorage.setItem(PENDING_KEY, krogerId);
    signIn("/watchlist");
  } else {
    navigate("/demo");
  }
}

function HeroSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [state, setState] = useState({ status: "idle", results: [], error: "" });
  const panel = useRef(null);
  const demo = !apiConfigured;

  async function run(term) {
    const query = term.trim();
    if (query.length < 2) {
      setState({ status: "error", results: [], error: "Type at least two letters, like “eggs”." });
      return;
    }
    setState({ status: "loading", results: [], error: "" });
    try {
      const results = await api.search(query, demo);
      setState({ status: "done", results: results.slice(0, 5), error: "" });
    } catch (e) {
      setState({ status: "error", results: [], error: e.message });
    }
  }

  useEffect(() => {
    const close = (e) => {
      if (e.key === "Escape") setState((s) => ({ ...s, status: "idle" }));
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  const open = state.status !== "idle";

  return (
    <div className="hero-search">
      <form
        className="searchbar"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          run(q);
        }}
      >
        <SearchIcon className="searchbar-icon" />
        <label htmlFor="hero-q" className="sr-only">Search Smith's products</label>
        <input
          id="hero-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Eggs, cheddar, Tide PODS…"
          autoComplete="off"
          aria-controls="hero-results"
          aria-expanded={open}
        />
        <button className="btn btn-primary" disabled={state.status === "loading"}>
          {state.status === "loading" ? "Searching…" : "Search Smith's"}
        </button>
      </form>
      <div className="try-row">
        <span>Try</span>
        {["eggs", "cheddar", "tide"].map((t) => (
          <button
            key={t}
            type="button"
            className="try-chip"
            onClick={() => {
              setQ(t);
              run(t);
            }}
          >
            {t}
          </button>
        ))}
      </div>

      {open && (
        <div id="hero-results" className="results" ref={panel} aria-live="polite">
          {state.status === "loading" && (
            <div className="results-loading">
              {[0, 1, 2].map((i) => (
                <div key={i} className="results-skeleton" style={{ animationDelay: `${i * 90}ms` }} />
              ))}
            </div>
          )}
          {state.status === "error" && <p className="results-msg">{state.error}</p>}
          {state.status === "done" && state.results.length === 0 && (
            <p className="results-msg">Smith's has nothing matching “{q}”. Try a simpler word, like the product type.</p>
          )}
          {state.status === "done" &&
            state.results.map((r) => {
              const onSale = r.promo_price && Number(r.promo_price) < Number(r.regular_price);
              return (
                <div className="result" key={r.kroger_product_id}>
                  <div className="thumb result-thumb">
                    {r.image_url ? <img src={r.image_url} alt="" loading="lazy" /> : <BasketIcon width={22} height={22} />}
                  </div>
                  <div className="result-name">
                    <strong>{r.name}</strong>
                    <span>{[r.brand, r.size].filter(Boolean).join(", ")}</span>
                  </div>
                  <div className="result-price num">
                    <strong>{money(r.price)}</strong>
                    {onSale && <s>{money(r.regular_price)}</s>}
                  </div>
                  <button className="btn btn-quiet btn-sm" onClick={() => startTracking(navigate, r.kroger_product_id)}>
                    Track
                  </button>
                </div>
              );
            })}
          {state.status === "done" && demo && (
            <p className="results-foot">Sample results. Live Smith's prices appear once the site is connected to the API.</p>
          )}
          {state.status === "done" && !demo && state.results.length > 0 && (
            <p className="results-foot">Today's price at a nearby Smith's. Track an item to compare every store.</p>
          )}
        </div>
      )}
    </div>
  );
}

function AlertSheet() {
  return (
    <div className="alert-sheet" role="img" aria-label="Example email: Tide PODS dropped to $10.99 at Orem Smith's, below your $11.99 target">
      <div className="alert-sheet-top">
        <span className="alert-sheet-icon"><Mark size={20} hole="#fff" /></span>
        <span className="alert-sheet-from">Tagvello</span>
        <span className="alert-sheet-time">6:02 am</span>
      </div>
      <p className="alert-sheet-subject">Tide PODS dropped to <span className="num">$10.99</span></p>
      <p className="alert-sheet-body">
        Orem Smith's is now <span className="num">$1.00</span> under your <span className="num">$11.99</span> target.
      </p>
    </div>
  );
}

export default function Landing() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [signInError, setSignInError] = useState("");
  const session = getSession();

  // Cognito sends people back to "/?code=..." after Google sign-in.
  useEffect(() => {
    const code = params.get("code");
    if (!code) return;
    finishSignIn(code)
      .then((next) => navigate(next, { replace: true }))
      .catch((e) => setSignInError(e.message));
  }, [params, navigate]);

  const maxPrice = Math.max(...storeRows.map((s) => Number(s.price)));

  return (
    <div className="landing">
      <header className="site-header">
        <Logo />
        <nav aria-label="Site" className="site-nav">
          <a href="#stores">Stores</a>
          <a href="#sales">Sales</a>
          <a href="#how">How it works</a>
          <a href="#built">How it's built</a>
        </nav>
        <div className="site-actions">
          {session ? (
            <Link className="btn btn-primary btn-sm" to="/watchlist">Your watchlist</Link>
          ) : (
            <>
              <button className="btn btn-ghost btn-sm" onClick={() => startTracking(navigate)}>Sign in</button>
              <Link className="btn btn-primary btn-sm" to="/demo">Try the demo</Link>
            </>
          )}
        </div>
      </header>

      {signInError && (
        <div className="wrap"><p className="notice notice-error" role="alert">{signInError}</p></div>
      )}

      <section className="hero" aria-labelledby="hero-title">
        <div className="wrap hero-copy">
          <h1 id="hero-title">Buy it when the price is right.</h1>
          <p className="hero-sub">
            Tagvello checks every Smith's near you each morning and emails you the moment a price drops below
            your target.
          </p>
          <HeroSearch />
        </div>

        <div className="hero-chart">
          <div className="hero-chart-legend wrap">
            <span className="legend-item legend-main">Orem Smith's</span>
            <span className="legend-item">4 other stores</span>
            <span className="legend-note">Sample prices for Tide PODS, 42 ct, over 8 weeks</span>
          </div>
          <PriceLine
            className="hero-line"
            series={heroSeries}
            target={TARGET}
            height={280}
            endLabel
            animate
            duration={2600}
            label="Sample: Tide PODS price at Orem Smith's stepping down over 8 weeks from $15.49 to $10.99, crossing the $11.99 target"
          />
          <AlertSheet />
        </div>
      </section>

      <section id="stores" className="band wrap" aria-labelledby="stores-title">
        <div className="band-head">
          <h2 id="stores-title">One alert watches every store.</h2>
          <p>
            The same box of Tide can cost four dollars more two exits up I-15. Tagvello records each Smith's
            separately and tells you which one to drive to.
          </p>
        </div>
        <div className="tray">
          <div className="tray-head">
            <h3>Tide PODS, 42 ct, this morning</h3>
            <span className="pill pill-watch">Sample prices</span>
          </div>
          <ol className="sheet store-bars">
            {storeRows.map((s, i) => (
              <li key={s.store_id} className={i === 0 ? "is-best" : ""}>
                <span className="store-bars-name">{s.city} Smith's</span>
                <span className="store-bars-track" aria-hidden="true">
                  <span style={{ width: `${(Number(s.price) / maxPrice) * 100}%` }} />
                </span>
                <span className="store-bars-price num">{money(s.price)}</span>
                <span className="store-bars-tag">{i === 0 ? <span className="pill pill-good">Lowest</span> : null}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="sales" className="band wrap" aria-labelledby="sales-title">
        <div className="band-head">
          <h2 id="sales-title">Is that sale actually a sale?</h2>
          <p>
            Stores advertise the discount. Tagvello keeps the regular price and the sale price apart, then
            compares today's price with everything it has recorded.
          </p>
        </div>
        <div className="sale-pair">
          <figure className="shelf-tag" aria-label="What the shelf says">
            <figcaption>What the shelf says</figcaption>
            <div className="shelf-tag-card">
              <span className="shelf-tag-flag">Sale</span>
              <strong className="num">$3.49</strong>
              <span className="num">Reg. $4.29</span>
              <span>Large white eggs, 18 ct</span>
            </div>
          </figure>
          <figure className="verdict" aria-label="What the history says">
            <figcaption>What the history says</figcaption>
            <div className="verdict-card sheet">
              <p className="verdict-line">
                <span className="num">{Math.abs(Number(eggStats.pct_vs_avg))}%</span> below its 8-week average,
                and the lowest price recorded at Orem.
              </p>
              <div className="range" aria-hidden="true">
                <div className="range-track" />
                <span className="range-mark range-low" style={{ left: "0%" }} />
                <span className="range-mark range-avg" style={{ left: `${((eggStats.avg_30d - eggStats.low_30d) / (eggStats.high_30d - eggStats.low_30d)) * 100}%` }} />
                <span className="range-now" style={{ left: "0%" }} />
              </div>
              <dl className="range-labels num">
                <div><dt>Low</dt><dd>{money(eggStats.low_30d)}</dd></div>
                <div><dt>Average</dt><dd>{money(eggStats.avg_30d)}</dd></div>
                <div><dt>High</dt><dd>{money(eggStats.high_30d)}</dd></div>
              </dl>
              <p className="verdict-call"><span className="pill pill-good"><span className="pill-dot" />Good time to buy</span></p>
            </div>
          </figure>
        </div>
      </section>

      <section id="how" className="how wrap" aria-labelledby="how-title">
        <h2 id="how-title" className="sr-only">How it works</h2>
        <ol className="how-list">
          <li>
            <h3>Find it once.</h3>
            <p>Search Smith's products and save the ones you buy. Sign in with Google, no password to make.</p>
          </li>
          <li>
            <h3>Track it automatically.</h3>
            <p>Every morning a background job records the price at each nearby store, even when the site is closed.</p>
          </li>
          <li>
            <h3>Buy it when the price is right.</h3>
            <p>Set a target. When any store reaches it, you get one email, not a daily stream of them.</p>
          </li>
        </ol>
      </section>

      <section id="built" className="band wrap" aria-labelledby="built-title">
        <div className="band-head">
          <h2 id="built-title">Real prices, from the store to your inbox.</h2>
          <p>
            A final project for BYU C S 452, Database Modeling Concepts. Every number on a product page is
            computed in SQL from recorded prices.
          </p>
        </div>
        <div className="flow" role="list">
          {[
            ["Kroger Public API", "Store-by-store prices"],
            ["Daily worker", "AWS Lambda, 6:00 am"],
            ["PostgreSQL", "Amazon RDS, full price history"],
            ["FastAPI", "Lambda behind API Gateway"],
            ["This site", "React, Google sign-in via Cognito"],
          ].map(([t, d]) => (
            <div className="flow-node" role="listitem" key={t}>
              <strong>{t}</strong>
              <span>{d}</span>
            </div>
          ))}
        </div>
        <p className="flow-note">
          <MailIcon width={16} height={16} /> Price-drop emails go out through Amazon SES and link back to the product's page.
        </p>
      </section>

      <section className="close wrap" aria-labelledby="close-title">
        <h2 id="close-title">Start with one thing you buy every week.</h2>
        <div className="close-actions">
          <button className="btn btn-primary btn-lg" onClick={() => startTracking(navigate)}>
            <GoogleIcon /> Sign in with Google
          </button>
          <Link className="btn btn-quiet btn-lg" to="/demo">Try the demo</Link>
        </div>
      </section>

      <footer className="site-footer wrap">
        <Logo />
        <p>
          Built by Madalyn Keyes for BYU C S 452.{" "}
          <a href="https://github.com/madalynkeyes/tagvello">Source on GitHub</a>
        </p>
        <p className="site-footer-note">Prices come from the Kroger Public API. Tagvello isn't affiliated with Kroger or Smith's.</p>
      </footer>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Logo, { Mark } from "../components/Logo";
import Photo from "../components/Photo";
import PriceLine from "../components/PriceLine";
import { GoogleIcon, MailIcon, SearchIcon } from "../components/Icons";
import { api, apiConfigured } from "../lib/api";
import { authConfigured, finishSignIn, getSession, signIn } from "../lib/auth";
import { money } from "../lib/format";
import { sampleHistory, sampleProducts, sampleStats, sampleStorePrices, sampleWatchlist } from "../lib/sample";
import "./landing.css";

const PENDING_KEY = "tagvello.pendingTrack";
const hero = sampleProducts[0];
const heroStores = sampleStorePrices(1);
const heroHistory = sampleHistory(1);
const heroLine = [{
  key: 1,
  emphasis: true,
  points: heroHistory.filter((p) => p.city === heroStores[0].city).map((p) => ({ t: p.observed_at, price: p.price })),
}];
const phoneItems = sampleWatchlist().slice(0, 4);
const jamStats = sampleStats(2).find((s) => s.is_lowest_30d) || sampleStats(2)[0];

function startTracking(navigate, krogerId) {
  if (krogerId) sessionStorage.setItem(PENDING_KEY, krogerId);
  if (getSession()) navigate("/dashboard");
  else if (authConfigured) signIn("/dashboard");
  else navigate("/demo");
}

function Phone() {
  return (
    <div className="phone" aria-hidden="true">
      <div className="phone-screen">
        <div className="phone-notch" />
        <div className="phone-push">
          <Mark size={22} hole="#fff" />
          <div>
            <strong>Bacon dropped to {money(heroStores[0].price)}</strong>
            <span>{heroStores[0].city} Smith's, under your {money(hero.target)} target</span>
          </div>
        </div>
        <p className="phone-hello">Good morning</p>
        <div className="phone-total">
          <span>Under your targets today</span>
          <strong className="num">4 items</strong>
        </div>
        <ul className="phone-list">
          {phoneItems.map((it) => (
            <li key={it.product_id}>
              <Photo src={it.image_url} tint={sampleProducts.find((p) => p.product_id === it.product_id).tint} className="phone-thumb" iconSize={16} />
              <span className="phone-name">{it.name.replace("Kroger ", "")}</span>
              <span className="num phone-price">{money(it.best_price)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function LiveSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [state, setState] = useState({ status: "idle", results: [], error: "" });
  const demo = !apiConfigured;

  async function run(term) {
    const query = term.trim();
    if (query.length < 2) {
      setState({ status: "error", results: [], error: "Type at least two letters, like “bacon”." });
      return;
    }
    setState({ status: "loading", results: [], error: "" });
    try {
      setState({ status: "done", results: (await api.search(query, demo)).slice(0, 4), error: "" });
    } catch (e) {
      setState({ status: "error", results: [], error: e.message });
    }
  }

  return (
    <div className="live-search">
      <form
        className="searchbar"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          run(q);
        }}
      >
        <SearchIcon className="searchbar-icon" />
        <label htmlFor="live-q" className="sr-only">Search Smith's products</label>
        <input id="live-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Smith's: bacon, jam, crackers…" autoComplete="off" />
        <button className="btn btn-primary" disabled={state.status === "loading"}>
          {state.status === "loading" ? "Searching…" : "Search"}
        </button>
      </form>
      <div aria-live="polite">
        {state.status === "error" && <p className="results-msg">{state.error}</p>}
        {state.status === "done" && state.results.length === 0 && (
          <p className="results-msg">Smith's has nothing matching “{q}”. Try the product type, like “chips”.</p>
        )}
        {state.status === "done" && state.results.length > 0 && (
          <div className="live-results">
            {state.results.map((r) => (
              <div className="live-result" key={r.kroger_product_id}>
                <Photo src={r.image_url} className="live-result-photo" />
                <strong>{r.name}</strong>
                <span className="live-result-meta">{[r.size, money(r.price)].filter(Boolean).join(", ")}</span>
                <button className="btn btn-quiet btn-sm" onClick={() => startTracking(navigate, r.kroger_product_id)}>Track this</button>
              </div>
            ))}
          </div>
        )}
        {state.status === "done" && demo && <p className="results-foot">Sample results. Live prices appear once the site is connected to the API.</p>}
      </div>
    </div>
  );
}

export default function Landing() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [signInError, setSignInError] = useState("");
  const session = getSession();

  useEffect(() => {
    const code = params.get("code");
    if (!code) return;
    finishSignIn(code)
      .then((next) => navigate(next, { replace: true }))
      .catch((e) => setSignInError(e.message));
  }, [params, navigate]);

  const maxPrice = Math.max(...heroStores.map((s) => Number(s.price)));

  return (
    <div className="landing">
      <div className="hero-frame">
        <header className="site-header">
          <Logo hole="var(--panel)" />
          <nav aria-label="Site" className="site-nav">
            <a href="#products">Products</a>
            <a href="#stores">Stores</a>
            <a href="#sales">Sales</a>
            <a href="#built">How it's built</a>
          </nav>
          {session ? (
            <Link className="btn btn-primary btn-sm" to="/dashboard">Your dashboard</Link>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={() => startTracking(navigate)}>Sign in</button>
          )}
        </header>

        {signInError && <p className="notice notice-error hero-error" role="alert">{signInError}</p>}

        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">Buy it when the price is <span>right.</span></h1>
            <p className="hero-sub">
              Tagvello tracks the groceries you buy at every Smith's near you, checks prices each morning, and
              emails you the moment one drops below your target.
            </p>
            <div className="hero-actions">
              <button className="btn btn-accent btn-lg" onClick={() => startTracking(navigate)}>
                <span className="google-chip"><GoogleIcon width={14} height={14} /></span>
                Sign in with Google
              </button>
              <Link className="btn btn-white btn-lg" to="/demo">Try the demo</Link>
            </div>
            <p className="hero-note">Free. No password to make.</p>
          </div>

          <div className="hero-stage">
            <Phone />
            <div className="float-card float-chart" aria-hidden="true">
              <div className="float-head">
                <Photo src={hero.image_url} tint={hero.tint} className="float-photo" iconSize={14} />
                <div>
                  <strong>Thick cut bacon</strong>
                  <span>{heroStores[0].city} Smith's, 8 weeks</span>
                </div>
              </div>
              <PriceLine series={heroLine} target={hero.target} height={110} showAxis={false} animate duration={1800} label="" />
            </div>
            <div className="float-card float-stores" aria-hidden="true">
              <span className="float-label">Same bacon, today</span>
              {heroStores.slice(0, 3).map((s, i) => (
                <div key={s.store_id} className={i === 0 ? "is-best" : ""}>
                  <span>{s.city}</span>
                  <span className="num">{money(s.price)}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      <section id="products" className="fan-section" aria-labelledby="fan-title">
        <h2 id="fan-title">Track the groceries you buy every week.</h2>
        <p className="section-sub">Save an item once. Tagvello records its price at each nearby store every morning, so you can see what it really costs.</p>
        <div className="fan" role="list">
          {sampleProducts.map((p, i) => {
            const best = sampleStorePrices(p.product_id)[0];
            const off = i - (sampleProducts.length - 1) / 2;
            return (
              <div
                key={p.product_id}
                role="listitem"
                className="fan-card"
                style={{ "--rot": `${off * 4.5}deg`, "--lift": `${Math.abs(off) * 14}px`, "--z": 10 - Math.round(Math.abs(off)) }}
              >
                <Photo src={p.image_url} alt={p.name} tint={p.tint} className="fan-photo" iconSize={40} />
                <div className="fan-tag">
                  <strong className="num">{money(best.price)}</strong>
                  <span>{p.name.replace("Kroger ", "")}</span>
                </div>
              </div>
            );
          })}
          <span className="fan-chip fan-chip-a">{heroStores[0].city}: lowest today</span>
          <span className="fan-chip fan-chip-b">Lowest in 30 days</span>
        </div>
        <LiveSearch />
      </section>

      <section id="stores" className="band wrap" aria-labelledby="stores-title">
        <div className="band-head">
          <h2 id="stores-title">One alert watches every store.</h2>
          <p>The same package can cost a dollar more two exits up I-15. Tagvello records each Smith's separately and tells you which one to drive to.</p>
        </div>
        <div className="card store-card">
          <div className="store-card-product">
            <Photo src={hero.image_url} tint={hero.tint} className="store-card-photo" iconSize={44} />
            <div>
              <strong>Thick cut bacon, 24 oz</strong>
              <span>This morning's prices</span>
              <span className="pill pill-info">Sample prices</span>
            </div>
          </div>
          <ol className="store-bars">
            {heroStores.map((s, i) => (
              <li key={s.store_id} className={i === 0 ? "is-best" : ""}>
                <span className="store-bars-name">{s.city} Smith's</span>
                <span className="store-bars-track" aria-hidden="true">
                  <span style={{ width: `${(Number(s.price) / maxPrice) * 100}%` }} />
                </span>
                <span className="store-bars-price num">{money(s.price)}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="sales" className="band wrap" aria-labelledby="sales-title">
        <div className="band-head">
          <h2 id="sales-title">Is that sale actually a sale?</h2>
          <p>Stores advertise the discount. Tagvello keeps the regular price and the sale price apart, then compares today's price with everything it has recorded.</p>
        </div>
        <div className="sale-pair">
          <figure className="card shelf-tag">
            <figcaption>What the shelf says</figcaption>
            <Photo src={sampleProducts[1].image_url} tint={sampleProducts[1].tint} className="shelf-photo" iconSize={40} />
            <div className="shelf-tag-card">
              <span className="shelf-tag-flag">Sale</span>
              <strong className="num">{money(jamStats.price)}</strong>
              <span className="num">Reg. {money(sampleProducts[1].regular)}. Raspberry jam, 18 oz</span>
            </div>
          </figure>
          <figure className="card verdict-card">
            <figcaption>What the history says</figcaption>
            <p className="verdict-line">
              <span className="num">{Math.abs(Number(jamStats.pct_vs_avg)).toFixed(0)}%</span> below its 8-week average at{" "}
              {jamStats.city} Smith's, and the lowest price recorded there.
            </p>
            <div className="range" aria-hidden="true">
              <div className="range-track" />
              <span className="range-mark" style={{ left: `${((jamStats.avg_30d - jamStats.low_30d) / (jamStats.high_30d - jamStats.low_30d)) * 100}%` }} />
              <span className="range-now" style={{ left: "0%" }} />
            </div>
            <dl className="range-labels num">
              <div><dt>Low</dt><dd>{money(jamStats.low_30d)}</dd></div>
              <div><dt>Average</dt><dd>{money(jamStats.avg_30d)}</dd></div>
              <div><dt>High</dt><dd>{money(jamStats.high_30d)}</dd></div>
            </dl>
            <span className="pill pill-good"><span className="pill-dot" />Good time to buy</span>
          </figure>
        </div>
      </section>

      <section className="facts wrap" aria-labelledby="facts-title">
        <h2 id="facts-title" className="sr-only">How it works</h2>
        <div className="facts-panel">
          <div className="fact">
            <strong>Find it once.</strong>
            <p>Search Smith's and save the things you buy. Sign in with Google, no password to make.</p>
          </div>
          <div className="fact">
            <strong>Track it automatically.</strong>
            <p>At 6:00 every morning, a background job records the price at each nearby store, even when the site is closed.</p>
          </div>
          <div className="fact fact-accent">
            <strong>Buy it when the price is right.</strong>
            <p>Set a target. When any store reaches it, you get one email, not a daily stream of them.</p>
          </div>
        </div>
      </section>

      <section id="built" className="band wrap" aria-labelledby="built-title">
        <div className="band-head">
          <h2 id="built-title">Real prices, from the store to your inbox.</h2>
          <p>A final project for BYU C S 452, Database Modeling Concepts. Every number on a product page is computed in SQL from recorded prices.</p>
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
        <p className="flow-note"><MailIcon width={16} height={16} /> Price-drop emails go out through Amazon SES and link back to the product's page.</p>
      </section>

      <section className="close wrap" aria-labelledby="close-title">
        <div className="close-panel">
          <Mark size={56} hole="var(--ink)" />
          <h2 id="close-title">Start with one thing you buy every week.</h2>
          <div className="close-actions">
            <button className="btn btn-accent btn-lg" onClick={() => startTracking(navigate)}>
              <span className="google-chip"><GoogleIcon width={14} height={14} /></span>
              Sign in with Google
            </button>
            <Link className="btn btn-white btn-lg" to="/demo">Try the demo</Link>
          </div>
        </div>
      </section>

      <footer className="site-footer wrap">
        <Logo />
        <p>Built by Madalyn Keyes for BYU C S 452. <a href="https://github.com/madalynkeyes/tagvello">Source on GitHub</a></p>
        <p className="site-footer-note">Prices and product photos come from the Kroger Public API. Tagvello isn't affiliated with Kroger or Smith's.</p>
      </footer>
    </div>
  );
}

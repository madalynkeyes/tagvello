import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import Logo from "./Logo";
import { SearchIcon } from "./Icons";
import { getSession, signOut } from "../lib/auth";
import "../pages/app.css";

export function useDemo() {
  return useLocation().pathname.startsWith("/demo");
}

export function useBase() {
  return useDemo() ? "/demo" : "";
}

function initials(name = "") {
  const parts = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return (parts[0]?.[0] || "T").toUpperCase() + (parts[1]?.[0] || "").toUpperCase();
}

export default function AppShell() {
  const demo = useDemo();
  const base = demo ? "/demo" : "";
  const home = demo ? "/demo" : "/dashboard";
  const session = getSession();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(false);

  return (
    <div className="app">
      <header className="app-header">
        <Logo to="/" />
        <nav aria-label="App" className="app-nav">
          <NavLink to={home} end>Dashboard</NavLink>
          <NavLink to={`${base}/list`}>Shopping list</NavLink>
          <NavLink to={`${base}/alerts`}>Price alerts</NavLink>
        </nav>
        <form
          className="app-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim().length < 2) return;
            navigate(`${home}?q=${encodeURIComponent(q.trim())}`);
            setQ("");
          }}
        >
          <label htmlFor="app-q" className="sr-only">Search Smith's to add a product</label>
          <input id="app-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add a product: search Smith's" autoComplete="off" />
          <button aria-label="Search" className="app-search-btn"><SearchIcon width={17} height={17} /></button>
        </form>
        <div className="app-user">
          {demo ? (
            <>
              <span className="pill pill-info demo-pill">Demo, sample prices</span>
              <NavLink to="/demo/profile" className="avatar" aria-label="Profile">DS</NavLink>
            </>
          ) : (
            <div className="avatar-wrap">
              <button className="avatar" aria-label="Account menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
                {initials(session?.name || session?.email)}
              </button>
              {menu && (
                <div className="avatar-menu">
                  <span className="muted">{session?.email}</span>
                  <NavLink to="/profile" className="btn btn-quiet btn-sm" onClick={() => setMenu(false)}>Your profile</NavLink>
                  <button className="btn btn-ghost btn-sm" onClick={signOut}>Sign out</button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}

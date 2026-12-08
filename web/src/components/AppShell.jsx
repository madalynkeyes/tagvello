import { NavLink, Outlet, useLocation } from "react-router-dom";
import Logo from "./Logo";
import { authConfigured, getSession, signIn, signOut } from "../lib/auth";
import "../pages/app.css";

export function useDemo() {
  return useLocation().pathname.startsWith("/demo");
}

export function useBase() {
  return useDemo() ? "/demo" : "";
}

export default function AppShell() {
  const demo = useDemo();
  const base = demo ? "/demo" : "";
  const session = getSession();

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-header-inner">
          <Logo to="/" />
          <nav aria-label="App" className="app-nav">
            <NavLink to={demo ? "/demo" : "/watchlist"} end>Watchlist</NavLink>
            <NavLink to={`${base}/alerts`}>Price alerts</NavLink>
          </nav>
          <div className="app-user">
            {demo ? (
              <>
                <span className="pill pill-target">Demo, sample prices</span>
                {authConfigured && (
                  <button className="btn btn-primary btn-sm" onClick={() => signIn("/watchlist")}>Sign in to track yours</button>
                )}
              </>
            ) : (
              <>
                {session && <span className="app-email">{session.email}</span>}
                <button className="btn btn-ghost btn-sm" onClick={signOut}>Sign out</button>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}

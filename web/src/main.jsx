import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import "@fontsource-variable/geist";
import "./styles.css";
import Landing from "./pages/Landing";
import AppShell from "./components/AppShell";
import Watchlist from "./pages/Watchlist";
import Product from "./pages/Product";
import Alerts from "./pages/Alerts";
import { authConfigured, getSession, signIn } from "./lib/auth";

// Signed-in pages: send visitors to Google sign-in, or to the demo when sign-in isn't set up.
function RequireSession({ children }) {
  const { pathname } = useLocation();
  if (getSession()) return children;
  if (!authConfigured) return <Navigate to="/demo" replace />;
  signIn(pathname);
  return null;
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route element={<RequireSession><AppShell /></RequireSession>}>
          <Route path="/watchlist" element={<Watchlist />} />
          <Route path="/product/:id" element={<Product />} />
          <Route path="/alerts" element={<Alerts />} />
        </Route>
        <Route path="/demo" element={<AppShell />}>
          <Route index element={<Watchlist />} />
          <Route path="product/:id" element={<Product />} />
          <Route path="alerts" element={<Alerts />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>
);

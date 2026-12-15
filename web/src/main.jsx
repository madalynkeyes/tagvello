import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import "@fontsource-variable/geist";
import "./styles.css";
import Landing from "./pages/Landing";
import AppShell from "./components/AppShell";
import Dashboard from "./pages/Dashboard";
import Product from "./pages/Product";
import Find from "./pages/Find";
import Alerts from "./pages/Alerts";
import ShoppingList from "./pages/ShoppingList";
import Profile from "./pages/Profile";
import { authConfigured, getSession, signIn } from "./lib/auth";

// Signed-in pages: send visitors to Google sign-in, or to the demo when sign-in isn't set up.
function RequireSession({ children }) {
  const { pathname } = useLocation();
  if (getSession()) return children;
  if (!authConfigured) return <Navigate to="/demo" replace />;
  signIn(pathname);
  return null;
}

// New page: start at the top (in-page #anchors are left alone).
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route element={<RequireSession><AppShell /></RequireSession>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/watchlist" element={<Navigate to="/dashboard" replace />} />
          <Route path="/product/:id" element={<Product />} />
          <Route path="/find" element={<Find />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/list" element={<ShoppingList />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
        <Route path="/demo" element={<AppShell />}>
          <Route index element={<Dashboard />} />
          <Route path="product/:id" element={<Product />} />
          <Route path="find" element={<Find />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="list" element={<ShoppingList />} />
          <Route path="profile" element={<Profile />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>
);

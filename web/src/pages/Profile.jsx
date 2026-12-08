import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDemo } from "../components/AppShell";
import { GoogleIcon, MailIcon, TrashIcon } from "../components/Icons";
import { api } from "../lib/api";
import { getSession, signOut } from "../lib/auth";
import useLoad from "../lib/useLoad";

function initials(name = "") {
  const parts = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return (parts[0]?.[0] || "T").toUpperCase() + (parts[1]?.[0] || "").toUpperCase();
}

function Switch({ on, onChange, busy, label, id }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`switch ${on ? "is-on" : ""}`}
      onClick={() => onChange(!on)}
      disabled={busy}
    >
      <span className="switch-knob" />
    </button>
  );
}

function DeleteDialog({ open, onClose, onConfirm, busy, error }) {
  const ref = useRef(null);
  const [text, setText] = useState("");
  const [hint, setHint] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setText("");
      setHint("");
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className="confirm" onClose={onClose} aria-labelledby="del-title">
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() !== "DELETE") {
            setHint("Type DELETE in capital letters to confirm.");
            return;
          }
          onConfirm();
        }}
      >
        <span className="confirm-icon"><TrashIcon width={22} height={22} /></span>
        <h2 id="del-title">Delete your account?</h2>
        <p>
          This permanently removes your watchlist, price alerts and email settings. Price history that Tagvello
          recorded for stores isn't tied to you and stays. This can't be undone.
        </p>
        <label htmlFor="del-confirm">Type DELETE to confirm</label>
        <input
          id="del-confirm"
          className="input"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setHint("");
          }}
          autoComplete="off"
          aria-invalid={Boolean(hint)}
          aria-describedby={hint || error ? "del-hint" : undefined}
        />
        {(hint || error) && <p id="del-hint" className="field-error" role="alert">{hint || error}</p>}
        <div className="confirm-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose}>Keep my account</button>
          <button type="submit" className="btn btn-danger" disabled={busy}>{busy ? "Deleting…" : "Delete account"}</button>
        </div>
      </form>
    </dialog>
  );
}

export default function Profile() {
  const demo = useDemo();
  const navigate = useNavigate();
  const session = getSession();
  const me = useLoad(() => api.me(demo), [demo]);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const [exporting, setExporting] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const d = me.data;
  const name = session?.name || (demo ? "Demo shopper" : d?.email) || "";
  const email = session?.email || d?.email;
  const since = d?.created_at ? new Date(d.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "";

  async function setEmails(next) {
    setSaving(true);
    setNote("");
    me.setData((x) => ({ ...x, emails_enabled: next }));
    try {
      await api.saveSettings({ emails_enabled: next }, demo);
      setNote(next ? "Price-drop emails are back on." : "All emails paused. Your targets are kept.");
    } catch (e) {
      me.setData((x) => ({ ...x, emails_enabled: !next }));
      setNote(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function exportCsv() {
    setExporting(true);
    try {
      const csv = await api.exportCsv(demo);
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `tagvello-price-history-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setNote(e.message);
    } finally {
      setExporting(false);
    }
  }

  async function deleteAccount() {
    setDeleting(true);
    setDeleteError("");
    try {
      await api.deleteAccount(demo);
      if (demo) navigate("/");
      else signOut();
    } catch (e) {
      setDeleteError(e.message);
      setDeleting(false);
    }
  }

  return (
    <div className="dash profile">
      <div className="dash-title">
        <h1>Your profile</h1>
      </div>

      {me.status === "error" && (
        <div className="notice notice-error" role="alert">
          {me.error}
          <button className="btn btn-sm btn-ghost" onClick={me.reload}>Try again</button>
        </div>
      )}

      <div className="profile-grid">
        <section className="panel account" aria-labelledby="account-title">
          <h2 id="account-title" className="sr-only">Account</h2>
          <div className="account-head">
            <span className="account-avatar" aria-hidden="true">{initials(name || email)}</span>
            <div>
              <strong className="account-name">{name || "Your account"}</strong>
              <span className="muted">{email}</span>
            </div>
          </div>
          <p className="account-provider"><GoogleIcon width={16} height={16} /> Signed in with Google{since && `, member since ${since}`}</p>
          <dl className="account-stats">
            <div><dt>Items tracked</dt><dd className="num">{d?.items_tracked ?? "—"}</dd></div>
            <div><dt>Alerts on</dt><dd className="num">{d?.alerts_on ?? "—"}</dd></div>
            <div><dt>Emails sent</dt><dd className="num">{d?.emails_sent ?? "—"}</dd></div>
          </dl>
          <button className="btn btn-primary" onClick={demo ? () => navigate("/") : signOut}>Sign out</button>
        </section>

        <div className="profile-side">
          <section className="panel setting" aria-labelledby="emails-title">
            <span className="setting-icon"><MailIcon width={20} height={20} /></span>
            <div className="setting-text">
              <h2 id="emails-title">Price-drop emails</h2>
              <p className="muted">
                {d?.emails_enabled === false
                  ? "Paused. You won't get any emails, and your targets and alerts are kept for when you turn this back on."
                  : `On. Emails go to ${email || "your Google email"} when any Smith's reaches one of your targets.`}
              </p>
            </div>
            <Switch id="emails-switch" on={d?.emails_enabled !== false} busy={saving || me.status === "loading"} onChange={setEmails} label="Price-drop emails" />
          </section>
          {note && <p className="profile-note" role="status">{note}</p>}

          <section className="panel setting" aria-labelledby="export-title">
            <div className="setting-text">
              <h2 id="export-title">Your data</h2>
              <p className="muted">Download your watchlist with every price Tagvello has recorded for it, as a CSV you can open in Excel or Google Sheets.</p>
            </div>
            <button className="btn btn-quiet" onClick={exportCsv} disabled={exporting}>{exporting ? "Preparing…" : "Export CSV"}</button>
          </section>

          <section className="panel setting danger" aria-labelledby="danger-title">
            <div className="setting-text">
              <h2 id="danger-title">Delete account</h2>
              <p className="muted">Remove your watchlist, alerts and settings for good.</p>
            </div>
            <button className="btn btn-danger-quiet" onClick={() => setAskDelete(true)}>Delete account</button>
          </section>
        </div>
      </div>

      <DeleteDialog open={askDelete} onClose={() => setAskDelete(false)} onConfirm={deleteAccount} busy={deleting} error={deleteError} />
    </div>
  );
}

import { useState } from "react";
import { CheckIcon } from "./Icons";
import { api } from "../lib/api";

// After Track: offer to set a target right away, so it isn't forgotten. Skip is fine.
export default function TargetPrompt({ item, demo, onDone }) {
  const [value, setValue] = useState("");
  const [state, setState] = useState({ status: "idle", error: "" });
  const suggested = item.best ? (Number(item.best) * 0.9).toFixed(2) : "";

  async function save(e) {
    e.preventDefault();
    const n = Number(value || suggested);
    if (!n || Number.isNaN(n) || n <= 0) {
      setState({ status: "error", error: "Enter a price above $0." });
      return;
    }
    setState({ status: "saving", error: "" });
    try {
      await api.setAlert(item.productId, n, demo);
      onDone(n);
    } catch (err) {
      setState({ status: "error", error: err.message });
    }
  }

  return (
    <form className="target-prompt" onSubmit={save} noValidate>
      <span className="target-prompt-added"><CheckIcon width={14} height={14} /> Tracking</span>
      <label htmlFor={`tp-${item.productId}`}>Email me when it drops to</label>
      <div className="money-input money-input-sm">
        <span aria-hidden="true">$</span>
        <input
          id={`tp-${item.productId}`}
          inputMode="decimal"
          autoFocus
          value={value}
          placeholder={suggested || "3.49"}
          onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, ""))}
          aria-invalid={state.status === "error"}
        />
      </div>
      {state.error && <p className="field-error" role="alert">{state.error}</p>}
      <div className="target-prompt-actions">
        <button className="btn btn-accent btn-sm" disabled={state.status === "saving"}>
          {state.status === "saving" ? "Saving…" : "Set target"}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDone(null)} disabled={state.status === "saving"}>
          Skip
        </button>
      </div>
    </form>
  );
}

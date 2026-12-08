import { BellFilledIcon, BellIcon } from "./Icons";

// Email notifications for one alert: green box + filled bell = on,
// gray box + outline bell = off. Hover or focus shows what a click does.
export default function NotifyToggle({ on, onToggle, busy = false, label = "" }) {
  const action = on ? "Turn off email notifications" : "Turn on email notifications";
  return (
    <button
      type="button"
      className={`notify ${on ? "is-on" : ""}`}
      aria-pressed={on}
      aria-label={`${action}${label ? ` for ${label}` : ""}`}
      onClick={onToggle}
      disabled={busy}
    >
      {on ? <BellFilledIcon width={17} height={17} /> : <BellIcon width={17} height={17} />}
      <span className="notify-tip" aria-hidden="true">
        {on ? "Notifications on. Click to turn off" : "Notifications off. Click to turn on"}
      </span>
    </button>
  );
}

const base = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

export const SearchIcon = (p) => (
  <svg {...base} {...p}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
);
export const BellIcon = (p) => (
  <svg {...base} {...p}><path d="M6 15.5V11a6 6 0 0 1 12 0v4.5l1.5 2H4.5z" /><path d="M10 20.5h4" /></svg>
);
export const BellFilledIcon = (p) => (
  <svg {...base} {...p}><path d="M6 15.5V11a6 6 0 0 1 12 0v4.5l1.5 2H4.5z" fill="currentColor" /><path d="M10 20.5h4" /></svg>
);
export const StoreIcon = (p) => (
  <svg {...base} {...p}><path d="M4 9.5 5.5 4h13L20 9.5" /><path d="M4 9.5h16a0 0 0 0 1 0 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-6 0" /><path d="M5.5 12v8h13v-8" /><path d="M10 20v-4.5h4V20" /></svg>
);
export const ArrowLeft = (p) => (
  <svg {...base} {...p}><path d="M19 12H5" /><path d="m11 6-6 6 6 6" /></svg>
);
export const PlusIcon = (p) => (
  <svg {...base} {...p}><path d="M12 5v14M5 12h14" /></svg>
);
export const CheckIcon = (p) => (
  <svg {...base} {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
export const TrashIcon = (p) => (
  <svg {...base} {...p}><path d="M4.5 7h15" /><path d="M9.5 7V4.5h5V7" /><path d="M6.5 7l1 13h9l1-13" /></svg>
);
export const MailIcon = (p) => (
  <svg {...base} {...p}><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m4.5 7 7.5 6 7.5-6" /></svg>
);
export const BasketIcon = (p) => (
  <svg {...base} {...p}><path d="M3.5 10h17l-1.8 9H5.3z" /><path d="m8 10 3-6M16 10l-3-6" /><path d="M9.5 13.5v3M14.5 13.5v3" /></svg>
);
export const ExternalIcon = (p) => (
  <svg {...base} {...p}><path d="M14 4.5h5.5V10" /><path d="M19.5 4.5 11 13" /><path d="M18 14v5.5H4.5V6H10" /></svg>
);
export const GoogleIcon = (p) => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" {...p}>
    <path fill="#4285F4" d="M22.5 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.9a5.05 5.05 0 0 1-2.19 3.31v2.76h3.54c2.08-1.92 3.25-4.74 3.25-8.08z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.54-2.76c-.98.66-2.24 1.06-3.74 1.06-2.87 0-5.3-1.94-6.17-4.55H2.18v2.84A11 11 0 0 0 12 23z" />
    <path fill="#FBBC05" d="M5.83 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.95 10.95 0 0 0 12 1 11 11 0 0 0 2.18 7.07l3.65 2.84C6.7 7.31 9.13 5.38 12 5.38z" />
  </svg>
);

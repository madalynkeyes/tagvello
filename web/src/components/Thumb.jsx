import { BasketIcon } from "./Icons";

export default function Thumb({ src, size = 56, className = "" }) {
  return (
    <div className={`thumb ${className}`} style={{ width: size, height: size }}>
      {src ? <img src={src} alt="" loading="lazy" /> : <BasketIcon width={Math.round(size * 0.4)} height={Math.round(size * 0.4)} />}
    </div>
  );
}

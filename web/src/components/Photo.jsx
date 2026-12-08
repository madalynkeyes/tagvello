import { useState } from "react";
import { BasketIcon } from "./Icons";

// A product photo on a soft tile. Falls back to an icon when the image is
// missing or the store's image server doesn't answer.
export default function Photo({ src, alt = "", tint, className = "", style, iconSize = 28 }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`photo ${className}`} style={{ "--photo-bg": tint, ...style }}>
      {src && !failed ? (
        <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <BasketIcon className="photo-fallback" width={iconSize} height={iconSize} />
      )}
    </div>
  );
}

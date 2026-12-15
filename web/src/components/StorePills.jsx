import { money, storeName, storeParts } from "../lib/format";

// One box per store, cheapest first. Stores without a price stay visible: as a link to the
// store's own page when there is one, otherwise as a disabled box.
export default function StorePills({ stores, selected, onSelect, labelId }) {
  return (
    <div className="store-pills" role="radiogroup" aria-labelledby={labelId}>
      {stores.map((s, i) => {
        const { place, brand } = storeParts(s);
        const noPrice = s.price == null;
        if (noPrice && s.url) {
          // No price Tagvello can trust (e.g. an outside seller has the Walmart listing),
          // but the store's own page shows one: link to it instead of a dead box.
          return (
            <a
              key={s.store_id}
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className="store-pill store-pill-out"
              aria-label={`See today's price at ${storeName(s)} (opens ${storeName(s)})`}
            >
              <span className="store-pill-place">{place}</span>
              <span className="store-pill-brand">{brand}</span>
              <span className="store-pill-price">
                <span className="store-pill-see">See price<span aria-hidden="true"> ↗</span></span>
              </span>
            </a>
          );
        }
        return (
          <button
            key={s.store_id}
            role="radio"
            aria-checked={s.store_id === selected}
            aria-label={noPrice ? `${storeName(s)}, no price yet` : `${storeName(s)}, ${money(s.price)}`}
            className="store-pill"
            disabled={noPrice}
            onClick={() => onSelect(s.store_id)}
          >
            <span className="store-pill-place">{place}</span>
            <span className="store-pill-brand">{brand}</span>
            <span className="store-pill-price">
              {noPrice ? (
                <span className="store-pill-none">No price</span>
              ) : (
                <>
                  <span className="num">{money(s.price)}</span>
                  {i === 0 && <span className="store-pill-best">Lowest</span>}
                </>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

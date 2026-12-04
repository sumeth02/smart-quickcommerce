export default function ProductGrid({ products, cart, onChange }) {
  if (products.length === 0) {
    return <div className="empty-state"><p>No products match your search.</p></div>;
  }
  return (
    <section className="grid">
      {products.map((p) => {
        const qty = cart[p.id] ?? 0;
        const low = p.stock > 0 && p.stock <= 5;
        return (
          <article key={p.id} className={p.inStock ? "card" : "card out"}>
            <div className="card-img-wrapper">
              <div className="card-img">
                {p.imageUrl ? (
                  <img
                    src={p.imageUrl}
                    alt={p.name}
                    className="card-photo"
                    loading="lazy"
                    onError={(e) => {
                      e.target.style.display = "none";
                      if (e.target.nextSibling) e.target.nextSibling.style.display = "flex";
                    }}
                  />
                ) : null}
                <span
                  className="fallback-placeholder"
                  style={{ display: p.imageUrl ? "none" : "flex" }}
                  aria-hidden="true"
                >
                  {p.name.slice(0, 2).toUpperCase()}
                </span>
              </div>
              <span className="eta-badge">10 MIN</span>
            </div>
            
            <div className="card-body">
              <h3 title={p.name}>{p.name}</h3>
              <p className="unit">{p.unit}</p>
              {low && <p className="low">⚡ Only {p.stock} left</p>}
            </div>

            <div className="card-foot">
              <div className="price-block">
                <strong>€{p.price.toFixed(2)}</strong>
              </div>
              {!p.inStock ? (
                <span className="soldout">Out of stock</span>
              ) : qty === 0 ? (
                <button className="add" onClick={() => onChange(p.id, 1)}>
                  ADD
                </button>
              ) : (
                <div className="stepper">
                  <button aria-label={`Remove one ${p.name}`} onClick={() => onChange(p.id, -1)}>
                    −
                  </button>
                  <span>{qty}</span>
                  <button
                    aria-label={`Add one ${p.name}`}
                    onClick={() => onChange(p.id, 1)}
                    disabled={qty >= p.stock}
                  >
                    +
                  </button>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}

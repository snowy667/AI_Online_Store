import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import type { Product } from "../api/types";
import { formatCny } from "../lib/format";

export function ProductCard({ product }: { product: Product }) {
  const prices = product.skus.map((sku) => sku.price_cents);
  const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
  const hasPriceRange = prices.length > 0 && Math.min(...prices) !== Math.max(...prices);
  const inStock = product.skus.some((sku) => sku.stock > 0);

  return (
    <article className="product-card cut-card">
      <Link
        to={`/products/${product.id}`}
        className="product-card__media"
        aria-label={`查看商品 ${product.name}`}
      >
        <img
          src={product.image_url}
          alt={product.name}
          loading="lazy"
          onError={(event) => {
            if (!event.currentTarget.src.endsWith("/assets/fallback.svg")) {
              event.currentTarget.src = "/assets/fallback.svg";
            }
          }}
        />
        <span className="product-card__category">{product.category}</span>
        {!inStock ? <span className="product-card__soldout">暂时缺货</span> : null}
        <span className="product-card__spark" aria-hidden="true" />
      </Link>
      <div className="product-card__body">
        <div className="product-card__meta">
          <span>{product.id}</span>
          <span>{product.skus.length} 种规格</span>
        </div>
        <h3>
          <Link to={`/products/${product.id}`}>{product.name}</Link>
        </h3>
        <p>{product.description}</p>
        <div className="product-card__foot">
          <div className="product-card__price">
            <small>参考价</small>
            <strong>
              {formatCny(minPrice)}
              {hasPriceRange ? <em> 起</em> : null}
            </strong>
          </div>
          <Link
            to={`/products/${product.id}`}
            className="product-card__cta"
            tabIndex={-1}
            aria-hidden="true"
          >
            查看规格
            <ArrowUpRight size={16} />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="product-card product-card--skeleton cut-card" aria-hidden="true">
      <div className="product-card__media skeleton-surface" />
      <div className="product-card__body">
        <span className="skeleton-line" style={{ width: "38%" }} />
        <span className="skeleton-line" style={{ width: "72%", height: 20 }} />
        <span className="skeleton-line" style={{ width: "94%" }} />
        <span className="skeleton-line" style={{ width: "58%" }} />
      </div>
    </div>
  );
}

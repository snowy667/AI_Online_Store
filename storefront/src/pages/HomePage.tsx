import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight, RotateCcw, Search, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { apiRequest, errorMessage, queryString } from "../api/client";
import { fetchAllPublicProducts } from "../api/catalog";
import type { Page, Product } from "../api/types";
import { ProductCard, ProductCardSkeleton } from "../components/ProductCard";
import {
  Button,
  EmptyState,
  ErrorState,
  Pagination,
  ProductThumb,
} from "../components/ui";
import { formatCny } from "../lib/format";

const PAGE_SIZE = 8;

function lowestPrice(product: Product): number {
  return product.skus.length ? Math.min(...product.skus.map((sku) => sku.price_cents)) : 0;
}

export function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const q = (searchParams.get("q") ?? "").trim();
  const category = (searchParams.get("category") ?? "").trim();
  const rawPage = Number(searchParams.get("page") ?? "1");
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
  const [searchInput, setSearchInput] = useState(q);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  useEffect(() => {
    if (location.hash === "#collection") {
      const timer = window.setTimeout(() => {
        document.getElementById("collection")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [location.hash]);

  const catalogQuery = useQuery({
    queryKey: ["public-catalog-all"],
    queryFn: ({ signal }) => fetchAllPublicProducts(signal),
  });

  const productsQuery = useQuery({
    queryKey: ["public-products", q, category, page],
    queryFn: () =>
      apiRequest<Page<Product>>(
        `/products${queryString({ q, category, page, page_size: PAGE_SIZE })}`,
      ),
    placeholderData: keepPreviousData,
  });

  const allProducts = catalogQuery.data ?? [];
  const categories = useMemo(
    () => Array.from(new Set(allProducts.map((product) => product.category))).sort((a, b) => a.localeCompare(b, "zh-CN")),
    [allProducts],
  );
  const skuCount = allProducts.reduce((sum, product) => sum + product.skus.length, 0);
  const featured = allProducts[0];

  function updateParams(changes: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateParams({ q: searchInput.trim() || null, page: null });
    window.setTimeout(() => {
      document.getElementById("collection")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 40);
  }

  function clearFilters() {
    setSearchParams(new URLSearchParams());
  }

  const hasFilters = Boolean(q || category);
  const data = productsQuery.data;

  return (
    <div className="home-page">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero__copy">
          <p className="eyebrow">XIAOMAN // SILVER EDITION · CHAPTER 01</p>
          <h1 id="hero-title">
            日常器物，
            <br />
            <em>亦有星辉。</em>
          </h1>
          <p className="hero__lead">
            在白银色的清晨与香槟金的微光之间，挑选一件恰好合用的日用品。
            简洁、耐用，价格与库存都清清楚楚。
          </p>
          <div className="hero__actions">
            <a href="#collection" className="btn btn--primary btn--tall hero__cta">
              探索本期甄选
              <ArrowRight size={17} aria-hidden="true" />
            </a>
            <Link to="/orders" className="btn btn--secondary btn--tall">
              查看我的订单
            </Link>
          </div>
          <div className="hero__metrics" aria-label="商品目录概况">
            <div>
              <strong>{catalogQuery.data ? String(allProducts.length).padStart(2, "0") : "—"}</strong>
              <span>精选商品</span>
            </div>
            <i aria-hidden="true" />
            <div>
              <strong>{catalogQuery.data ? String(skuCount).padStart(2, "0") : "—"}</strong>
              <span>可交易规格</span>
            </div>
            <i aria-hidden="true" />
            <div>
              <strong>模拟</strong>
              <span>支付 · 履约 · 售后</span>
            </div>
          </div>
        </div>

        <div className="hero__visual" aria-label="精选商品展示">
          <div className="hero-orbit hero-orbit--outer" aria-hidden="true" />
          <div className="hero-orbit hero-orbit--mid" aria-hidden="true" />
          <div className="hero-orbit hero-orbit--inner" aria-hidden="true" />
          <span className="hero-star hero-star--one" aria-hidden="true">✦</span>
          <span className="hero-star hero-star--two" aria-hidden="true">✧</span>
          <span className="hero-coordinate">X-024 / Y-018</span>
          {featured ? (
            <Link to={`/products/${featured.id}`} className="hero-feature cut-card">
              <div className="hero-feature__media">
                <img
                  src={featured.image_url}
                  alt={featured.name}
                  onError={(event) => {
                    if (!event.currentTarget.src.endsWith("/assets/fallback.svg")) {
                      event.currentTarget.src = "/assets/fallback.svg";
                    }
                  }}
                />
              </div>
              <div className="hero-feature__body">
                <div>
                  <span className="eyebrow">FEATURED OBJECT // 01</span>
                  <strong>{featured.name}</strong>
                  <small>{featured.category} · {featured.skus.length} 种规格</small>
                </div>
                <div className="hero-feature__price">
                  <span>{formatCny(lowestPrice(featured))} 起</span>
                  <span className="hero-feature__arrow">
                    <ArrowUpRight size={18} aria-hidden="true" />
                  </span>
                </div>
              </div>
            </Link>
          ) : (
            <div className="hero-feature hero-feature--empty cut-card">
              <Sparkles size={26} aria-hidden="true" />
              <p>商品目录正在连接数据库…</p>
            </div>
          )}
          <div className="hero__caption">
            <span>SILVER ARCHIVE</span>
            <i aria-hidden="true" />
            <span>日常 · 器物 · 光</span>
          </div>
        </div>
      </section>

      <section className="collection" id="collection" aria-labelledby="collection-title">
        <div className="collection__heading">
          <div>
            <p className="eyebrow">CURATED COLLECTION // 本期甄选</p>
            <h2 id="collection-title">为日常，选一件恰好合用的。</h2>
            <p>所有商品与库存均实时读取自商城数据库；只展示当前上架的商品。</p>
          </div>
          <div className="collection__heading-mark" aria-hidden="true">
            <span>CATALOG</span>
            <strong>{catalogQuery.data ? String(allProducts.length).padStart(2, "0") : "—"}</strong>
          </div>
        </div>

        <div className="collection__tools cut-card">
          <form className="collection-search" role="search" onSubmit={submitSearch}>
            <Search size={18} aria-hidden="true" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="按名称或描述搜索，例如：保温杯"
              aria-label="在商品目录中搜索"
              maxLength={100}
            />
            <Button type="submit" variant="primary">
              <Search size={15} aria-hidden="true" />
              搜索
            </Button>
          </form>
          <div className="category-row" role="group" aria-label="商品分类">
            <button
              type="button"
              className={`category-chip ${category === "" ? "is-active" : ""}`}
              onClick={() => updateParams({ category: null, page: null })}
              aria-pressed={category === ""}
            >
              全部
            </button>
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                className={`category-chip ${category === item ? "is-active" : ""}`}
                onClick={() => updateParams({ category: item, page: null })}
                aria-pressed={category === item}
              >
                {item}
              </button>
            ))}
            {hasFilters ? (
              <button type="button" className="category-clear" onClick={clearFilters}>
                <RotateCcw size={14} aria-hidden="true" />
                清空筛选
              </button>
            ) : null}
          </div>
        </div>

        <div className="collection__results" aria-live="polite">
          {q ? (
            <span>
              关键词「<strong>{q}</strong>」
            </span>
          ) : (
            <span>全部上架商品</span>
          )}
          {category ? (
            <span>
              分类「<strong>{category}</strong>」
            </span>
          ) : null}
          <span className="collection__count">
            {productsQuery.isFetching ? "正在同步…" : `共 ${data?.total ?? 0} 件`}
          </span>
        </div>

        {productsQuery.isPending ? (
          <div className="product-grid" aria-label="商品载入中">
            {Array.from({ length: 4 }).map((_, index) => (
              <ProductCardSkeleton key={index} />
            ))}
          </div>
        ) : productsQuery.isError ? (
          <ErrorState message={errorMessage(productsQuery.error)} onRetry={() => productsQuery.refetch()} />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            title="没有找到匹配的日常好物"
            description="试试更换关键词，或清空分类筛选，看看本期完整甄选。"
            action={
              <Button variant="secondary" onClick={clearFilters}>
                清空筛选
              </Button>
            }
          />
        ) : (
          <>
            <div className="product-grid">
              {data.items.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={data.total}
              onPageChange={(nextPage) => {
                updateParams({ page: nextPage > 1 ? String(nextPage) : null });
                window.setTimeout(() => {
                  document.getElementById("collection")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 30);
              }}
            />
          </>
        )}
      </section>

      <section className="store-promises" aria-label="购物保障说明">
        <div className="store-promise cut-card">
          <span className="store-promise__index">01</span>
          <ProductThumb src="/assets/P001.svg" alt="" />
          <div>
            <strong>真实库存</strong>
            <p>价格与可售库存均来自服务端，下单时再次校验并预扣。</p>
          </div>
        </div>
        <div className="store-promise cut-card">
          <span className="store-promise__index">02</span>
          <ProductThumb src="/assets/P003.svg" alt="" />
          <div>
            <strong>模拟履约</strong>
            <p>员工模拟发货并填写物流单号，你可随时查看订单状态与时间线。</p>
          </div>
        </div>
        <div className="store-promise cut-card">
          <span className="store-promise__index">03</span>
          <ProductThumb src="/assets/P006.svg" alt="" />
          <div>
            <strong>整单售后</strong>
            <p>已签收订单可发起退货退款，审核结果与原因清楚可见。</p>
          </div>
        </div>
      </section>
    </div>
  );
}

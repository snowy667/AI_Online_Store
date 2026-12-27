import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, apiRequest, errorMessage } from "../api/client";
import { fetchAllPublicProducts } from "../api/catalog";
import type { Cart, Product, SKU } from "../api/types";
import {
  Button,
  EmptyState,
  ErrorState,
  InlineNotice,
  LoadingBlock,
  PageHeading,
  useToast,
} from "../components/ui";
import { formatCny } from "../lib/format";

interface ResolvedSku {
  product: Product;
  sku: SKU;
}

export function CartPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const cartQuery = useQuery({
    queryKey: ["cart"],
    queryFn: () => apiRequest<Cart>("/cart"),
  });
  const catalogQuery = useQuery({
    queryKey: ["public-catalog-all"],
    queryFn: ({ signal }) => fetchAllPublicProducts(signal),
  });

  const skuMap = useMemo(() => {
    const map = new Map<string, ResolvedSku>();
    for (const product of catalogQuery.data ?? []) {
      for (const sku of product.skus) {
        map.set(sku.id, { product, sku });
      }
    }
    return map;
  }, [catalogQuery.data]);

  const updateMutation = useMutation({
    mutationFn: (variables: { skuId: string; quantity: number }) =>
      apiRequest<Cart>(`/cart/items/${variables.skuId}`, {
        method: "PUT",
        body: { quantity: variables.quantity },
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["cart"], updated);
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) return;
      toast.push(errorMessage(error), "error");
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      queryClient.invalidateQueries({ queryKey: ["public-catalog-all"] });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (skuId: string) =>
      apiRequest<Cart>(`/cart/items/${skuId}`, { method: "DELETE" }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["cart"], updated);
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      toast.push("已从购物车移除该商品", "info");
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) return;
      toast.push(errorMessage(error), "error");
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
  });

  if (cartQuery.isPending || (cartQuery.data && cartQuery.data.items.length > 0 && catalogQuery.isPending)) {
    return (
      <div className="store-page">
        <PageHeading
          kicker="SHOPPING BAG // 购物车"
          title="我的购物车"
          description="核对规格与数量，购物车不占用库存，金额以服务端返回为准。"
        />
        <div className="panel-padding cut-card">
          <LoadingBlock lines={7} />
        </div>
      </div>
    );
  }

  if (cartQuery.isError) {
    return (
      <div className="store-page">
        <PageHeading
          kicker="SHOPPING BAG // 购物车"
          title="我的购物车"
          description="核对规格与数量，购物车不占用库存，金额以服务端返回为准。"
        />
        <ErrorState message={errorMessage(cartQuery.error)} onRetry={() => cartQuery.refetch()} />
      </div>
    );
  }

  if (catalogQuery.isError) {
    return (
      <div className="store-page">
        <PageHeading
          kicker="SHOPPING BAG // 购物车"
          title="我的购物车"
          description="核对规格与数量，购物车不占用库存，金额以服务端返回为准。"
        />
        <ErrorState message={errorMessage(catalogQuery.error)} onRetry={() => catalogQuery.refetch()} />
      </div>
    );
  }

  const cart = cartQuery.data;
  if (!cart || cart.items.length === 0) {
    return (
      <div className="store-page">
        <PageHeading
          kicker="SHOPPING BAG // 购物车"
          title="我的购物车"
          description="核对规格与数量，购物车不占用库存，金额以服务端返回为准。"
        />
        <div className="cut-card">
          <EmptyState
            title="购物车还是空的"
            description="去本期甄选看看，把一件恰好合用的日常好物放进这里。"
            action={
              <Link to="/" className="btn btn--primary">
                前往本期甄选
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const rows = cart.items.map((item) => ({
    item,
    resolved: skuMap.get(item.sku_id) ?? null,
  }));
  const hasUnavailable = rows.some(({ resolved }) => !resolved);
  const hasShortage = rows.some(
    ({ item, resolved }) => resolved && resolved.sku.stock < item.quantity,
  );
  const blocked = hasUnavailable || hasShortage;
  const totalQuantity = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const busy = updateMutation.isPending || removeMutation.isPending;

  return (
    <div className="store-page">
      <PageHeading
        kicker="SHOPPING BAG // 购物车"
        title="我的购物车"
        description="核对规格与数量，购物车不占用库存，金额以服务端返回为准。"
      />

      <div className="cart-layout">
        <section className="cart-list cut-card" aria-label="购物车商品">
          <div className="cart-list__head">
            <div>
              <span className="eyebrow">SELECTED OBJECTS</span>
              <h2>已选商品</h2>
            </div>
            <span>共 {totalQuantity} 件</span>
          </div>
          {rows.map(({ item, resolved }) => {
            if (!resolved) {
              return (
                <article className="cart-row cart-row--missing" key={item.sku_id}>
                  <div className="cart-row__image cart-row__image--missing" aria-hidden="true">
                    <ShoppingBag size={24} />
                  </div>
                  <div className="cart-row__main">
                    <span className="eyebrow">SKU {item.sku_id}</span>
                    <h3>商品已下架或暂不可售</h3>
                    <p>请移除该项后继续结算，其余购物车商品不受影响。</p>
                  </div>
                  <div className="cart-row__price">
                    <strong>{formatCny(item.line_total_cents)}</strong>
                  </div>
                  <Button
                    variant="ghost-danger"
                    size="sm"
                    onClick={() => removeMutation.mutate(item.sku_id)}
                    loading={removeMutation.isPending}
                    disabled={busy}
                    aria-label={`移除已下架的 ${item.sku_id}`}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    移除
                  </Button>
                </article>
              );
            }
            const { product, sku } = resolved;
            const shortage = sku.stock < item.quantity;
            const rowBusy =
              (updateMutation.isPending && updateMutation.variables?.skuId === item.sku_id) ||
              removeMutation.isPending;
            return (
              <article className="cart-row" key={item.sku_id}>
                <Link to={`/products/${product.id}`} className="cart-row__image" aria-label={`查看 ${product.name}`}>
                  <img
                    src={product.image_url}
                    alt={product.name}
                    onError={(event) => {
                      if (!event.currentTarget.src.endsWith("/assets/fallback.svg")) {
                        event.currentTarget.src = "/assets/fallback.svg";
                      }
                    }}
                  />
                </Link>
                <div className="cart-row__main">
                  <span className="eyebrow">{product.category} // {product.id}</span>
                  <h3>
                    <Link to={`/products/${product.id}`}>{product.name}</Link>
                  </h3>
                  <p className="cart-row__sku">{sku.name} · {sku.id}</p>
                  <div className="tag-list">
                    {Object.entries(sku.attributes).map(([key, value]) => (
                      <span className="tag" key={key}>
                        {key} · {value}
                      </span>
                    ))}
                  </div>
                  {shortage ? (
                    <p className="cart-row__warning" role="status">
                      {sku.stock === 0 ? "该规格已缺货" : `库存不足，仅剩 ${sku.stock} 件`}，请减少数量或移除。
                    </p>
                  ) : null}
                </div>
                <div className="cart-row__unit">
                  <small>单价</small>
                  <strong>{formatCny(item.unit_price_cents)}</strong>
                </div>
                <div className="cart-row__quantity">
                  <div className="quantity-control quantity-control--sm" aria-label={`${sku.name} 数量`}>
                    <button
                      type="button"
                      aria-label="减少数量"
                      disabled={item.quantity <= 1 || rowBusy || busy}
                      onClick={() =>
                        updateMutation.mutate({
                          skuId: item.sku_id,
                          quantity: item.quantity - 1,
                        })
                      }
                    >
                      <Minus size={14} aria-hidden="true" />
                    </button>
                    <output aria-live="polite">{item.quantity}</output>
                    <button
                      type="button"
                      aria-label="增加数量"
                      disabled={item.quantity >= 99 || rowBusy || busy}
                      onClick={() =>
                        updateMutation.mutate({
                          skuId: item.sku_id,
                          quantity: item.quantity + 1,
                        })
                      }
                    >
                      <Plus size={14} aria-hidden="true" />
                    </button>
                  </div>
                  {rowBusy ? <small className="cart-row__syncing">正在同步…</small> : null}
                </div>
                <div className="cart-row__price">
                  <small>小计</small>
                  <strong>{formatCny(item.line_total_cents)}</strong>
                </div>
                <button
                  type="button"
                  className="cart-row__remove"
                  onClick={() => removeMutation.mutate(item.sku_id)}
                  disabled={rowBusy || busy}
                  aria-label={`从购物车移除 ${product.name} ${sku.name}`}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  移除
                </button>
              </article>
            );
          })}
        </section>

        <aside className="cart-summary cut-card" aria-label="购物车合计">
          <p className="eyebrow">ORDER SUMMARY</p>
          <h2>结算预览</h2>
          <dl className="summary-list">
            <div>
              <dt>商品件数</dt>
              <dd>{totalQuantity} 件</dd>
            </div>
            <div>
              <dt>商品合计</dt>
              <dd>{formatCny(cart.total_cents)}</dd>
            </div>
            <div>
              <dt>配送方式</dt>
              <dd>模拟配送 · 无真实运费</dd>
            </div>
          </dl>
          <div className="summary-total">
            <span>合计</span>
            <strong>{formatCny(cart.total_cents)}</strong>
          </div>
          {blocked ? (
            <InlineNotice tone="warning">
              {hasUnavailable
                ? "购物车中存在已下架或不可售商品，请先移除。"
                : "部分规格库存不足，请先调整数量或移除后再结算。"}
              <button
                type="button"
                className="text-action text-action--inline"
                onClick={() => {
                  cartQuery.refetch();
                  catalogQuery.refetch();
                }}
              >
                <RotateCcw size={13} aria-hidden="true" />
                刷新库存
              </button>
            </InlineNotice>
          ) : null}
          <Button
            variant="primary"
            className="btn--block btn--tall"
            disabled={blocked || busy}
            onClick={() => navigate("/checkout")}
          >
            去结算
            <ArrowRight size={17} aria-hidden="true" />
          </Button>
          <Link to="/" className="cart-summary__continue">
            继续选购
          </Link>
          <p className="cart-summary__note">
            下单时服务端将再次校验所有规格、重算金额并预扣库存；若库存或状态冲突，订单会整体回滚。
          </p>
        </aside>
      </div>
    </div>
  );
}

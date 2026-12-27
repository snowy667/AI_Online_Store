import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  PackageCheck,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, apiRequest, errorMessage } from "../api/client";
import { fetchAllPublicProducts } from "../api/catalog";
import type { Cart, Order, Product, SKU } from "../api/types";
import {
  Button,
  EmptyState,
  ErrorState,
  InlineNotice,
  LoadingBlock,
  PageHeading,
} from "../components/ui";
import { formatCny } from "../lib/format";

interface Resolved {
  product: Product;
  sku: SKU;
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const cartQuery = useQuery({
    queryKey: ["cart"],
    queryFn: () => apiRequest<Cart>("/cart"),
  });
  const catalogQuery = useQuery({
    queryKey: ["public-catalog-all"],
    queryFn: ({ signal }) => fetchAllPublicProducts(signal),
  });

  const skuMap = useMemo(() => {
    const map = new Map<string, Resolved>();
    for (const product of catalogQuery.data ?? []) {
      for (const sku of product.skus) map.set(sku.id, { product, sku });
    }
    return map;
  }, [catalogQuery.data]);

  const cart = cartQuery.data;
  const rows = (cart?.items ?? []).map((item) => ({
    item,
    resolved: skuMap.get(item.sku_id) ?? null,
  }));
  const blocked = rows.some(
    ({ item, resolved }) => !resolved || resolved.sku.stock < item.quantity,
  );

  const createOrder = useMutation({
    mutationFn: () =>
      apiRequest<Order>("/orders", {
        method: "POST",
        body: {
          items: (cart?.items ?? []).map((item) => ({
            sku_id: item.sku_id,
            quantity: item.quantity,
          })),
        },
      }),
    onSuccess: (order) => {
      queryClient.setQueryData<Cart>(["cart"], { items: [], total_cents: 0 });
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["orders-all"] });
      queryClient.invalidateQueries({ queryKey: ["public-catalog-all"] });
      queryClient.invalidateQueries({ queryKey: ["public-products"] });
      queryClient.invalidateQueries({ queryKey: ["product"] });
      navigate(`/orders/${order.id}?created=1`);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) return;
      if (error instanceof ApiError && error.status === 0) {
        // Unknown outcome: never retry automatically. Invalidate the orders
        // cache so the user checks the real order list before trying again.
        queryClient.invalidateQueries({ queryKey: ["orders"] });
        queryClient.invalidateQueries({ queryKey: ["orders-all"] });
        return;
      }
      if (error instanceof ApiError && (error.status === 409 || error.status === 404)) {
        queryClient.invalidateQueries({ queryKey: ["cart"] });
        queryClient.invalidateQueries({ queryKey: ["public-catalog-all"] });
        queryClient.invalidateQueries({ queryKey: ["public-products"] });
        queryClient.invalidateQueries({ queryKey: ["product"] });
      }
    },
  });

  if (cartQuery.isPending || (cartQuery.data && cartQuery.data.items.length > 0 && catalogQuery.isPending)) {
    return (
      <div className="store-page">
        <PageHeading
          kicker="CHECKOUT // 确认订单"
          title="确认订单"
          description="核对商品与服务端金额；提交即创建待支付订单并预扣可售库存。"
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
          kicker="CHECKOUT // 确认订单"
          title="确认订单"
          description="核对商品与服务端金额；提交即创建待支付订单并预扣可售库存。"
        />
        <ErrorState message={errorMessage(cartQuery.error)} onRetry={() => cartQuery.refetch()} />
      </div>
    );
  }
  if (catalogQuery.isError) {
    return (
      <div className="store-page">
        <PageHeading
          kicker="CHECKOUT // 确认订单"
          title="确认订单"
          description="核对商品与服务端金额；提交即创建待支付订单并预扣可售库存。"
        />
        <ErrorState message={errorMessage(catalogQuery.error)} onRetry={() => catalogQuery.refetch()} />
      </div>
    );
  }
  if (!cart || cart.items.length === 0) {
    return (
      <div className="store-page">
        <PageHeading
          kicker="CHECKOUT // 确认订单"
          title="确认订单"
          description="核对商品与服务端金额；提交即创建待支付订单并预扣可售库存。"
        />
        <div className="cut-card">
          <EmptyState
            title={createOrder.isSuccess ? "订单已创建" : "购物车为空，暂时无法结算"}
            description={
              createOrder.isSuccess
                ? "库存已为订单预扣，正在前往订单详情。"
                : "先挑选商品并加入购物车，再回来确认订单。"
            }
            action={
              <Link to="/" className="btn btn--primary">
                返回本期甄选
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const error = createOrder.error;
  const unknownResult = error instanceof ApiError && error.status === 0;
  const actionError =
    error && !(error instanceof ApiError && error.status === 401) ? errorMessage(error) : "";
  const totalQuantity = cart.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="store-page">
      <PageHeading
        kicker="CHECKOUT // 确认订单"
        title="确认订单"
        description="核对商品与服务端金额；提交即创建待支付订单并预扣可售库存。"
      />

      <div className="checkout-layout">
        <div className="checkout-main">
          <section className="checkout-items cut-card" aria-label="待结算商品">
            <div className="section-title-row">
              <div>
                <span className="eyebrow">ORDER OBJECTS</span>
                <h2>商品清单</h2>
              </div>
              <Link to="/cart" className="text-action">
                <ArrowLeft size={14} aria-hidden="true" />
                返回购物车修改
              </Link>
            </div>
            {rows.map(({ item, resolved }) => {
              if (!resolved) {
                return (
                  <div className="checkout-line checkout-line--missing" key={item.sku_id}>
                    <div>
                      <strong>商品已下架或不可售</strong>
                      <small>SKU {item.sku_id}</small>
                    </div>
                    <span>{formatCny(item.line_total_cents)}</span>
                  </div>
                );
              }
              const { product, sku } = resolved;
              const shortage = sku.stock < item.quantity;
              return (
                <div className="checkout-line" key={item.sku_id}>
                  <div className="checkout-line__image">
                    <img
                      src={product.image_url}
                      alt={product.name}
                      onError={(event) => {
                        if (!event.currentTarget.src.endsWith("/assets/fallback.svg")) {
                          event.currentTarget.src = "/assets/fallback.svg";
                        }
                      }}
                    />
                  </div>
                  <div className="checkout-line__main">
                    <strong>{product.name}</strong>
                    <small>{sku.name} · {sku.id}</small>
                    {shortage ? (
                      <span className="checkout-line__warning">
                        {sku.stock === 0 ? "已缺货" : `库存不足，仅剩 ${sku.stock} 件`}
                      </span>
                    ) : null}
                  </div>
                  <div className="checkout-line__unit">
                    <small>单价</small>
                    <span>{formatCny(item.unit_price_cents)}</span>
                  </div>
                  <div className="checkout-line__qty">
                    <small>数量</small>
                    <span>× {item.quantity}</span>
                  </div>
                  <div className="checkout-line__total">
                    <small>小计</small>
                    <strong>{formatCny(item.line_total_cents)}</strong>
                  </div>
                </div>
              );
            })}
          </section>

          <div className="checkout-notes">
            <div className="checkout-note cut-card">
              <span className="checkout-note__icon">
                <Truck size={19} aria-hidden="true" />
              </span>
              <div>
                <strong>模拟配送说明</strong>
                <p>无需填写收货地址。订单支付后由员工在经营台模拟发货并填写承运商与物流单号，不会产生真实配送。</p>
              </div>
            </div>
            <div className="checkout-note cut-card">
              <span className="checkout-note__icon">
                <CreditCard size={19} aria-hidden="true" />
              </span>
              <div>
                <strong>模拟支付说明</strong>
                <p>提交订单后进入待支付状态。可在订单详情发起模拟支付或取消，无第三方扣款；取消会恢复预扣库存。</p>
              </div>
            </div>
            <div className="checkout-note cut-card">
              <span className="checkout-note__icon">
                <ShieldCheck size={19} aria-hidden="true" />
              </span>
              <div>
                <strong>售后保障</strong>
                <p>确认收货后可对整单申请退货退款，由员工审核；同一订单仅可申请一次。</p>
              </div>
            </div>
          </div>
        </div>

        <aside className="checkout-summary cut-card" aria-label="应付金额">
          <p className="eyebrow">PAYABLE SUMMARY</p>
          <h2>应付合计</h2>
          <div className="checkout-summary__amount">{formatCny(cart.total_cents)}</div>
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
              <dt>配送费用</dt>
              <dd>模拟配送 · 无真实运费</dd>
            </div>
            <div>
              <dt>支付方式</dt>
              <dd>下单后模拟支付</dd>
            </div>
          </dl>
          {blocked ? (
            <InlineNotice tone="warning">
              部分商品库存不足或已下架，请返回购物车调整数量或移除。
            </InlineNotice>
          ) : null}
          {actionError ? (
            <InlineNotice tone={unknownResult ? "warning" : "danger"}>
              {unknownResult
                ? "订单创建结果未知。系统不会自动重试或重复提交；请先前往我的订单确认是否已生成订单。"
                : actionError}
              {unknownResult ? (
                <Link to="/orders" className="text-action text-action--inline">
                  <CheckCircle2 size={14} aria-hidden="true" />
                  查看我的订单
                </Link>
              ) : null}
            </InlineNotice>
          ) : null}
          <Button
            variant="primary"
            className="btn--block btn--tall"
            loading={createOrder.isPending}
            disabled={blocked || unknownResult}
            onClick={() => createOrder.mutate()}
          >
            {createOrder.isPending ? "正在创建订单" : "提交订单"}
            {!createOrder.isPending ? <ArrowRight size={17} aria-hidden="true" /> : null}
          </Button>
          <p className="checkout-summary__note">
            <PackageCheck size={15} aria-hidden="true" />
            提交即预扣库存并生成不可变商品快照；若任一规格失败，整单回滚。
          </p>
        </aside>
      </div>
    </div>
  );
}

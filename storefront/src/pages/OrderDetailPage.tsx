import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  CreditCard,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
  Truck,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ApiError, apiRequest, errorMessage } from "../api/client";
import { fetchAllCustomerAfterSales } from "../api/catalog";
import type { Order } from "../api/types";
import {
  Button,
  ConfirmDialog,
  ErrorState,
  InlineNotice,
  LoadingBlock,
  PageHeading,
  StatusBadge,
  useToast,
} from "../components/ui";
import { formatCny, formatDateTime, shortId } from "../lib/format";

type OrderAction = "pay" | "cancel" | "confirm-delivery";
type StepState = "done" | "current" | "pending" | "muted";

interface TimelineStep {
  key: string;
  title: string;
  description: string;
  time?: string;
  state: StepState;
}

const PAID_OR_LATER = new Set(["PAID", "SHIPPED", "DELIVERED", "REFUNDED"]);

export function OrderDetailPage() {
  const { orderId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [confirmAction, setConfirmAction] = useState<OrderAction | null>(null);
  const [actionError, setActionError] = useState("");
  const [unknownResult, setUnknownResult] = useState(false);

  const query = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => apiRequest<Order>(`/orders/${orderId}`),
    enabled: Boolean(orderId),
  });

  const order = query.data;
  const afterSalesQuery = useQuery({
    queryKey: ["after-sales-all"],
    queryFn: ({ signal }) => fetchAllCustomerAfterSales(signal),
    enabled: Boolean(order && (order.status === "DELIVERED" || order.status === "REFUNDED")),
  });
  const relatedCase = afterSalesQuery.data?.find((item) => item.order_id === orderId);

  const mutation = useMutation({
    mutationFn: (action: OrderAction) =>
      apiRequest<Order>(`/orders/${orderId}/${action}`, { method: "POST" }),
    onSuccess: (updated, action) => {
      queryClient.setQueryData(["order", orderId], updated);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["orders-all"] });
      queryClient.invalidateQueries({ queryKey: ["after-sales"] });
      queryClient.invalidateQueries({ queryKey: ["after-sales-all"] });
      if (action === "cancel") {
        queryClient.invalidateQueries({ queryKey: ["public-catalog-all"] });
        queryClient.invalidateQueries({ queryKey: ["public-products"] });
        queryClient.invalidateQueries({ queryKey: ["product"] });
      }
      setConfirmAction(null);
      setActionError("");
      setUnknownResult(false);
      toast.push(
        action === "pay"
          ? "模拟支付成功，订单已进入待发货状态"
          : action === "cancel"
            ? "订单已取消，预扣库存已恢复一次"
            : "已确认收货，订单状态更新为已签收",
      );
    },
    onError: async (error) => {
      setConfirmAction(null);
      if (error instanceof ApiError && error.status === 401) return;
      if (error instanceof ApiError && error.status === 0) {
        setUnknownResult(true);
        setActionError("操作结果未知。已刷新订单状态，请确认结果后再决定下一步；系统不会自动重试。");
      } else {
        setUnknownResult(false);
        setActionError(
          error instanceof ApiError && error.status === 409
            ? `${error.message}。订单状态已刷新，请根据最新状态操作。`
            : errorMessage(error),
        );
      }
      await query.refetch();
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["orders-all"] });
      queryClient.invalidateQueries({ queryKey: ["after-sales-all"] });
    },
  });

  if (query.isPending) {
    return (
      <div className="store-page">
        <Link to="/orders" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" />
          返回我的订单
        </Link>
        <div className="panel-padding cut-card">
          <LoadingBlock lines={9} />
        </div>
      </div>
    );
  }

  if (query.isError || !order) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="store-page">
        <Link to="/orders" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" />
          返回我的订单
        </Link>
        {notFound ? (
          <div className="missing-panel cut-card">
            <span className="missing-panel__index">404</span>
            <p className="eyebrow">ORDER NOT ACCESSIBLE</p>
            <h1>订单不存在，或不属于当前账号</h1>
            <p>订单只对创建它的消费者可见。请确认你登录的账号，或返回订单列表查看自己的订单。</p>
            <div className="missing-panel__actions">
              <Link to="/orders" className="btn btn--primary btn--tall">
                返回我的订单
              </Link>
            </div>
          </div>
        ) : (
          <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
        )}
      </div>
    );
  }

  const createdNotice = searchParams.get("created") === "1" && order.status === "PENDING_PAYMENT";
  const paid = PAID_OR_LATER.has(order.status);
  const steps: TimelineStep[] = [
    {
      key: "created",
      title: "订单已创建",
      description: "金额已由服务端重算，商品快照与库存预扣已在同一事务中完成。",
      time: order.created_at,
      state: "done",
    },
    {
      key: "payment",
      title: "模拟支付",
      description: paid
        ? "支付已完成，未发生真实扣款，也未再次扣减库存。"
        : order.status === "PENDING_PAYMENT"
          ? "等待支付。可即时完成模拟支付，或取消订单。"
          : "订单在支付前已取消，未产生支付。",
      state: paid ? "done" : order.status === "PENDING_PAYMENT" ? "current" : "muted",
    },
    {
      key: "shipped",
      title: "模拟发货",
      description: order.shipment
        ? `${order.shipment.carrier} · 运单号 ${order.shipment.tracking_no}`
        : order.status === "PAID"
          ? "已支付，等待商家在经营台填写承运商与物流单号。"
          : order.status === "CANCELLED"
            ? "订单已取消，未产生物流记录。"
            : "支付后由商家发货并生成物流记录。",
      time: order.shipment?.shipped_at,
      state: order.shipment ? "done" : order.status === "PAID" ? "current" : "pending",
    },
    {
      key: "delivered",
      title: "确认收货",
      description: order.shipment?.delivered_at
        ? "已由订单归属消费者确认收货，库存不变。"
        : order.status === "SHIPPED"
          ? "包裹已发出，收到后请确认收货。"
          : "发货后由订单归属消费者确认收货。",
      time: order.shipment?.delivered_at ?? undefined,
      state: order.shipment?.delivered_at
        ? "done"
        : order.status === "SHIPPED"
          ? "current"
          : "pending",
    },
  ];
  if (order.status === "CANCELLED") {
    steps.push({
      key: "cancelled",
      title: "订单已取消",
      description: "待支付订单已取消，预扣库存已恢复一次，不能再次支付。",
      state: "done",
    });
  }
  if (order.status === "REFUNDED") {
    steps.push({
      key: "refunded",
      title: "售后退款完成",
      description: "整单退货退款已批准，模拟退款完成，库存已按订单快照恢复一次。",
      state: "done",
    });
  }

  const confirmContent: Record<
    OrderAction,
    { title: string; description: string; confirmLabel: string; tone: "primary" | "danger" }
  > = {
    pay: {
      title: "确认模拟支付？",
      description: `将把订单 ${order.id} 标记为已支付，模拟支付 ${formatCny(order.total_cents)}。不会发生真实扣款，也不会再次扣减库存。`,
      confirmLabel: "确认模拟支付",
      tone: "primary",
    },
    cancel: {
      title: "确认取消该订单？",
      description: "取消后订单变为已取消，已预扣的库存仅恢复一次，且不能再支付或恢复。",
      confirmLabel: "确认取消订单",
      tone: "danger",
    },
    "confirm-delivery": {
      title: "确认已经收到商品？",
      description: `确认后订单变为已签收，可申请整单退货退款。物流：${order.shipment?.carrier ?? "—"} · ${order.shipment?.tracking_no ?? "—"}。`,
      confirmLabel: "确认收货",
      tone: "primary",
    },
  };

  return (
    <div className="store-page order-detail-page">
      <Link to="/orders" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" />
        返回我的订单
      </Link>
      <PageHeading
        kicker={`ORDER // ${shortId(order.id, 8, 4)}`}
        title="订单详情"
        description="商品快照、金额、物流与操作都由服务端实时状态决定。"
        actions={<StatusBadge status={order.status} />}
      />

      {createdNotice ? (
        <InlineNotice tone="success">
          订单已创建，库存已预扣。请在右侧发起模拟支付，或在支付前取消订单。
        </InlineNotice>
      ) : null}

      <div className="order-detail-layout">
        <div className="order-detail-main">
          <section className="order-overview cut-card" aria-label="订单概况">
            <div>
              <span className="eyebrow">ORDER ID</span>
              <strong className="mono-id">{order.id}</strong>
            </div>
            <div>
              <span className="eyebrow">CREATED AT</span>
              <strong>{formatDateTime(order.created_at)}</strong>
            </div>
            <div>
              <span className="eyebrow">ITEMS</span>
              <strong>{order.items.reduce((sum, item) => sum + item.quantity, 0)} 件</strong>
            </div>
            <div>
              <span className="eyebrow">TOTAL</span>
              <strong>{formatCny(order.total_cents)}</strong>
            </div>
          </section>

          <section className="order-snapshot cut-card" aria-label="商品快照">
            <div className="section-title-row">
              <div>
                <span className="eyebrow">IMMUTABLE SNAPSHOT</span>
                <h2>商品快照</h2>
              </div>
              <span className="muted-note">名称、规格与单价已固化</span>
            </div>
            <div className="order-snapshot__lines">
              {order.items.map((item) => (
                <div className="snapshot-line" key={item.id}>
                  <div className="snapshot-line__index" aria-hidden="true">
                    {item.sku_id.slice(0, 2)}
                  </div>
                  <div className="snapshot-line__main">
                    <strong>{item.product_name}</strong>
                    <span>{item.sku_name} · SKU {item.sku_id}</span>
                    <small>{formatCny(item.unit_price_cents)} × {item.quantity}</small>
                  </div>
                  <div className="snapshot-line__total">
                    <small>小计</small>
                    <strong>{formatCny(item.unit_price_cents * item.quantity)}</strong>
                  </div>
                </div>
              ))}
            </div>
            <div className="order-snapshot__total">
              <span>订单总额（整数分换算）</span>
              <strong>{formatCny(order.total_cents)}</strong>
            </div>
          </section>

          <section className="order-timeline-panel cut-card" aria-label="订单与物流时间线">
            <div className="section-title-row">
              <div>
                <span className="eyebrow">FULFILLMENT TRACE</span>
                <h2>订单与物流时间线</h2>
              </div>
              {order.shipment ? (
                <span className="tracking-chip">
                  <Truck size={15} aria-hidden="true" />
                  {order.shipment.carrier} · {order.shipment.tracking_no}
                </span>
              ) : null}
            </div>
            <ol className="timeline">
              {steps.map((step) => {
                const Icon =
                  step.state === "done"
                    ? step.key === "cancelled"
                      ? XCircle
                      : CheckCircle2
                    : step.state === "current"
                      ? Clock
                      : Circle;
                return (
                  <li key={step.key} className={`timeline__step timeline__step--${step.state}`}>
                    <span className="timeline__icon" aria-hidden="true">
                      <Icon size={19} />
                    </span>
                    <div className="timeline__content">
                      <div className="timeline__head">
                        <strong>{step.title}</strong>
                        {step.time ? <time dateTime={step.time}>{formatDateTime(step.time)}</time> : null}
                      </div>
                      <p>{step.description}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        <aside className="order-side">
          <section className="order-action-card cut-card" aria-label="订单操作">
            <p className="eyebrow">ORDER ACTIONS</p>
            <h2>下一步</h2>
            {actionError ? (
              <InlineNotice tone={unknownResult ? "warning" : "danger"}>
                {actionError}
              </InlineNotice>
            ) : null}

            {order.status === "PENDING_PAYMENT" ? (
              <>
                <p className="order-action-card__lead">
                  订单已预扣库存，库存不会因支付再次变化。请选择模拟支付或取消。
                </p>
                <Button
                  variant="primary"
                  className="btn--block btn--tall"
                  onClick={() => {
                    setActionError("");
                    setConfirmAction("pay");
                  }}
                  disabled={mutation.isPending}
                >
                  <CreditCard size={18} aria-hidden="true" />
                  模拟支付 {formatCny(order.total_cents)}
                </Button>
                <Button
                  variant="ghost-danger"
                  className="btn--block"
                  onClick={() => {
                    setActionError("");
                    setConfirmAction("cancel");
                  }}
                  disabled={mutation.isPending}
                >
                  取消订单
                </Button>
                <p className="order-action-card__note">
                  提交期间按钮会禁用；结果未知时请先刷新订单，不会自动重试。
                </p>
              </>
            ) : order.status === "PAID" ? (
              <InlineNotice tone="info">
                <strong>已支付，等待发货</strong>
                <p>商家会在经营台填写承运商与物流单号，发货后这里会出现完整物流信息。</p>
              </InlineNotice>
            ) : order.status === "SHIPPED" ? (
              <>
                <p className="order-action-card__lead">
                  商家已发货。请核对包裹后确认收货，确认时库存不会发生变化。
                </p>
                <Button
                  variant="primary"
                  className="btn--block btn--tall"
                  onClick={() => {
                    setActionError("");
                    setConfirmAction("confirm-delivery");
                  }}
                  disabled={mutation.isPending}
                >
                  <PackageCheck size={18} aria-hidden="true" />
                  确认收货
                </Button>
                <p className="order-action-card__note">仅订单归属消费者可以在已发货状态确认收货。</p>
              </>
            ) : order.status === "DELIVERED" ? (
              <>
                <div className="order-delivered-mark">
                  <PackageCheck size={22} aria-hidden="true" />
                  <div>
                    <strong>订单已签收</strong>
                    <p>如商品不符合预期，可申请整单退货退款。</p>
                  </div>
                </div>
                {relatedCase ? (
                  <>
                    <div className="related-case">
                      <span>当前售后状态</span>
                      <StatusBadge status={relatedCase.status} />
                    </div>
                    <p className="order-action-card__lead">
                      {relatedCase.status === "PENDING"
                        ? "售后申请已提交，等待员工审核。审核结果会在这里与售后中心同步显示。"
                        : "该订单的售后申请已被拒绝。同一订单不可再次申请，订单仍保持已签收。"}
                    </p>
                    <Link to="/after-sales" className="btn btn--secondary btn--block">
                      <ShieldCheck size={17} aria-hidden="true" />
                      查看售后进度
                    </Link>
                  </>
                ) : (
                  <>
                    <p className="order-action-card__lead">
                      售后仅支持整单退货退款，同一订单只能申请一次，拒绝后不可重复申请。
                    </p>
                    <Link
                      to={`/after-sales?order_id=${encodeURIComponent(order.id)}`}
                      className="btn btn--primary btn--tall btn--block"
                    >
                      <RotateCcw size={18} aria-hidden="true" />
                      申请整单售后
                    </Link>
                  </>
                )}
              </>
            ) : order.status === "REFUNDED" ? (
              <InlineNotice tone="success">
                <strong>售后退款已完成</strong>
                <p>整单退货退款已批准并完成模拟退款，库存已按下单快照恢复。可在售后中心查看审核原因与时间。</p>
              </InlineNotice>
            ) : (
              <InlineNotice tone="info">
                <strong>订单已取消</strong>
                <p>预扣库存已恢复一次，订单不能再次支付，也没有物流记录。</p>
              </InlineNotice>
            )}

            {order.status === "DELIVERED" ? (
              <Link to="/after-sales" className="order-action-card__secondary-link">
                前往售后中心
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ) : null}
          </section>

          <section className="order-help-card cut-card">
            <p className="eyebrow">SUPPORT NOTES</p>
            <h3>订单说明</h3>
            <ul>
              <li>金额为整数分计算后按人民币格式展示。</li>
              <li>支付、取消、确认收货均在事务内校验状态，重复操作返回 409 且不会重复改变库存。</li>
              <li>页面刷新后需重新登录，订单本身已持久化在数据库中。</li>
            </ul>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmAction ? confirmContent[confirmAction].title : ""}
        eyebrow="CONFIRM ACTION"
        description={confirmAction ? confirmContent[confirmAction].description : ""}
        confirmLabel={confirmAction ? confirmContent[confirmAction].confirmLabel : "确认"}
        tone={confirmAction ? confirmContent[confirmAction].tone : "primary"}
        loading={mutation.isPending}
        onCancel={() => {
          if (!mutation.isPending) setConfirmAction(null);
        }}
        onConfirm={() => {
          if (confirmAction) {
            setActionError("");
            setUnknownResult(false);
            mutation.mutate(confirmAction);
          }
        }}
      />
    </div>
  );
}

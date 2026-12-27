import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ClipboardList, Eye, RefreshCw, RotateCcw, Search, Send, Truck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiError, apiRequest, errorMessage, queryString } from "../api/client";
import type { Order, Page } from "../api/types";
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  InlineNotice,
  LoadingBlock,
  Modal,
  PageHeading,
  Pagination,
  StatusBadge,
  useToast,
} from "../components/ui";
import {
  ORDER_STATUS_OPTIONS,
  formatCny,
  formatDateTime,
  shortId,
} from "../lib/format";

const PAGE_SIZE = 20;

function OrderDetailModal({
  orderId,
  onClose,
}: {
  orderId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [carrier, setCarrier] = useState("小满模拟快递");
  const [trackingNo, setTrackingNo] = useState("");
  const [errors, setErrors] = useState<{ carrier?: string; tracking?: string }>({});
  const [apiError, setApiError] = useState("");
  const [unknownResult, setUnknownResult] = useState(false);

  const query = useQuery({
    queryKey: ["admin-order", orderId],
    queryFn: () => apiRequest<Order>(`/admin/orders/${orderId}`),
  });

  const shipMutation = useMutation({
    mutationFn: (payload: { carrier: string; tracking_no: string }) =>
      apiRequest<Order>(`/admin/orders/${orderId}/ship`, {
        method: "POST",
        body: payload,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["admin-order", orderId], updated);
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      setTrackingNo("");
      setApiError("");
      setUnknownResult(false);
      toast.push(`订单 ${shortId(orderId)} 已发货，物流记录已生成`);
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 0) {
        setUnknownResult(true);
        setApiError("发货结果未知。已刷新订单状态，请确认后再决定下一步，系统不会自动重试。");
        await query.refetch();
      } else {
        setApiError(errorMessage(error));
        await query.refetch();
        queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      }
    },
  });

  function handleShip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: { carrier?: string; tracking?: string } = {};
    if (!carrier.trim()) nextErrors.carrier = "请填写承运商";
    if (!trackingNo.trim()) nextErrors.tracking = "请填写物流单号";
    setErrors(nextErrors);
    setApiError("");
    setUnknownResult(false);
    if (Object.keys(nextErrors).length > 0) return;
    shipMutation.mutate({ carrier: carrier.trim(), tracking_no: trackingNo.trim() });
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!shipMutation.isPending) onClose();
      }}
      title="订单详情"
      eyebrow={`FULFILLMENT // ${orderId}`}
      size="lg"
    >
      {query.isPending ? (
        <LoadingBlock lines={7} />
      ) : query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
      ) : query.data ? (
        <div className="order-detail">
          <div className="order-detail__banner">
            <div>
              <span className="eyebrow">ORDER OBJECT</span>
              <h3>{query.data.id}</h3>
              <p>
                用户 {query.data.user_id} · 下单于 {formatDateTime(query.data.created_at)}
              </p>
            </div>
            <div className="order-detail__total">
              <StatusBadge status={query.data.status} />
              <strong>{formatCny(query.data.total_cents)}</strong>
              <small>订单总额</small>
            </div>
          </div>

          <section className="detail-section">
            <div className="section-heading section-heading--compact">
              <div>
                <p className="eyebrow">IMMUTABLE SNAPSHOT</p>
                <h3>商品快照</h3>
              </div>
              <span className="section-heading__meta">{query.data.items.length} 行</span>
            </div>
            <div className="order-lines">
              {query.data.items.map((item) => (
                <div className="order-line" key={item.id}>
                  <div>
                    <strong>{item.product_name}</strong>
                    <span>
                      {item.sku_name} · SKU {item.sku_id}
                    </span>
                  </div>
                  <div className="order-line__numbers">
                    <span>
                      {formatCny(item.unit_price_cents)} × {item.quantity}
                    </span>
                    <strong>{formatCny(item.unit_price_cents * item.quantity)}</strong>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="detail-section">
            <div className="section-heading section-heading--compact">
              <div>
                <p className="eyebrow">LOGISTICS</p>
                <h3>物流信息</h3>
              </div>
            </div>
            {query.data.shipment ? (
              <div className="shipment-card">
                <span className="shipment-card__icon">
                  <Truck size={19} aria-hidden="true" />
                </span>
                <div className="shipment-card__main">
                  <strong>{query.data.shipment.carrier}</strong>
                  <span>运单号 {query.data.shipment.tracking_no}</span>
                </div>
                <div className="shipment-card__times">
                  <span>发货时间 {formatDateTime(query.data.shipment.shipped_at)}</span>
                  <span>
                    {query.data.shipment.delivered_at
                      ? `签收时间 ${formatDateTime(query.data.shipment.delivered_at)}`
                      : query.data.status === "SHIPPED"
                        ? "等待消费者确认收货"
                        : "尚未签收"}
                  </span>
                </div>
              </div>
            ) : (
              <p className="inline-empty">
                {query.data.status === "CANCELLED"
                  ? "订单已取消，未产生物流记录。"
                  : "尚未发货，暂无物流记录。"}
              </p>
            )}
          </section>

          {query.data.status === "PAID" ? (
            <section className="detail-section ship-form-section">
              <div className="section-heading section-heading--compact">
                <div>
                  <p className="eyebrow">SIMULATED SHIPMENT</p>
                  <h3>填写物流并发货</h3>
                </div>
                <span className="section-heading__meta">仅 PAID 可发货</span>
              </div>
              <form onSubmit={handleShip} noValidate>
                <div className="form-grid form-grid--two">
                  <Field label="承运商" htmlFor="ship-carrier" required error={errors.carrier}>
                    <input
                      id="ship-carrier"
                      className="input"
                      value={carrier}
                      onChange={(event) => setCarrier(event.target.value)}
                      disabled={shipMutation.isPending}
                      placeholder="小满模拟快递"
                      maxLength={100}
                    />
                  </Field>
                  <Field label="物流单号" htmlFor="ship-tracking" required error={errors.tracking}>
                    <input
                      id="ship-tracking"
                      className="input"
                      value={trackingNo}
                      onChange={(event) => setTrackingNo(event.target.value)}
                      disabled={shipMutation.isPending}
                      placeholder="如 DEMO-NEW-001"
                      maxLength={200}
                    />
                  </Field>
                </div>
                {apiError ? (
                  <InlineNotice tone={unknownResult ? "warning" : "danger"}>
                    {apiError}
                    {unknownResult ? (
                      <button
                        type="button"
                        className="text-action text-action--inline"
                        onClick={() => query.refetch()}
                      >
                        <RefreshCw size={13} aria-hidden="true" />
                        刷新订单状态
                      </button>
                    ) : null}
                  </InlineNotice>
                ) : null}
                <div className="modal__actions">
                  <Button variant="ghost" onClick={onClose} disabled={shipMutation.isPending}>
                    关闭
                  </Button>
                  <Button type="submit" variant="primary" loading={shipMutation.isPending}>
                    <Send size={15} aria-hidden="true" />
                    {shipMutation.isPending ? "正在发货" : "确认模拟发货"}
                  </Button>
                </div>
              </form>
            </section>
          ) : (
            <div className="order-detail__hint">
              {query.data.status === "SHIPPED"
                ? "包裹已发出，等待订单归属消费者在商城确认收货。"
                : query.data.status === "DELIVERED"
                  ? "消费者已确认收货。如需退货退款，由消费者发起售后申请后在此审核。"
                  : query.data.status === "REFUNDED"
                    ? "该订单已完成模拟退款，库存已按售后审核结果恢复。"
                    : query.data.status === "CANCELLED"
                      ? "该订单已取消，已预扣库存已恢复，不再流转。"
                      : "订单尚未支付，不能发货。"}
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
}

export function OrdersPage() {
  const [draft, setDraft] = useState({ q: "", status: "" });
  const [applied, setApplied] = useState({ q: "", status: "" });
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin-orders", applied, page],
    queryFn: () =>
      apiRequest<Page<Order>>(
        `/admin/orders${queryString({
          q: applied.q,
          status: applied.status,
          page,
          page_size: PAGE_SIZE,
        })}`,
      ),
    placeholderData: keepPreviousData,
  });

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setApplied({ q: draft.q.trim(), status: draft.status });
  }

  function resetFilters() {
    setDraft({ q: "", status: "" });
    setApplied({ q: "", status: "" });
    setPage(1);
  }

  const data = query.data;

  return (
    <div className="page">
      <PageHeading
        kicker="FULFILLMENT // 订单履约"
        title="订单管理"
        description="查看双端共享的订单事实，核对不可变商品快照与物流状态；仅已支付订单可填写物流并发货。"
      />

      <form className="filter-bar cut-card" onSubmit={applyFilters}>
        <div className="filter-field filter-field--grow">
          <label htmlFor="admin-order-search" className="sr-only">
            按订单号或用户 ID 搜索
          </label>
          <Search size={16} aria-hidden="true" />
          <input
            id="admin-order-search"
            className="input"
            value={draft.q}
            onChange={(event) => setDraft({ ...draft, q: event.target.value })}
            placeholder="搜索订单号 / 用户 ID"
            maxLength={100}
          />
        </div>
        <div className="filter-field">
          <label htmlFor="admin-order-status" className="sr-only">
            按订单状态筛选
          </label>
          <select
            id="admin-order-status"
            className="input select"
            value={draft.status}
            onChange={(event) => setDraft({ ...draft, status: event.target.value })}
          >
            {ORDER_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="filter-actions">
          <Button type="submit" variant="primary">
            <Search size={15} aria-hidden="true" />
            查询
          </Button>
          <Button variant="ghost" onClick={resetFilters}>
            <RotateCcw size={15} aria-hidden="true" />
            重置
          </Button>
        </div>
      </form>

      <section className="data-panel cut-card" aria-label="订单列表">
        <div className="data-panel__head">
          <div>
            <span className="eyebrow">ORDER LEDGER</span>
            <h2>全部订单</h2>
          </div>
          <span className="data-panel__count">
            {query.isFetching ? "正在同步…" : `共 ${data?.total ?? 0} 笔`}
          </span>
        </div>
        {query.isPending ? (
          <div className="table-state">
            <LoadingBlock lines={6} />
          </div>
        ) : query.isError ? (
          <div className="table-state">
            <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            title="没有符合条件的订单"
            description="可清空订单号/用户筛选，或切换订单状态后重新查询。"
            action={
              <Button variant="secondary" onClick={resetFilters}>
                清空筛选
              </Button>
            }
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">订单号</th>
                    <th scope="col">用户</th>
                    <th scope="col">下单时间</th>
                    <th scope="col">商品</th>
                    <th scope="col">金额</th>
                    <th scope="col">状态</th>
                    <th scope="col">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <div className="stack-cell">
                          <strong>{shortId(order.id, 10, 5)}</strong>
                          <small title={order.id}>{order.id}</small>
                        </div>
                      </td>
                      <td>{order.user_id}</td>
                      <td>
                        <span className="nowrap">{formatDateTime(order.created_at)}</span>
                      </td>
                      <td>
                        <span className="order-summary">
                          {order.items[0]?.product_name ?? "—"}
                          {order.items.length > 1 ? ` 等 ${order.items.length} 项` : ""}
                        </span>
                      </td>
                      <td>
                        <span className="price-text">{formatCny(order.total_cents)}</span>
                      </td>
                      <td>
                        <StatusBadge status={order.status} />
                      </td>
                      <td>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedId(order.id)}
                          aria-label={`查看订单 ${order.id}`}
                        >
                          <Eye size={14} aria-hidden="true" />
                          {order.status === "PAID" ? "履约 / 发货" : "查看详情"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={data.total}
              onPageChange={setPage}
            />
          </>
        )}
      </section>

      {selectedId ? (
        <OrderDetailModal
          key={selectedId}
          orderId={selectedId}
          onClose={() => setSelectedId(null)}
        />
      ) : null}

      <div className="page-footnote">
        <ClipboardList size={15} aria-hidden="true" />
        订单状态流转：待支付 → 已支付 → 已发货 → 已签收 → 已退款；待支付可取消。
      </div>
    </div>
  );
}

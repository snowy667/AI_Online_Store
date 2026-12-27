import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError, apiRequest, errorMessage, queryString } from "../api/client";
import { fetchAllCustomerAfterSales, fetchAllCustomerOrders } from "../api/catalog";
import type { AfterSale, Order, Page } from "../api/types";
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
  AFTER_SALE_STATUS_OPTIONS,
  formatCny,
  formatDateTime,
  shortId,
} from "../lib/format";

const PAGE_SIZE = 8;

function AfterSaleDetailModal({
  caseId,
  onClose,
}: {
  caseId: string;
  onClose: () => void;
}) {
  const query = useQuery({
    queryKey: ["after-sale", caseId],
    queryFn: () => apiRequest<AfterSale>(`/after-sales/${caseId}`),
  });
  const record = query.data;
  const orderQuery = useQuery({
    queryKey: ["order", record?.order_id ?? "pending"],
    queryFn: () => apiRequest<Order>(`/orders/${record?.order_id}`),
    enabled: Boolean(record?.order_id),
  });
  const order = orderQuery.data;

  return (
    <Modal open onClose={onClose} title="售后详情" eyebrow={`AFTER-SALES // ${shortId(caseId, 8, 4)}`} size="md">
      {query.isPending ? (
        <LoadingBlock lines={7} />
      ) : query.isError || !record ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
      ) : (
        <div className="after-detail">
          <div className="after-detail__banner">
            <div>
              <span className="eyebrow">CASE OBJECT</span>
              <h3>{record.id}</h3>
              <p>提交于 {formatDateTime(record.created_at)}</p>
            </div>
            <StatusBadge status={record.status} />
          </div>

          <div className="after-detail__facts">
            <div>
              <span>关联订单</span>
              <Link to={`/orders/${record.order_id}`} onClick={onClose}>
                {record.order_id}
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>
            <div>
              <span>当前订单状态</span>
              {order ? (
                <StatusBadge status={order.status} />
              ) : orderQuery.isError ? (
                <small>读取失败</small>
              ) : (
                <small>正在读取…</small>
              )}
            </div>
            <div>
              <span>订单金额</span>
              <strong>{order ? formatCny(order.total_cents) : "—"}</strong>
            </div>
          </div>

          <div className="after-reason-block">
            <span>申请原因</span>
            <p>{record.reason}</p>
          </div>

          <ol className="after-progress">
            <li className="after-progress__step after-progress__step--done">
              <span className="after-progress__icon">
                <CheckCircle2 size={19} aria-hidden="true" />
              </span>
              <div>
                <div className="after-progress__head">
                  <strong>售后申请已提交</strong>
                  <time dateTime={record.created_at}>{formatDateTime(record.created_at)}</time>
                </div>
                <p>工单已绑定订单与归属消费者，等待售后专员审核。</p>
              </div>
            </li>
            <li
              className={`after-progress__step ${
                record.status === "PENDING"
                  ? "after-progress__step--current"
                  : record.status === "REJECTED"
                    ? "after-progress__step--rejected"
                    : "after-progress__step--done"
              }`}
            >
              <span className="after-progress__icon">
                {record.status === "PENDING" ? (
                  <Clock size={19} aria-hidden="true" />
                ) : record.status === "REJECTED" ? (
                  <XCircle size={19} aria-hidden="true" />
                ) : (
                  <CheckCircle2 size={19} aria-hidden="true" />
                )}
              </span>
              <div>
                <div className="after-progress__head">
                  <strong>
                    {record.status === "PENDING"
                      ? "等待平台审核"
                      : record.status === "APPROVED"
                        ? "审核已批准"
                        : "审核已拒绝"}
                  </strong>
                  {record.reviewed_at ? (
                    <time dateTime={record.reviewed_at}>{formatDateTime(record.reviewed_at)}</time>
                  ) : null}
                </div>
                <p>
                  {record.status === "PENDING"
                    ? "售后专员会核对订单与申请原因，审核结果会在这里显示。"
                    : record.decision_reason ?? "未填写审核说明"}
                </p>
                {record.status !== "PENDING" ? (
                  <dl className="after-progress__facts">
                    <div>
                      <dt>审核人</dt>
                      <dd>{record.reviewer_id ?? "—"}</dd>
                    </div>
                    <div>
                      <dt>审核时间</dt>
                      <dd>{formatDateTime(record.reviewed_at)}</dd>
                    </div>
                  </dl>
                ) : null}
              </div>
            </li>
            <li
              className={`after-progress__step ${
                record.status === "APPROVED"
                  ? "after-progress__step--done"
                  : record.status === "REJECTED"
                    ? "after-progress__step--muted"
                    : "after-progress__step--pending"
              }`}
            >
              <span className="after-progress__icon">
                {record.status === "APPROVED" ? (
                  <RotateCcw size={19} aria-hidden="true" />
                ) : record.status === "REJECTED" ? (
                  <XCircle size={19} aria-hidden="true" />
                ) : (
                  <Circle size={19} aria-hidden="true" />
                )}
              </span>
              <div>
                <div className="after-progress__head">
                  <strong>
                    {record.status === "APPROVED"
                      ? "模拟退款完成 · 库存已恢复"
                      : record.status === "REJECTED"
                        ? "未发生退款"
                        : "退款与库存恢复"}
                  </strong>
                </div>
                <p>
                  {record.status === "APPROVED"
                    ? "订单已变更为已退款，库存按订单快照恢复一次；订单金额与商品名称不会改写。"
                    : record.status === "REJECTED"
                      ? "订单保持已签收，库存不变；同一订单不能再次申请售后。"
                      : "如果审核批准，将完成模拟退款并按商品快照恢复库存；如果拒绝，订单与库存保持不变。"}
                </p>
              </div>
            </li>
          </ol>

          <div className="modal__actions">
            <Button variant="secondary" onClick={onClose}>
              关闭
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function AfterSalesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const preselectedOrderId = searchParams.get("order_id") ?? "";
  const [selectedOrderId, setSelectedOrderId] = useState(preselectedOrderId);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ order?: string; reason?: string }>({});
  const [apiError, setApiError] = useState("");
  const [unknownResult, setUnknownResult] = useState(false);
  const [filterStatus, setFilterStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const toast = useToast();

  const ordersAllQuery = useQuery({
    queryKey: ["orders-all"],
    queryFn: ({ signal }) => fetchAllCustomerOrders(signal),
  });
  const casesAllQuery = useQuery({
    queryKey: ["after-sales-all"],
    queryFn: ({ signal }) => fetchAllCustomerAfterSales(signal),
  });
  const listQuery = useQuery({
    queryKey: ["after-sales", filterStatus, page],
    queryFn: () =>
      apiRequest<Page<AfterSale>>(
        `/after-sales${queryString({ status: filterStatus, page, page_size: PAGE_SIZE })}`,
      ),
    placeholderData: keepPreviousData,
  });

  const eligibleOrders = useMemo(() => {
    const orders = ordersAllQuery.data ?? [];
    const cases = casesAllQuery.data ?? [];
    const usedOrderIds = new Set(cases.map((item) => item.order_id));
    return orders.filter(
      (order) => order.status === "DELIVERED" && !usedOrderIds.has(order.id),
    );
  }, [ordersAllQuery.data, casesAllQuery.data]);
  const orderMap = useMemo(
    () => new Map((ordersAllQuery.data ?? []).map((order) => [order.id, order])),
    [ordersAllQuery.data],
  );
  const selectedOrder = eligibleOrders.find((order) => order.id === selectedOrderId) ?? null;
  const eligibilityLoaded = Boolean(ordersAllQuery.data && casesAllQuery.data);
  const preselectUnavailable =
    Boolean(preselectedOrderId) &&
    eligibilityLoaded &&
    !eligibleOrders.some((order) => order.id === preselectedOrderId);

  useEffect(() => {
    if (!eligibilityLoaded) return;
    if (selectedOrderId && !eligibleOrders.some((order) => order.id === selectedOrderId)) {
      setSelectedOrderId("");
    }
  }, [eligibilityLoaded, eligibleOrders, selectedOrderId]);

  useEffect(() => {
    if (!eligibilityLoaded || selectedOrderId) return;
    if (preselectedOrderId && eligibleOrders.some((order) => order.id === preselectedOrderId)) {
      setSelectedOrderId(preselectedOrderId);
    }
  }, [eligibilityLoaded, eligibleOrders, preselectedOrderId, selectedOrderId]);

  const applyMutation = useMutation({
    mutationFn: (payload: { order_id: string; reason: string }) =>
      apiRequest<AfterSale>("/after-sales", { method: "POST", body: payload }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["after-sales"] });
      queryClient.invalidateQueries({ queryKey: ["after-sales-all"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["orders-all"] });
      setReason("");
      setErrors({});
      setApiError("");
      setUnknownResult(false);
      setSelectedOrderId("");
      if (searchParams.has("order_id")) {
        const next = new URLSearchParams(searchParams);
        next.delete("order_id");
        setSearchParams(next, { replace: true });
      }
      toast.push("售后申请已提交，等待售后专员审核");
      setSelectedCaseId(created.id);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) return;
      if (error instanceof ApiError && error.status === 0) {
        setUnknownResult(true);
        setApiError(
          "申请结果未知。已刷新售后列表与订单，请先确认是否已生成工单，不要重复提交；系统不会自动重试。",
        );
      } else {
        setUnknownResult(false);
        setApiError(errorMessage(error));
        if (error instanceof ApiError && (error.status === 409 || error.status === 404)) {
          setSelectedOrderId("");
        }
      }
      queryClient.invalidateQueries({ queryKey: ["after-sales"] });
      queryClient.invalidateQueries({ queryKey: ["after-sales-all"] });
      queryClient.invalidateQueries({ queryKey: ["orders-all"] });
    },
  });

  function handleApply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: { order?: string; reason?: string } = {};
    if (!selectedOrderId) nextErrors.order = "请选择一笔可申请售后的已签收订单";
    if (!reason.trim()) nextErrors.reason = "请填写售后原因";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setApiError("");
    setUnknownResult(false);
    applyMutation.mutate({ order_id: selectedOrderId, reason: reason.trim() });
  }

  async function recheckAfterUnknown() {
    await Promise.all([ordersAllQuery.refetch(), casesAllQuery.refetch(), listQuery.refetch()]);
    setUnknownResult(false);
    setApiError("");
  }

  const data = listQuery.data;
  const eligibilityError = ordersAllQuery.isError || casesAllQuery.isError;
  const eligibilityPending = ordersAllQuery.isPending || casesAllQuery.isPending;

  return (
    <div className="store-page">
      <PageHeading
        kicker="AFTER-SALES // 售后中心"
        title="售后与退款进度"
        description="已签收订单可申请整单退货退款。每一单仅可申请一次；提交后由售后专员审核，结果、原因与时间会清楚显示。"
      />

      <div className="after-layout">
        <section className="after-apply cut-card" aria-label="申请售后">
          <div className="section-title-row">
            <div>
              <span className="eyebrow">NEW REQUEST</span>
              <h2>申请整单售后</h2>
            </div>
            <span className="section-mark" aria-hidden="true">
              <ShieldCheck size={19} />
            </span>
          </div>
          <div className="after-apply__steps" aria-label="售后流程">
            <span><i>01</i>提交原因</span>
            <span><i>02</i>平台审核</span>
            <span><i>03</i>查看结果</span>
          </div>

          {preselectUnavailable ? (
            <InlineNotice tone="warning">
              所选订单当前不可申请售后：可能尚未签收、已经申请过售后，或订单状态已变化。
            </InlineNotice>
          ) : null}

          {eligibilityError ? (
            <ErrorState
              message={errorMessage(ordersAllQuery.error ?? casesAllQuery.error)}
              onRetry={() => {
                ordersAllQuery.refetch();
                casesAllQuery.refetch();
              }}
            />
          ) : eligibilityPending ? (
            <LoadingBlock lines={5} />
          ) : eligibleOrders.length === 0 ? (
            <InlineNotice tone="info">
              暂无可申请售后的已签收订单。订单确认收货且没有售后记录后，会出现在这里。
              <Link to="/orders" className="text-action text-action--inline">
                查看我的订单
              </Link>
            </InlineNotice>
          ) : (
            <form onSubmit={handleApply} noValidate>
              <Field label="选择已签收订单" htmlFor="after-order-select" required error={errors.order}>
                <select
                  id="after-order-select"
                  className="input select"
                  value={selectedOrderId}
                  onChange={(event) => {
                    setSelectedOrderId(event.target.value);
                    setErrors({ ...errors, order: undefined });
                    setApiError("");
                    setUnknownResult(false);
                  }}
                  disabled={applyMutation.isPending || unknownResult}
                >
                  <option value="">请选择要申请售后的订单</option>
                  {eligibleOrders.map((order) => (
                    <option key={order.id} value={order.id}>
                      {order.id} · {formatCny(order.total_cents)} · {order.items.map((item) => item.product_name).join("、")}
                    </option>
                  ))}
                </select>
              </Field>

              {selectedOrder ? (
                <div className="after-order-summary">
                  <div className="after-order-summary__head">
                    <div>
                      <span className="eyebrow">SELECTED ORDER</span>
                      <strong>{selectedOrder.id}</strong>
                      <small>下单于 {formatDateTime(selectedOrder.created_at)}</small>
                    </div>
                    <div>
                      <small>订单金额</small>
                      <strong>{formatCny(selectedOrder.total_cents)}</strong>
                    </div>
                  </div>
                  <ul>
                    {selectedOrder.items.map((item) => (
                      <li key={item.id}>
                        <span>{item.product_name} · {item.sku_name}</span>
                        <span>× {item.quantity}</span>
                      </li>
                    ))}
                  </ul>
                  {selectedOrder.shipment?.delivered_at ? (
                    <p>
                      <PackageCheck size={14} aria-hidden="true" />
                      已于 {formatDateTime(selectedOrder.shipment.delivered_at)} 确认收货
                    </p>
                  ) : null}
                </div>
              ) : null}

              <Field
                label="售后原因"
                htmlFor="after-reason"
                required
                error={errors.reason}
                hint="请说明商品不符合预期的具体情况，审核原因同样会展示给你。"
              >
                <textarea
                  id="after-reason"
                  className="input textarea"
                  rows={4}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="例如：商品包装破损、规格与描述不符等"
                  maxLength={2000}
                  disabled={applyMutation.isPending || unknownResult}
                />
              </Field>

              {apiError ? (
                <InlineNotice tone={unknownResult ? "warning" : "danger"}>
                  {apiError}
                  {unknownResult ? (
                    <button
                      type="button"
                      className="text-action text-action--inline"
                      onClick={recheckAfterUnknown}
                    >
                      <RefreshCw size={13} aria-hidden="true" />
                      我已核对，重新检查
                    </button>
                  ) : null}
                </InlineNotice>
              ) : null}

              <Button
                type="submit"
                variant="primary"
                className="btn--block btn--tall"
                loading={applyMutation.isPending}
                disabled={unknownResult || !selectedOrder}
              >
                <ShieldCheck size={18} aria-hidden="true" />
                {applyMutation.isPending ? "正在提交申请" : "提交售后申请"}
              </Button>
              <p className="after-apply__note">
                提交即代表申请整单退货退款。审核批准后会完成模拟退款并恢复库存一次；拒绝后订单保持已签收且不可再次申请。
              </p>
            </form>
          )}
        </section>

        <section className="after-history" aria-label="我的售后记录">
          <div className="section-title-row">
            <div>
              <span className="eyebrow">CASE HISTORY</span>
              <h2>我的售后</h2>
            </div>
            <span className="muted-note">
              {listQuery.isFetching ? "正在同步…" : `共 ${data?.total ?? 0} 条`}
            </span>
          </div>
          <div className="chip-filter chip-filter--plain" role="group" aria-label="按售后状态筛选">
            {AFTER_SALE_STATUS_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`filter-chip ${filterStatus === option.value ? "is-active" : ""}`}
                aria-pressed={filterStatus === option.value}
                onClick={() => {
                  setFilterStatus(option.value);
                  setPage(1);
                }}
              >
                {option.label}
              </button>
            ))}
            {filterStatus ? (
              <button
                type="button"
                className="filter-chip filter-chip--reset"
                onClick={() => {
                  setFilterStatus("");
                  setPage(1);
                }}
              >
                <RotateCcw size={13} aria-hidden="true" />
                清空筛选
              </button>
            ) : null}
          </div>

          {listQuery.isPending ? (
            <div className="panel-padding cut-card">
              <LoadingBlock lines={6} />
            </div>
          ) : listQuery.isError ? (
            <ErrorState message={errorMessage(listQuery.error)} onRetry={() => listQuery.refetch()} />
          ) : !data || data.items.length === 0 ? (
            <div className="cut-card">
              <EmptyState
                title={filterStatus ? "这个状态下没有售后记录" : "还没有售后记录"}
                description={
                  filterStatus
                    ? "清空筛选查看全部售后工单，或切换其他状态。"
                    : "当已签收订单需要退货退款时，可在左侧提交申请，进度会显示在这里。"
                }
                action={
                  filterStatus ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setFilterStatus("");
                        setPage(1);
                      }}
                    >
                      清空筛选
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <div className="after-cards">
                {data.items.map((item) => {
                  const order = orderMap.get(item.order_id);
                  return (
                    <article className="after-card cut-card" key={item.id}>
                      <header className="after-card__head">
                        <div>
                          <span className="eyebrow">CASE // {shortId(item.id, 8, 4)}</span>
                          <strong>{item.id}</strong>
                        </div>
                        <StatusBadge status={item.status} />
                      </header>
                      <div className="after-card__body">
                        <div>
                          <span>关联订单</span>
                          <Link to={`/orders/${item.order_id}`}>
                            {item.order_id}
                            {order ? <small> · {formatCny(order.total_cents)}</small> : null}
                          </Link>
                        </div>
                        <div>
                          <span>申请时间</span>
                          <strong>{formatDateTime(item.created_at)}</strong>
                        </div>
                        <div className="after-card__reason">
                          <span>申请原因</span>
                          <p>{item.reason}</p>
                        </div>
                        <div className="after-card__decision">
                          <span>审核结果</span>
                          <p>
                            {item.status === "PENDING"
                              ? "等待售后专员审核"
                              : `${item.status === "APPROVED" ? "批准" : "拒绝"} · ${item.decision_reason ?? "未填写说明"}`}
                          </p>
                          {item.reviewed_at ? (
                            <small>审核于 {formatDateTime(item.reviewed_at)}</small>
                          ) : null}
                        </div>
                      </div>
                      <footer className="after-card__foot">
                        <span>
                          {item.status === "APPROVED"
                            ? "订单已退款，库存已恢复"
                            : item.status === "REJECTED"
                              ? "订单保持已签收，不可再次申请"
                              : "审核结果会在订单与售后中心同步"}
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedCaseId(item.id)}
                        >
                          查看进度
                          <ArrowRight size={14} aria-hidden="true" />
                        </Button>
                      </footer>
                    </article>
                  );
                })}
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
      </div>

      {selectedCaseId ? (
        <AfterSaleDetailModal
          key={selectedCaseId}
          caseId={selectedCaseId}
          onClose={() => setSelectedCaseId(null)}
        />
      ) : null}
    </div>
  );
}

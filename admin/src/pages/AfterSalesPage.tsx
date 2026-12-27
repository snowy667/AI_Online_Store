import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  BadgeCheck,
  Eye,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiError, apiRequest, errorMessage, queryString } from "../api/client";
import type { AfterSale, Page, ReviewDecision } from "../api/types";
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
  formatDateTime,
  shortId,
} from "../lib/format";

const PAGE_SIZE = 20;

function ReviewModal({
  caseId,
  onClose,
}: {
  caseId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [decision, setDecision] = useState<ReviewDecision | "">("");
  const [reason, setReason] = useState("");
  const [step, setStep] = useState<"form" | "confirm">("form");
  const [errors, setErrors] = useState<{ decision?: string; reason?: string }>({});
  const [apiError, setApiError] = useState("");
  const [unknownResult, setUnknownResult] = useState(false);

  const query = useQuery({
    queryKey: ["admin-after-sale", caseId],
    queryFn: () => apiRequest<AfterSale>(`/admin/after-sales/${caseId}`),
  });

  const reviewMutation = useMutation({
    mutationFn: (payload: { decision: ReviewDecision; reason: string }) =>
      apiRequest<AfterSale>(`/admin/after-sales/${caseId}/review`, {
        method: "POST",
        body: payload,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["admin-after-sale", caseId], updated);
      queryClient.invalidateQueries({ queryKey: ["admin-after-sales"] });
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      queryClient.invalidateQueries({ queryKey: ["admin-inventory"] });
      setStep("form");
      setApiError("");
      setUnknownResult(false);
      toast.push(
        updated.status === "APPROVED"
          ? "已批准售后：订单已模拟退款，库存已恢复一次"
          : "已拒绝售后：订单保持已签收，库存不变",
      );
    },
    onError: async (error) => {
      setStep("form");
      if (error instanceof ApiError && error.status === 0) {
        setUnknownResult(true);
        setApiError("审核结果未知。已刷新工单和订单状态，请先确认结果，系统不会自动重试。");
      } else {
        setUnknownResult(false);
        setApiError(errorMessage(error));
      }
      await query.refetch();
      queryClient.invalidateQueries({ queryKey: ["admin-after-sales"] });
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      queryClient.invalidateQueries({ queryKey: ["admin-inventory"] });
    },
  });

  function goToConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: { decision?: string; reason?: string } = {};
    if (decision !== "APPROVED" && decision !== "REJECTED") {
      nextErrors.decision = "请选择批准或拒绝";
    }
    if (!reason.trim()) nextErrors.reason = "请填写审核原因";
    setErrors(nextErrors);
    setApiError("");
    setUnknownResult(false);
    if (Object.keys(nextErrors).length > 0) return;
    setStep("confirm");
  }

  function submitReview() {
    if (decision !== "APPROVED" && decision !== "REJECTED") return;
    setApiError("");
    reviewMutation.mutate({ decision, reason: reason.trim() });
  }

  const current = query.data;
  const isApprove = decision === "APPROVED";

  return (
    <Modal
      open
      onClose={() => {
        if (!reviewMutation.isPending) onClose();
      }}
      title="售后审核"
      eyebrow={`AFTER-SALES // ${caseId}`}
      size="lg"
    >
      {query.isPending ? (
        <LoadingBlock lines={7} />
      ) : query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
      ) : current ? (
        <div className="review-detail">
          <div className="review-banner">
            <div>
              <span className="eyebrow">CASE OBJECT</span>
              <h3>{current.id}</h3>
              <p>
                订单 {current.order_id} · 申请人 {current.user_id} · {formatDateTime(current.created_at)}
              </p>
            </div>
            <StatusBadge status={current.status} />
          </div>

          <div className="review-reason-block">
            <span>消费者申请原因</span>
            <p>{current.reason}</p>
          </div>

          {current.status !== "PENDING" ? (
            <section className="review-result">
              <div className="section-heading section-heading--compact">
                <div>
                  <p className="eyebrow">REVIEW RESULT</p>
                  <h3>审核结果</h3>
                </div>
                <StatusBadge status={current.status} />
              </div>
              <dl className="review-facts">
                <div>
                  <dt>审核决定</dt>
                  <dd>{current.status === "APPROVED" ? "批准并模拟退款" : "拒绝申请"}</dd>
                </div>
                <div>
                  <dt>审核原因</dt>
                  <dd>{current.decision_reason ?? "—"}</dd>
                </div>
                <div>
                  <dt>审核人</dt>
                  <dd>{current.reviewer_id ?? "—"}</dd>
                </div>
                <div>
                  <dt>审核时间</dt>
                  <dd>{formatDateTime(current.reviewed_at)}</dd>
                </div>
              </dl>
              <InlineNotice tone={current.status === "APPROVED" ? "success" : "info"}>
                {current.status === "APPROVED"
                  ? "该工单已批准：订单已变更为已退款，库存已按订单明细恢复一次。"
                  : "该工单已拒绝：订单保持已签收，库存未变化；同一订单不能再次申请售后。"}
              </InlineNotice>
              <div className="modal__actions">
                <Button variant="secondary" onClick={onClose}>
                  关闭
                </Button>
              </div>
            </section>
          ) : step === "form" ? (
            <form onSubmit={goToConfirm} noValidate>
              <fieldset className="decision-group">
                <legend>审核决定</legend>
                <label className={`decision-card decision-card--approve ${decision === "APPROVED" ? "is-selected" : ""}`}>
                  <input
                    type="radio"
                    name="decision"
                    value="APPROVED"
                    checked={decision === "APPROVED"}
                    onChange={() => setDecision("APPROVED")}
                    disabled={reviewMutation.isPending}
                  />
                  <span className="decision-card__icon">
                    <BadgeCheck size={22} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>批准并模拟退款</strong>
                    <small>订单变为已退款，按快照数量恢复全部 SKU 库存一次</small>
                  </span>
                </label>
                <label className={`decision-card decision-card--reject ${decision === "REJECTED" ? "is-selected" : ""}`}>
                  <input
                    type="radio"
                    name="decision"
                    value="REJECTED"
                    checked={decision === "REJECTED"}
                    onChange={() => setDecision("REJECTED")}
                    disabled={reviewMutation.isPending}
                  />
                  <span className="decision-card__icon">
                    <XCircle size={22} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>拒绝申请</strong>
                    <small>订单保持已签收，库存不变；该订单不可再次申请售后</small>
                  </span>
                </label>
                {errors.decision ? (
                  <p className="field__error" role="alert">
                    {errors.decision}
                  </p>
                ) : null}
              </fieldset>

              <Field label="审核原因" htmlFor="review-reason" required error={errors.reason}>
                <textarea
                  id="review-reason"
                  className="input textarea"
                  rows={3}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder={
                    decision === "REJECTED"
                      ? "说明拒绝依据，将展示给消费者"
                      : "说明收货核验或退款依据，将展示给消费者"
                  }
                  maxLength={2000}
                  disabled={reviewMutation.isPending}
                />
              </Field>

              <div className="audit-hint">
                <ShieldAlert size={17} aria-hidden="true" />
                <p>
                  审核、订单状态、模拟退款与库存恢复在同一事务中完成。提交前还会进行一次结果确认。
                </p>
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
                      刷新审核状态
                    </button>
                  ) : null}
                </InlineNotice>
              ) : null}
              <div className="modal__actions">
                <Button variant="ghost" onClick={onClose} disabled={reviewMutation.isPending}>
                  暂不处理
                </Button>
                <Button
                  type="submit"
                  variant={decision === "REJECTED" ? "secondary" : "primary"}
                  disabled={!decision}
                >
                  下一步：确认审核
                </Button>
              </div>
            </form>
          ) : (
            <section className="review-confirm">
              <p className="eyebrow">FINAL CONFIRMATION</p>
              <h3>{isApprove ? "确认批准该售后申请？" : "确认拒绝该售后申请？"}</h3>
              <p className="review-confirm__lead">
                {isApprove
                  ? `确认为订单 ${current.order_id} 批准整单退货退款。提交后订单将变为已退款，库存按快照恢复一次，模拟退款立即完成。`
                  : `确认为订单 ${current.order_id} 拒绝本次售后。提交后工单变为已拒绝，订单保持已签收、库存不变，且不可再次申请。`}
              </p>
              <dl className="review-facts">
                <div>
                  <dt>业务对象</dt>
                  <dd>工单 {current.id} / 订单 {current.order_id}</dd>
                </div>
                <div>
                  <dt>审核决定</dt>
                  <dd>{isApprove ? "批准并模拟退款" : "拒绝申请"}</dd>
                </div>
                <div>
                  <dt>审核原因</dt>
                  <dd>{reason.trim()}</dd>
                </div>
                <div>
                  <dt>库存影响</dt>
                  <dd>{isApprove ? "按订单快照恢复一次" : "不变"}</dd>
                </div>
              </dl>
              {apiError ? (
                <InlineNotice tone={unknownResult ? "warning" : "danger"}>
                  {apiError}
                </InlineNotice>
              ) : null}
              <div className="modal__actions">
                <Button
                  variant="ghost"
                  onClick={() => setStep("form")}
                  disabled={reviewMutation.isPending}
                >
                  返回修改
                </Button>
                <Button
                  variant={isApprove ? "primary" : "danger"}
                  onClick={submitReview}
                  loading={reviewMutation.isPending}
                >
                  {reviewMutation.isPending
                    ? "正在提交审核"
                    : isApprove
                      ? "确认批准并退款"
                      : "确认拒绝申请"}
                </Button>
              </div>
            </section>
          )}
        </div>
      ) : null}
    </Modal>
  );
}

export function AfterSalesPage() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin-after-sales", status, page],
    queryFn: () =>
      apiRequest<Page<AfterSale>>(
        `/admin/after-sales${queryString({
          status,
          page,
          page_size: PAGE_SIZE,
        })}`,
      ),
    placeholderData: keepPreviousData,
  });

  function resetFilters() {
    setStatus("");
    setPage(1);
  }

  const data = query.data;

  return (
    <div className="page">
      <PageHeading
        kicker="AFTER-SALES // 售后工单"
        title="售后审核"
        description="仅已签收订单可申请整单退货退款，同一订单最多一条工单。批准会模拟退款并恢复库存，拒绝不改订单与库存。"
      />

      <div className="filter-bar cut-card">
        <div className="filter-field filter-field--grow">
          <label htmlFor="after-sale-status" className="sr-only">
            按售后状态筛选
          </label>
          <select
            id="after-sale-status"
            className="input select"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            {AFTER_SALE_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        {status ? (
          <div className="filter-actions">
            <Button variant="ghost" onClick={resetFilters}>
              <RotateCcw size={15} aria-hidden="true" />
              清空筛选
            </Button>
          </div>
        ) : null}
      </div>

      <section className="data-panel cut-card" aria-label="售后工单列表">
        <div className="data-panel__head">
          <div>
            <span className="eyebrow">CASE LEDGER</span>
            <h2>售后工单</h2>
          </div>
          <span className="data-panel__count">
            {query.isFetching ? "正在同步…" : `共 ${data?.total ?? 0} 条`}
          </span>
        </div>
        {query.isPending ? (
          <div className="table-state">
            <LoadingBlock lines={5} />
          </div>
        ) : query.isError ? (
          <div className="table-state">
            <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            title={status ? "该状态下没有售后工单" : "暂无售后工单"}
            description={
              status
                ? "可清空筛选查看全部售后工单；消费者可在已签收订单中发起申请。"
                : "当消费者在商城对已签收订单申请整单退货退款后，工单会出现在这里。"
            }
            action={
              status ? (
                <Button variant="secondary" onClick={resetFilters}>
                  清空筛选
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">工单号</th>
                    <th scope="col">订单号</th>
                    <th scope="col">申请人</th>
                    <th scope="col">申请原因</th>
                    <th scope="col">创建时间</th>
                    <th scope="col">状态</th>
                    <th scope="col">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="stack-cell">
                          <strong>{shortId(item.id, 8, 4)}</strong>
                          <small title={item.id}>{item.id}</small>
                        </div>
                      </td>
                      <td>{item.order_id}</td>
                      <td>{item.user_id}</td>
                      <td>
                        <span className="reason-cell" title={item.reason}>
                          {item.reason}
                        </span>
                      </td>
                      <td>
                        <span className="nowrap">{formatDateTime(item.created_at)}</span>
                      </td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        <Button
                          variant={item.status === "PENDING" ? "primary" : "secondary"}
                          size="sm"
                          onClick={() => setSelectedId(item.id)}
                          aria-label={`${item.status === "PENDING" ? "审核" : "查看"}售后工单 ${item.id}`}
                        >
                          {item.status === "PENDING" ? (
                            <ShieldAlert size={14} aria-hidden="true" />
                          ) : (
                            <Eye size={14} aria-hidden="true" />
                          )}
                          {item.status === "PENDING" ? "审核" : "查看"}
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
        <ReviewModal
          key={selectedId}
          caseId={selectedId}
          onClose={() => setSelectedId(null)}
        />
      ) : null}
    </div>
  );
}

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ArrowRight, History, RotateCcw, Save, Search, SlidersHorizontal } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiError, apiRequest, errorMessage, queryString } from "../api/client";
import type { Page, SKU } from "../api/types";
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
  StockBadge,
  useToast,
} from "../components/ui";
import { formatCny } from "../lib/format";

const PAGE_SIZE = 20;

function StockAdjustModal({
  sku,
  onClose,
}: {
  sku: SKU;
  onClose: () => void;
}) {
  const [stockValue, setStockValue] = useState(String(sku.stock));
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ stock?: string; reason?: string }>({});
  const [apiError, setApiError] = useState("");
  const queryClient = useQueryClient();
  const toast = useToast();

  const numericStock = /^\d+$/.test(stockValue.trim()) ? Number(stockValue) : null;
  const delta = numericStock === null ? null : numericStock - sku.stock;

  const mutation = useMutation({
    mutationFn: (payload: { stock: number; reason: string }) =>
      apiRequest<{ sku_id: string; stock: number }>(`/admin/skus/${sku.id}/stock`, {
        method: "PUT",
        body: payload,
      }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["admin-inventory"] });
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      toast.push(`「${sku.name}」库存已更新为 ${result.stock}，已记录调整原因与操作者`);
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 0) {
        setApiError("库存调整结果未知，已刷新库存台账，请先核对后再决定是否重试。");
        queryClient.invalidateQueries({ queryKey: ["admin-inventory"] });
      } else {
        setApiError(errorMessage(error));
      }
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: { stock?: string; reason?: string } = {};
    if (numericStock === null || numericStock > 2_147_483_647) {
      nextErrors.stock = "请输入非负整数库存";
    }
    if (!reason.trim()) nextErrors.reason = "请填写库存调整原因，便于审计留痕";
    setErrors(nextErrors);
    setApiError("");
    if (Object.keys(nextErrors).length > 0 || numericStock === null) return;
    mutation.mutate({ stock: numericStock, reason: reason.trim() });
  }

  return (
    <Modal open onClose={onClose} title="调整可售库存" eyebrow={`INVENTORY // ${sku.id}`} size="md">
      <div className="stock-target">
        <div>
          <small>SKU</small>
          <strong>{sku.name}</strong>
          <span>{sku.id} · {sku.product_id}</span>
        </div>
        <div className="tag-list">
          {Object.entries(sku.attributes).map(([key, value]) => (
            <span className="tag" key={key}>
              {key} · {value}
            </span>
          ))}
        </div>
      </div>
      <form onSubmit={handleSubmit} noValidate>
        <div className="stock-compare">
          <div>
            <small>当前库存</small>
            <strong>{sku.stock}</strong>
          </div>
          <ArrowRight size={20} aria-hidden="true" />
          <div>
            <small>调整后库存</small>
            <strong>{numericStock === null ? "—" : numericStock}</strong>
          </div>
          <div className={`stock-delta ${delta === 0 ? "stock-delta--zero" : ""}`}>
            <small>绝对量变化</small>
            <strong>
              {delta === null ? "—" : delta === 0 ? "无变化" : `${delta > 0 ? "+" : ""}${delta}`}
            </strong>
          </div>
        </div>
        <Field
          label="新的可售库存（绝对值）"
          htmlFor="stock-new-value"
          required
          error={errors.stock}
          hint="这里填写调整后的总库存，不是在当前库存上累加。"
        >
          <input
            id="stock-new-value"
            className="input input--numeric"
            type="number"
            min={0}
            step={1}
            value={stockValue}
            onChange={(event) => setStockValue(event.target.value)}
            disabled={mutation.isPending}
          />
        </Field>
        <Field label="调整原因" htmlFor="stock-reason" required error={errors.reason}>
          <textarea
            id="stock-reason"
            className="input textarea"
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="例如：到货入库、盘点修正、破损核销"
            maxLength={500}
            disabled={mutation.isPending}
          />
        </Field>
        <div className="audit-hint">
          <History size={17} aria-hidden="true" />
          <p>
            提交后将记录库存变化差额、原因、操作者（{sku.id} 的操作账号）与时间，流水只追加、不可在界面修改。
          </p>
        </div>
        {apiError ? <InlineNotice tone="danger">{apiError}</InlineNotice> : null}
        <div className="modal__actions">
          <Button variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            取消
          </Button>
          <Button type="submit" variant="primary" loading={mutation.isPending}>
            <Save size={15} aria-hidden="true" />
            {mutation.isPending ? "正在保存" : "确认调整库存"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function InventoryPage() {
  const [draftQ, setDraftQ] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<SKU | null>(null);

  const query = useQuery({
    queryKey: ["admin-inventory", q, page],
    queryFn: () =>
      apiRequest<Page<SKU>>(
        `/admin/inventory${queryString({ q, page, page_size: PAGE_SIZE })}`,
      ),
    placeholderData: keepPreviousData,
  });

  function applyFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setQ(draftQ.trim());
  }

  function resetFilter() {
    setDraftQ("");
    setQ("");
    setPage(1);
  }

  const data = query.data;

  return (
    <div className="page">
      <PageHeading
        kicker="INVENTORY // 可售库存台账"
        title="库存管理"
        description="查询 SKU 规格、价格与实时可售库存。库存调整按绝对值写入，并记录差额、原因与操作者。"
      />

      <div className="ledger-note cut-card">
        <SlidersHorizontal size={18} aria-hidden="true" />
        <p>
          <strong>库存规则</strong>
          下单预扣、取消或售后退款恢复均与订单/售后状态处于同一事务；人工调整使用绝对值，不允许负库存。
        </p>
      </div>

      <form className="filter-bar cut-card" onSubmit={applyFilter}>
        <div className="filter-field filter-field--grow">
          <label htmlFor="inventory-search" className="sr-only">
            按 SKU ID 或规格名称筛选库存
          </label>
          <Search size={16} aria-hidden="true" />
          <input
            id="inventory-search"
            className="input"
            value={draftQ}
            onChange={(event) => setDraftQ(event.target.value)}
            placeholder="库存筛选：输入 SKU ID 或规格名称"
            maxLength={100}
          />
        </div>
        <div className="filter-actions">
          <Button type="submit" variant="primary">
            <Search size={15} aria-hidden="true" />
            查询
          </Button>
          <Button variant="ghost" onClick={resetFilter}>
            <RotateCcw size={15} aria-hidden="true" />
            重置
          </Button>
        </div>
      </form>

      <section className="data-panel cut-card" aria-label="库存列表">
        <div className="data-panel__head">
          <div>
            <span className="eyebrow">STOCK LEDGER</span>
            <h2>可售库存</h2>
          </div>
          <span className="data-panel__count">
            {query.isFetching ? "正在同步…" : `共 ${data?.total ?? 0} 个 SKU`}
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
            title="没有匹配的 SKU"
            description="尝试清空筛选，或使用完整的 SKU ID / 规格名称重新查询。"
            action={
              <Button variant="secondary" onClick={resetFilter}>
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
                    <th scope="col">SKU</th>
                    <th scope="col">规格属性</th>
                    <th scope="col">销售价</th>
                    <th scope="col">可售库存</th>
                    <th scope="col">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((sku) => (
                    <tr key={sku.id}>
                      <td>
                        <div className="stack-cell">
                          <strong>{sku.name}</strong>
                          <small>{sku.id} · 商品 {sku.product_id}</small>
                        </div>
                      </td>
                      <td>
                        <div className="tag-list">
                          {Object.entries(sku.attributes).map(([key, value]) => (
                            <span className="tag" key={key}>
                              {key} · {value}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <span className="price-text">{formatCny(sku.price_cents)}</span>
                      </td>
                      <td>
                        <StockBadge stock={sku.stock} />
                      </td>
                      <td>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setTarget(sku)}
                          aria-label={`调整 ${sku.name} 库存`}
                        >
                          <SlidersHorizontal size={14} aria-hidden="true" />
                          调整库存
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

      {target ? (
        <StockAdjustModal key={target.id} sku={target} onClose={() => setTarget(null)} />
      ) : null}
    </div>
  );
}

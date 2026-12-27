import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ImageOff, Pencil, Plus, RotateCcw, Save, Search, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { errorMessage, apiRequest, queryString } from "../api/client";
import type {
  Page,
  Product,
  ProductInput,
  ProductStatus,
  SKU,
  SKUEditInput,
  SKUInput,
} from "../api/types";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  InlineNotice,
  LoadingBlock,
  Modal,
  PageHeading,
  Pagination,
  ProductThumb,
  StatusBadge,
  useToast,
} from "../components/ui";
import { centsToYuanInput, formatCny, parseYuanToCents } from "../lib/format";

const PAGE_SIZE = 20;

interface ProductFormState {
  name: string;
  category: string;
  description: string;
  image_url: string;
  status: ProductStatus;
}

interface AttributeRow {
  key: string;
  value: string;
}

function validateProductForm(form: ProductFormState): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.name.trim()) errors.name = "请输入商品名称";
  if (form.name.trim().length > 200) errors.name = "商品名称不能超过 200 字";
  if (!form.category.trim()) errors.category = "请输入商品品类";
  if (form.category.trim().length > 100) errors.category = "商品品类不能超过 100 字";
  if (!form.description.trim()) errors.description = "请输入商品描述";
  if (!form.image_url.trim()) errors.image_url = "请输入商品图片地址";
  return errors;
}

function parseAttributes(rows: AttributeRow[]): {
  attributes: Record<string, string>;
  error: string;
} {
  const attributes: Record<string, string> = {};
  for (const row of rows) {
    const key = row.key.trim();
    const value = row.value.trim();
    if (!key && !value) continue;
    if (!key || !value) return { attributes: {}, error: "规格属性名和属性值需成对填写" };
    if (key in attributes) return { attributes: {}, error: `属性「${key}」重复` };
    attributes[key] = value;
  }
  return { attributes, error: "" };
}

function AttributesEditor({
  rows,
  onChange,
  disabled,
}: {
  rows: AttributeRow[];
  onChange: (rows: AttributeRow[]) => void;
  disabled?: boolean;
}) {
  return (
    <div className="attribute-editor">
      {rows.length === 0 ? <p className="attribute-editor__empty">暂无规格属性</p> : null}
      {rows.map((row, index) => (
        <div className="attribute-row" key={index}>
          <input
            className="input"
            value={row.key}
            placeholder="属性名，如 颜色"
            aria-label={`第 ${index + 1} 个属性名`}
            onChange={(event) => {
              const next = [...rows];
              next[index] = { ...row, key: event.target.value };
              onChange(next);
            }}
            disabled={disabled}
          />
          <input
            className="input"
            value={row.value}
            placeholder="属性值，如 蓝色"
            aria-label={`第 ${index + 1} 个属性值`}
            onChange={(event) => {
              const next = [...rows];
              next[index] = { ...row, value: event.target.value };
              onChange(next);
            }}
            disabled={disabled}
          />
          <button
            type="button"
            className="icon-btn icon-btn--subtle"
            aria-label={`删除第 ${index + 1} 个属性`}
            onClick={() => onChange(rows.filter((_, i) => i !== index))}
            disabled={disabled}
          >
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="text-action"
        onClick={() => onChange([...rows, { key: "", value: "" }])}
        disabled={disabled}
      >
        <Plus size={14} aria-hidden="true" />
        添加属性
      </button>
    </div>
  );
}

function SkuInlineForm({
  productId,
  sku,
  onSaved,
  onCancel,
}: {
  productId: string;
  sku?: SKU;
  onSaved: (saved: SKU, mode: "create" | "edit") => void;
  onCancel: () => void;
}) {
  const mode = sku ? "edit" : "create";
  const [name, setName] = useState(sku?.name ?? "");
  const [priceYuan, setPriceYuan] = useState(sku ? centsToYuanInput(sku.price_cents) : "");
  const [stock, setStock] = useState(sku ? String(sku.stock) : "0");
  const [rows, setRows] = useState<AttributeRow[]>(
    sku
      ? Object.entries(sku.attributes).map(([key, value]) => ({ key, value }))
      : [
          { key: "颜色", value: "" },
          { key: "规格", value: "" },
        ],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState("");

  const mutation = useMutation({
    mutationFn: (payload: SKUInput | SKUEditInput) =>
      sku
        ? apiRequest<SKU>(`/admin/skus/${sku.id}`, { method: "PUT", body: payload })
        : apiRequest<SKU>(`/admin/products/${productId}/skus`, {
            method: "POST",
            body: payload,
          }),
    onSuccess: (saved) => onSaved(saved, mode),
    onError: (error) => setApiError(errorMessage(error)),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) nextErrors.name = "请输入 SKU 规格名称";
    const priceCents = parseYuanToCents(priceYuan);
    if (priceCents === null) nextErrors.price = "请输入合法价格，最多两位小数";
    if (mode === "create") {
      if (!/^\d+$/.test(stock.trim()) || Number(stock) < 0 || Number(stock) > 2_147_483_647) {
        nextErrors.stock = "初始库存必须是非负整数";
      }
    }
    const parsed = parseAttributes(rows);
    if (parsed.error) nextErrors.attributes = parsed.error;
    if (Object.keys(nextErrors).length > 0 || priceCents === null) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    setApiError("");
    if (mode === "create") {
      const payload: SKUInput = {
        name: name.trim(),
        attributes: parsed.attributes,
        price_cents: priceCents,
        stock: Number(stock),
      };
      mutation.mutate(payload);
    } else {
      const payload: SKUEditInput = {
        name: name.trim(),
        attributes: parsed.attributes,
        price_cents: priceCents,
      };
      mutation.mutate(payload);
    }
  }

  return (
    <form className="sku-form" onSubmit={handleSubmit} noValidate>
      <div className="sku-form__title">
        <span className="eyebrow">{mode === "create" ? "NEW SKU" : "EDIT SKU"}</span>
        <strong>{mode === "create" ? "添加可交易规格" : `编辑 ${sku?.id}`}</strong>
      </div>
      <div className="form-grid form-grid--two">
        <Field label="规格名称" htmlFor={`sku-name-${sku?.id ?? "new"}`} required error={errors.name}>
          <input
            id={`sku-name-${sku?.id ?? "new"}`}
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="如 蓝色 500ml"
            disabled={mutation.isPending}
          />
        </Field>
        <Field
          label="销售价（元）"
          htmlFor={`sku-price-${sku?.id ?? "new"}`}
          required
          error={errors.price}
          hint="金额保存为整数分"
        >
          <input
            id={`sku-price-${sku?.id ?? "new"}`}
            className="input"
            inputMode="decimal"
            value={priceYuan}
            onChange={(event) => setPriceYuan(event.target.value)}
            placeholder="79.00"
            disabled={mutation.isPending}
          />
        </Field>
        {mode === "create" ? (
          <Field
            label="初始库存"
            htmlFor={`sku-stock-${sku?.id ?? "new"}`}
            required
            error={errors.stock}
            hint="会生成初始库存流水"
          >
            <input
              id={`sku-stock-${sku?.id ?? "new"}`}
              className="input"
              type="number"
              min={0}
              step={1}
              value={stock}
              onChange={(event) => setStock(event.target.value)}
              disabled={mutation.isPending}
            />
          </Field>
        ) : (
          <div className="readonly-stat">
            <span>当前库存</span>
            <strong>{sku?.stock}</strong>
            <small>修改库存请前往「库存管理」，避免绕过审计流水。</small>
          </div>
        )}
      </div>
      <Field label="规格属性" htmlFor={`sku-attrs-${sku?.id ?? "new"}`} error={errors.attributes}>
        <div id={`sku-attrs-${sku?.id ?? "new"}`}>
          <AttributesEditor rows={rows} onChange={setRows} disabled={mutation.isPending} />
        </div>
      </Field>
      {apiError ? <InlineNotice tone="danger">{apiError}</InlineNotice> : null}
      <div className="sku-form__actions">
        <Button variant="ghost" onClick={onCancel} disabled={mutation.isPending}>
          取消
        </Button>
        <Button type="submit" variant="primary" loading={mutation.isPending}>
          <Save size={15} aria-hidden="true" />
          {mutation.isPending ? "正在保存" : mode === "create" ? "创建 SKU" : "保存 SKU"}
        </Button>
      </div>
    </form>
  );
}

function ProductEditorModal({
  open,
  product,
  onClose,
  onCreated,
  onUpdated,
  onProductChanged,
}: {
  open: boolean;
  product: Product | null;
  onClose: () => void;
  onCreated: (product: Product) => void;
  onUpdated: (product: Product) => void;
  onProductChanged: (product: Product) => void;
}) {
  const isEdit = Boolean(product);
  const [form, setForm] = useState<ProductFormState>({
    name: product?.name ?? "",
    category: product?.category ?? "",
    description: product?.description ?? "",
    image_url: product?.image_url ?? "/assets/fallback.svg",
    status: product?.status ?? "ACTIVE",
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState("");
  const [imageBroken, setImageBroken] = useState(false);
  const [skuForm, setSkuForm] = useState<
    { mode: "create" } | { mode: "edit"; sku: SKU } | null
  >(null);
  const queryClient = useQueryClient();
  const toast = useToast();

  const saveProduct = useMutation({
    mutationFn: (payload: ProductInput) =>
      product
        ? apiRequest<Product>(`/admin/products/${product.id}`, {
            method: "PUT",
            body: payload,
          })
        : apiRequest<Product>("/admin/products", { method: "POST", body: payload }),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      toast.push(isEdit ? "商品信息已保存" : "商品已创建，请继续添加 SKU");
      if (product) onUpdated(saved);
      else onCreated(saved);
    },
    onError: (error) => setApiError(errorMessage(error)),
  });

  function handleProductSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validateProductForm(form);
    setFieldErrors(nextErrors);
    setApiError("");
    if (Object.keys(nextErrors).length > 0) return;
    saveProduct.mutate({
      name: form.name.trim(),
      category: form.category.trim(),
      description: form.description.trim(),
      image_url: form.image_url.trim(),
      status: form.status,
    });
  }

  function handleSkuSaved(saved: SKU, mode: "create" | "edit") {
    if (!product) return;
    const skus =
      mode === "create"
        ? [...product.skus, saved]
        : product.skus.map((item) => (item.id === saved.id ? saved : item));
    skus.sort((a, b) => a.id.localeCompare(b.id));
    onProductChanged({ ...product, skus });
    queryClient.invalidateQueries({ queryKey: ["admin-products"] });
    queryClient.invalidateQueries({ queryKey: ["admin-inventory"] });
    setSkuForm(null);
    toast.push(mode === "create" ? "SKU 已创建并记录初始库存" : "SKU 规格与价格已更新");
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? "编辑商品" : "新建商品"}
      eyebrow={isEdit ? `CATALOG // ${product?.id}` : "CATALOG // NEW SPU"}
      size="xl"
    >
      <div className="editor-layout">
        <section className="editor-section">
          <div className="section-heading">
            <div>
              <p className="eyebrow">SPU PROFILE</p>
              <h3>商品档案</h3>
            </div>
            <span className="section-heading__meta">
              {isEdit ? `SKU ${product?.skus.length ?? 0} 个` : "先保存商品，再添加规格"}
            </span>
          </div>
          <form onSubmit={handleProductSubmit} noValidate>
            <div className="form-grid form-grid--two">
              <Field label="商品名称" htmlFor="product-name" required error={fieldErrors.name}>
                <input
                  id="product-name"
                  className="input"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="如 通勤保温杯"
                  disabled={saveProduct.isPending}
                />
              </Field>
              <Field label="品类" htmlFor="product-category" required error={fieldErrors.category}>
                <input
                  id="product-category"
                  className="input"
                  value={form.category}
                  onChange={(event) => setForm({ ...form, category: event.target.value })}
                  placeholder="如 水杯"
                  disabled={saveProduct.isPending}
                />
              </Field>
            </div>
            <Field label="商品描述" htmlFor="product-description" required error={fieldErrors.description}>
              <textarea
                id="product-description"
                className="input textarea"
                rows={3}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                placeholder="描述商品材质、用途与卖点"
                disabled={saveProduct.isPending}
              />
            </Field>
            <div className="form-grid form-grid--two form-grid--align-end">
              <Field
                label="商品图片地址"
                htmlFor="product-image"
                required
                error={fieldErrors.image_url}
                hint="站内占位图使用 /assets/P001.svg 这类路径"
              >
                <input
                  id="product-image"
                  className="input"
                  value={form.image_url}
                  onChange={(event) => {
                    setImageBroken(false);
                    setForm({ ...form, image_url: event.target.value });
                  }}
                  placeholder="/assets/P001.svg"
                  disabled={saveProduct.isPending}
                />
              </Field>
              <Field label="销售状态" htmlFor="product-status" required>
                <select
                  id="product-status"
                  className="input select"
                  value={form.status}
                  onChange={(event) =>
                    setForm({ ...form, status: event.target.value as ProductStatus })
                  }
                  disabled={saveProduct.isPending}
                >
                  <option value="ACTIVE">上架 · 消费者可见可购买</option>
                  <option value="INACTIVE">下架 · 仅后台可见</option>
                </select>
              </Field>
            </div>
            <div className="product-image-preview">
              <div className="product-image-preview__frame">
                {imageBroken ? (
                  <span className="product-image-preview__missing">
                    <ImageOff size={22} aria-hidden="true" />
                    图片无法加载
                  </span>
                ) : (
                  <img
                    src={form.image_url || "/assets/fallback.svg"}
                    alt="商品图片预览"
                    onError={() => setImageBroken(true)}
                  />
                )}
              </div>
              <div>
                <strong>图片预览</strong>
                <p>图片失败时消费者端与后台均回退到白银金默认图，不请求外部资源。</p>
              </div>
            </div>
            {apiError ? <InlineNotice tone="danger">{apiError}</InlineNotice> : null}
            <div className="editor-actions">
              <Button variant="ghost" onClick={onClose} disabled={saveProduct.isPending}>
                关闭
              </Button>
              <Button type="submit" variant="primary" loading={saveProduct.isPending}>
                <Save size={15} aria-hidden="true" />
                {saveProduct.isPending
                  ? "正在保存"
                  : isEdit
                    ? "保存商品信息"
                    : "创建商品并继续配置"}
              </Button>
            </div>
          </form>
        </section>

        {product ? (
          <section className="editor-section editor-section--skus">
            <div className="section-heading">
              <div>
                <p className="eyebrow">TRADEABLE VARIANTS</p>
                <h3>SKU 规格</h3>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSkuForm({ mode: "create" })}
                disabled={skuForm !== null}
              >
                <Plus size={15} aria-hidden="true" />
                添加 SKU
              </Button>
            </div>
            {product.skus.length === 0 ? (
              <p className="inline-empty">该商品还没有可交易 SKU。添加规格后消费者才可下单。</p>
            ) : (
              <div className="sku-list">
                {product.skus.map((sku) => (
                  <div className="sku-row" key={sku.id}>
                    <div className="sku-row__main">
                      <div>
                        <strong>{sku.name}</strong>
                        <small>{sku.id}</small>
                      </div>
                      <div className="tag-list">
                        {Object.entries(sku.attributes).map(([key, value]) => (
                          <span className="tag" key={key}>
                            {key} · {value}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="sku-row__numbers">
                      <span>
                        <small>价格</small>
                        <strong>{formatCny(sku.price_cents)}</strong>
                      </span>
                      <span>
                        <small>库存</small>
                        <strong>{sku.stock}</strong>
                      </span>
                    </div>
                    <Button
                      variant="quiet"
                      size="sm"
                      onClick={() => setSkuForm({ mode: "edit", sku })}
                      disabled={skuForm !== null}
                      aria-label={`编辑 SKU ${sku.name}`}
                    >
                      <Pencil size={14} aria-hidden="true" />
                      编辑
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {skuForm ? (
              <SkuInlineForm
                key={skuForm.mode === "edit" ? skuForm.sku.id : "create"}
                productId={product.id}
                sku={skuForm.mode === "edit" ? skuForm.sku : undefined}
                onSaved={handleSkuSaved}
                onCancel={() => setSkuForm(null)}
              />
            ) : null}
            <p className="editor-footnote">
              历史订单价格与名称已固化在订单快照中；此处编辑只影响后续购买。
            </p>
          </section>
        ) : (
          <section className="editor-section editor-section--hint">
            <span className="hint-orbit" aria-hidden="true" />
            <p className="eyebrow">NEXT STEP</p>
            <h3>保存商品后继续配置 SKU</h3>
            <p>SKU 是可交易的规格，价格与库存都在 SKU 级。每个 SPU 至少需要一个 SKU 才能被购买。</p>
          </section>
        )}
      </div>
    </Modal>
  );
}

export function ProductsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState({ q: "", category: "", status: "" });
  const [applied, setApplied] = useState({ q: "", category: "", status: "" });
  const [page, setPage] = useState(1);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorProduct, setEditorProduct] = useState<Product | null>(null);
  const [toggleTarget, setToggleTarget] = useState<Product | null>(null);

  const query = useQuery({
    queryKey: ["admin-products", applied, page],
    queryFn: () =>
      apiRequest<Page<Product>>(
        `/admin/products${queryString({
          q: applied.q,
          category: applied.category,
          status: applied.status,
          page,
          page_size: PAGE_SIZE,
        })}`,
      ),
    placeholderData: keepPreviousData,
  });

  const toggleMutation = useMutation({
    mutationFn: (product: Product) =>
      apiRequest<Product>(`/admin/products/${product.id}`, {
        method: "PUT",
        body: {
          name: product.name,
          category: product.category,
          description: product.description,
          image_url: product.image_url,
          status: product.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
        },
      }),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      toast.push(saved.status === "ACTIVE" ? "商品已重新上架" : "商品已下架，历史订单不受影响");
      setToggleTarget(null);
    },
    onError: (error) => {
      toast.push(errorMessage(error), "error");
      setToggleTarget(null);
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
    },
  });

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setApplied({
      q: draft.q.trim(),
      category: draft.category.trim(),
      status: draft.status,
    });
  }

  function resetFilters() {
    setDraft({ q: "", category: "", status: "" });
    setApplied({ q: "", category: "", status: "" });
    setPage(1);
  }

  function openCreate() {
    setEditorProduct(null);
    setEditorOpen(true);
  }

  function openEdit(product: Product) {
    setEditorProduct(product);
    setEditorOpen(true);
  }

  function closeEditor() {
    setEditorOpen(false);
    setEditorProduct(null);
  }

  const data = query.data;

  return (
    <div className="page">
      <PageHeading
        kicker="CATALOG // 商品档案"
        title="商品管理"
        description="维护 SPU、SKU 规格与上下架状态。名称和价格修改不会改写历史订单快照。"
        actions={
          <Button variant="primary" onClick={openCreate}>
            <Plus size={17} aria-hidden="true" />
            新建商品
          </Button>
        }
      />

      <form className="filter-bar cut-card" onSubmit={applyFilters}>
        <div className="filter-field filter-field--grow">
          <label htmlFor="product-search" className="sr-only">
            搜索商品名称或描述
          </label>
          <Search size={16} aria-hidden="true" />
          <input
            id="product-search"
            className="input"
            value={draft.q}
            onChange={(event) => setDraft({ ...draft, q: event.target.value })}
            placeholder="搜索商品名称或描述"
            maxLength={100}
          />
        </div>
        <div className="filter-field">
          <label htmlFor="product-category-filter" className="sr-only">
            按品类筛选
          </label>
          <input
            id="product-category-filter"
            className="input"
            value={draft.category}
            onChange={(event) => setDraft({ ...draft, category: event.target.value })}
            placeholder="品类，如 水杯"
            maxLength={100}
          />
        </div>
        <div className="filter-field">
          <label htmlFor="product-status-filter" className="sr-only">
            按上架状态筛选
          </label>
          <select
            id="product-status-filter"
            className="input select"
            value={draft.status}
            onChange={(event) => setDraft({ ...draft, status: event.target.value })}
          >
            <option value="">全部状态</option>
            <option value="ACTIVE">已上架</option>
            <option value="INACTIVE">已下架</option>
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

      <section className="data-panel cut-card" aria-label="商品列表">
        <div className="data-panel__head">
          <div>
            <span className="eyebrow">CATALOG LEDGER</span>
            <h2>商品目录</h2>
          </div>
          <span className="data-panel__count">
            {query.isFetching ? "正在同步…" : `共 ${data?.total ?? 0} 个 SPU`}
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
            title="没有符合条件的商品"
            description="调整关键词、品类或状态筛选，或者创建一个新的商品。"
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
                    <th scope="col">商品</th>
                    <th scope="col">品类</th>
                    <th scope="col">销售状态</th>
                    <th scope="col">SKU 数</th>
                    <th scope="col">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((product) => (
                    <tr key={product.id}>
                      <td>
                        <div className="product-cell">
                          <ProductThumb src={product.image_url} alt={product.name} />
                          <div>
                            <strong>{product.name}</strong>
                            <small>{product.id}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="category-text">{product.category}</span>
                      </td>
                      <td>
                        <StatusBadge status={product.status} />
                      </td>
                      <td>
                        <span className="count-cell">
                          <strong>{product.skus.length}</strong>
                          {product.skus.length === 0 ? <small>未配置</small> : null}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <Button
                            variant="quiet"
                            size="sm"
                            onClick={() => openEdit(product)}
                            aria-label={`编辑商品 ${product.name}`}
                          >
                            <Pencil size={14} aria-hidden="true" />
                            编辑
                          </Button>
                          <Button
                            variant={product.status === "ACTIVE" ? "ghost-danger" : "secondary"}
                            size="sm"
                            onClick={() => setToggleTarget(product)}
                            aria-label={`${product.status === "ACTIVE" ? "下架" : "上架"}商品 ${product.name}`}
                          >
                            {product.status === "ACTIVE" ? "下架" : "上架"}
                          </Button>
                        </div>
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

      {editorOpen ? (
        <ProductEditorModal
          key={editorProduct?.id ?? "new-product"}
          open={editorOpen}
          product={editorProduct}
          onClose={closeEditor}
          onCreated={(created) => {
            setEditorProduct(created);
            queryClient.invalidateQueries({ queryKey: ["admin-products"] });
          }}
          onUpdated={(updated) => {
            setEditorProduct(updated);
            queryClient.invalidateQueries({ queryKey: ["admin-products"] });
          }}
          onProductChanged={(changed) => {
            setEditorProduct(changed);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={toggleTarget !== null}
        title={toggleTarget?.status === "ACTIVE" ? "下架该商品？" : "重新上架该商品？"}
        eyebrow="STATUS CHANGE"
        description={
          toggleTarget?.status === "ACTIVE"
            ? `下架「${toggleTarget?.name ?? ""}」后，消费者端将不再展示且不能创建新订单；历史订单与库存数据不受影响。`
            : `重新上架「${toggleTarget?.name ?? ""}」后，消费者可立即在商城看到并购买。`
        }
        confirmLabel={toggleTarget?.status === "ACTIVE" ? "确认下架" : "确认上架"}
        tone={toggleTarget?.status === "ACTIVE" ? "danger" : "primary"}
        loading={toggleMutation.isPending}
        onCancel={() => {
          if (!toggleMutation.isPending) setToggleTarget(null);
        }}
        onConfirm={() => {
          if (toggleTarget) toggleMutation.mutate(toggleTarget);
        }}
      />
    </div>
  );
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ApiError, apiRequest, errorMessage } from "../api/client";
import type { Cart, Product, SKU } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import {
  Button,
  InlineNotice,
  LoadingBlock,
  useToast,
} from "../components/ui";
import { formatCny } from "../lib/format";

export function ProductDetailPage() {
  const { productId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const [selectedSkuId, setSelectedSkuId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    document.title = "商品详情｜小满商城";
    return () => {
      document.title = "小满商城｜日常器物，星辉相伴";
    };
  }, []);

  const query = useQuery({
    queryKey: ["product", productId],
    queryFn: () => apiRequest<Product>(`/products/${productId}`),
    enabled: Boolean(productId),
  });

  const product = query.data;
  const selectedSku = product?.skus.find((sku) => sku.id === selectedSkuId) ?? null;
  const allOutOfStock = Boolean(product && product.skus.length > 0 && product.skus.every((sku) => sku.stock === 0));
  const maxQuantity = selectedSku && selectedSku.stock > 0 ? Math.min(99, selectedSku.stock) : 1;

  useEffect(() => {
    if (product && selectedSkuId && !product.skus.some((sku) => sku.id === selectedSkuId)) {
      setSelectedSkuId(null);
    }
  }, [product, selectedSkuId]);

  useEffect(() => {
    if (quantity > maxQuantity) setQuantity(maxQuantity);
  }, [maxQuantity, quantity]);

  const addToCart = useMutation({
    mutationFn: async (variables: { sku: SKU; qty: number }) => {
      // Re-check the public product before writing the cart: an item that was
      // taken off-shelf or ran out after the page loaded must not be added.
      const fresh = await apiRequest<Product>(`/products/${productId}`);
      queryClient.setQueryData(["product", productId], fresh);
      const freshSku = fresh.skus.find((sku) => sku.id === variables.sku.id);
      if (!freshSku) {
        throw new ApiError(409, "PRODUCT_INACTIVE", "该规格已不可售，请重新选择");
      }
      if (freshSku.stock < variables.qty) {
        throw new ApiError(409, "INSUFFICIENT_STOCK", "库存已发生变化，请重新选择数量");
      }
      const cart = await apiRequest<Cart>("/cart");
      const existing = cart.items.find((item) => item.sku_id === variables.sku.id)?.quantity ?? 0;
      const target = existing + variables.qty;
      if (target > 99) {
        throw new ApiError(422, "VALIDATION_ERROR", "该规格在购物车中已达 99 件上限");
      }
      const updated = await apiRequest<Cart>(`/cart/items/${variables.sku.id}`, {
        method: "PUT",
        body: { quantity: target },
      });
      return { updated, target };
    },
    onSuccess: ({ updated, target }, variables) => {
      queryClient.setQueryData(["cart"], updated);
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      queryClient.invalidateQueries({ queryKey: ["public-catalog-all"] });
      const message = `已加入购物车：${variables.sku.name} × ${variables.qty}，该规格购物车中共 ${target} 件。`;
      setFeedback(message);
      toast.push(message);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) {
        navigate("/login", { state: { from: location.pathname } });
        return;
      }
      setFeedback("");
      toast.push(errorMessage(error), "error");
      queryClient.invalidateQueries({ queryKey: ["product", productId] });
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
  });

  function chooseSku(sku: SKU) {
    if (sku.stock <= 0) return;
    setSelectedSkuId(sku.id);
    setQuantity(1);
    setFeedback("");
  }

  function handleAdd() {
    if (!selectedSku || selectedSku.stock <= 0) return;
    if (!user) {
      navigate("/login", { state: { from: location.pathname } });
      return;
    }
    setFeedback("");
    addToCart.mutate({ sku: selectedSku, qty: quantity });
  }

  if (query.isPending) {
    return (
      <div className="store-page product-detail-page">
        <LoadingBlock lines={9} />
      </div>
    );
  }

  if (query.isError || !product) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="store-page product-detail-page">
        <div className="missing-panel cut-card">
          <span className="missing-panel__index">404</span>
          <p className="eyebrow">OBJECT NOT AVAILABLE</p>
          <h1>{notFound ? "这件商品已下架或不存在" : "商品详情暂时无法读取"}</h1>
          <p>
            {notFound
              ? "它可能刚被收起。回到本期甄选，看看其他仍然在架的日常好物。"
              : errorMessage(query.error)}
          </p>
          <div className="missing-panel__actions">
            <Link to="/" className="btn btn--primary btn--tall">
              <ArrowLeft size={17} aria-hidden="true" />
              返回本期甄选
            </Link>
            {!notFound ? (
              <Button variant="secondary" onClick={() => query.refetch()}>
                重新加载
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="store-page product-detail-page">
      <nav className="breadcrumb" aria-label="面包屑">
        <Link to="/">首页</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/?category=${encodeURIComponent(product.category)}#collection`}>{product.category}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{product.name}</span>
      </nav>

      <div className="product-detail">
        <section className="product-gallery cut-card" aria-label={`${product.name} 商品图片`}>
          <div className="product-gallery__frame">
            <img
              src={product.image_url}
              alt={product.name}
              onError={(event) => {
                if (!event.currentTarget.src.endsWith("/assets/fallback.svg")) {
                  event.currentTarget.src = "/assets/fallback.svg";
                }
              }}
            />
            <span className="product-gallery__tag">{product.category}</span>
            <span className="product-gallery__index">OBJ / {product.id}</span>
            <span className="product-gallery__corner product-gallery__corner--tl" aria-hidden="true" />
            <span className="product-gallery__corner product-gallery__corner--br" aria-hidden="true" />
          </div>
          <div className="product-gallery__caption">
            <span>XIAOMAN SILVER ARCHIVE</span>
            <span>{product.skus.length} VARIANTS</span>
          </div>
        </section>

        <section className="product-info" aria-label="商品规格与购买">
          <p className="eyebrow">
            {product.category} // SKU SELECTION
          </p>
          <h1>{product.name}</h1>
          <p className="product-info__lead">{product.description}</p>

          <div className="product-honors" aria-label="服务说明">
            <span>
              <ShieldCheck size={16} aria-hidden="true" />
              服务端实时库存
            </span>
            <span>
              <Truck size={16} aria-hidden="true" />
              模拟配送
            </span>
            <span>
              <RotateCcw size={16} aria-hidden="true" />
              整单售后
            </span>
          </div>

          <div className="sku-section">
            <div className="section-title-row">
              <h2>选择规格</h2>
              <span>SKU 必选 · 缺货不可选</span>
            </div>
            {allOutOfStock ? (
              <InlineNotice tone="warning">所有规格暂时缺货，补货后即可购买。</InlineNotice>
            ) : null}
            <div className="sku-options" role="radiogroup" aria-label="商品规格">
              {product.skus.map((sku) => {
                const selected = sku.id === selectedSkuId;
                const soldOut = sku.stock <= 0;
                return (
                  <button
                    key={sku.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={soldOut}
                    className={`sku-option ${selected ? "is-selected" : ""} ${soldOut ? "is-disabled" : ""}`}
                    onClick={() => chooseSku(sku)}
                  >
                    <span className="sku-option__check" aria-hidden="true">
                      {selected ? <Check size={13} /> : null}
                    </span>
                    <span className="sku-option__name">{sku.name}</span>
                    <span className="sku-option__meta">
                      {formatCny(sku.price_cents)} · {soldOut ? "缺货" : `库存 ${sku.stock}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedSku ? (
            <div className="selected-sku cut-card">
              <div>
                <span className="eyebrow">SELECTED VARIANT</span>
                <strong>{selectedSku.name}</strong>
                <div className="tag-list">
                  {Object.entries(selectedSku.attributes).map(([key, value]) => (
                    <span className="tag" key={key}>
                      {key} · {value}
                    </span>
                  ))}
                </div>
              </div>
              <div className="selected-sku__price">
                <strong>{formatCny(selectedSku.price_cents)}</strong>
                <small>可售库存 {selectedSku.stock} 件</small>
              </div>
            </div>
          ) : (
            <InlineNotice tone="info">请选择一个规格，查看实时价格与可售库存。</InlineNotice>
          )}

          <div className="quantity-row">
            <div>
              <strong>购买数量</strong>
              <small>{selectedSku ? `本规格最多可选 ${maxQuantity} 件` : "选择规格后可调整数量"}</small>
            </div>
            <div className="quantity-control" aria-label="购买数量">
              <button
                type="button"
                onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                disabled={!selectedSku || quantity <= 1 || addToCart.isPending}
                aria-label="减少数量"
              >
                <Minus size={15} aria-hidden="true" />
              </button>
              <output aria-live="polite">{quantity}</output>
              <button
                type="button"
                onClick={() => setQuantity((value) => Math.min(maxQuantity, value + 1))}
                disabled={!selectedSku || quantity >= maxQuantity || addToCart.isPending}
                aria-label="增加数量"
              >
                <Plus size={15} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="product-actions">
            <Button
              variant="primary"
              className="btn--tall product-actions__primary"
              onClick={handleAdd}
              disabled={!selectedSku || selectedSku.stock <= 0}
              loading={addToCart.isPending}
            >
              <ShoppingBag size={18} aria-hidden="true" />
              {addToCart.isPending
                ? "正在加入购物车"
                : !selectedSku
                  ? "请先选择规格"
                  : selectedSku.stock <= 0
                    ? "该规格缺货"
                    : "加入购物车"}
            </Button>
            <Link to="/cart" className="btn btn--secondary btn--tall">
              查看购物车
            </Link>
          </div>

          {feedback ? (
            <InlineNotice tone="success">
              {feedback}
              <Link to="/cart" className="text-action text-action--inline">
                去购物车结算
              </Link>
            </InlineNotice>
          ) : null}
          <p className="product-info__note">
            购物车不占用库存。创建订单时，服务端会重新校验全部规格并计算应付金额。
          </p>
        </section>
      </div>
    </div>
  );
}

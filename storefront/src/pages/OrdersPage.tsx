import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRight, PackageOpen, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest, errorMessage, queryString } from "../api/client";
import type { Order, Page } from "../api/types";
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeading,
  Pagination,
  StatusBadge,
} from "../components/ui";
import { ORDER_STATUS_OPTIONS, formatCny, formatDateTime, shortId } from "../lib/format";

const PAGE_SIZE = 8;
const STATUS_CHIPS = ORDER_STATUS_OPTIONS;

export function OrdersPage() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: ["orders", status, page],
    queryFn: () =>
      apiRequest<Page<Order>>(
        `/orders${queryString({ status, page, page_size: PAGE_SIZE })}`,
      ),
    placeholderData: keepPreviousData,
  });

  const data = query.data;

  function chooseStatus(value: string) {
    setStatus(value);
    setPage(1);
  }

  function resetFilters() {
    setStatus("");
    setPage(1);
  }

  return (
    <div className="store-page">
      <PageHeading
        kicker="MY ORDERS // 订单与物流"
        title="我的订单"
        description="查看每一笔订单的状态、不可变商品快照与模拟物流进度。支付、取消、确认收货和售后都从订单详情进入。"
      />

      <div className="chip-filter cut-card" role="group" aria-label="按订单状态筛选">
        {STATUS_CHIPS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`filter-chip ${status === option.value ? "is-active" : ""}`}
            aria-pressed={status === option.value}
            onClick={() => chooseStatus(option.value)}
          >
            {option.label}
          </button>
        ))}
        {status ? (
          <button type="button" className="filter-chip filter-chip--reset" onClick={resetFilters}>
            <RotateCcw size={13} aria-hidden="true" />
            清空筛选
          </button>
        ) : null}
      </div>

      {query.isPending ? (
        <div className="panel-padding cut-card">
          <LoadingBlock lines={7} />
        </div>
      ) : query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
      ) : !data || data.items.length === 0 ? (
        <div className="cut-card">
          <EmptyState
            title={status ? "这个状态下还没有订单" : "还没有订单"}
            description={
              status
                ? "切换其他状态，或清空筛选查看你的全部订单。"
                : "去本期甄选挑一件日常好物，下单后可以在这里查看支付、发货与售后进度。"
            }
            action={
              status ? (
                <Button variant="secondary" onClick={resetFilters}>
                  清空筛选
                </Button>
              ) : (
                <Link to="/" className="btn btn--primary">
                  前往本期甄选
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className="orders-list">
            {data.items.map((order) => (
              <article className="order-card cut-card" key={order.id}>
                <header className="order-card__head">
                  <div>
                    <span className="eyebrow">ORDER // {shortId(order.id, 8, 4)}</span>
                    <strong className="order-card__id">{order.id}</strong>
                    <small>下单于 {formatDateTime(order.created_at)}</small>
                  </div>
                  <StatusBadge status={order.status} />
                </header>
                <div className="order-card__body">
                  <div className="order-card__items">
                    {order.items.map((item) => (
                      <div className="order-preview-line" key={item.id}>
                        <span className="order-preview-line__bullet" aria-hidden="true" />
                        <div>
                          <strong>{item.product_name}</strong>
                          <small>{item.sku_name} · {formatCny(item.unit_price_cents)} × {item.quantity}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="order-card__meta">
                    {order.shipment ? (
                      <p>
                        <span>物流</span>
                        {order.shipment.carrier} · {order.shipment.tracking_no}
                      </p>
                    ) : (
                      <p>
                        <span>物流</span>
                        {order.status === "CANCELLED" ? "订单已取消，无物流记录" : "尚未发货"}
                      </p>
                    )}
                  </div>
                  <div className="order-card__total">
                    <small>订单金额</small>
                    <strong>{formatCny(order.total_cents)}</strong>
                    <Link
                      to={`/orders/${order.id}`}
                      className="btn btn--secondary"
                      aria-label={`查看订单 ${order.id} 详情`}
                    >
                      查看详情
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={data.total}
            onPageChange={setPage}
          />
        </>
      )}
      <p className="store-footnote">
        <PackageOpen size={15} aria-hidden="true" />
        订单创建后价格与商品名称已固化；之后调整商品价格不会改写历史订单。
      </p>
    </div>
  );
}

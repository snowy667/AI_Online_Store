export function formatCny(cents: number): string {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function parseYuanToCents(raw: string): number | null {
  const text = raw.trim();
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const yuan = Number(match[1]);
  const fraction = (match[2] ?? "").padEnd(2, "0");
  const cents = yuan * 100 + (fraction ? Number(fraction) : 0);
  if (!Number.isSafeInteger(cents) || cents > 2_147_483_647) return null;
  return cents;
}

export function centsToYuanInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function shortId(id: string, head = 8, tail = 4): string {
  return id.length <= head + tail + 1 ? id : `${id.slice(0, head)}…${id.slice(-tail)}`;
}

export function roleLabel(role: string): string {
  if (role === "ADMIN") return "管理员";
  if (role === "SUPPORT") return "售后专员";
  return "消费者";
}

export const ORDER_STATUS_OPTIONS = [
  { value: "", label: "全部状态" },
  { value: "PENDING_PAYMENT", label: "待支付" },
  { value: "PAID", label: "待发货" },
  { value: "SHIPPED", label: "已发货" },
  { value: "DELIVERED", label: "已签收" },
  { value: "CANCELLED", label: "已取消" },
  { value: "REFUNDED", label: "已退款" },
];

export const AFTER_SALE_STATUS_OPTIONS = [
  { value: "", label: "全部状态" },
  { value: "PENDING", label: "待审核" },
  { value: "APPROVED", label: "已批准" },
  { value: "REJECTED", label: "已拒绝" },
];

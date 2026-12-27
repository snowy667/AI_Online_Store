import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleOff,
  Clock,
  CreditCard,
  Hourglass,
  Info,
  LoaderCircle,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Truck,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  className = "",
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "quiet" | "ghost-danger";
  size?: "sm" | "md";
  loading?: boolean;
}) {
  return (
    <button
      type={type}
      className={`btn btn--${variant} btn--${size} ${className}`.trim()}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function PageHeading({
  kicker,
  title,
  description,
  actions,
}: {
  kicker: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div>
        <p className="eyebrow">{kicker}</p>
        <h1>{title}</h1>
        <p className="page-heading__description">{description}</p>
      </div>
      {actions ? <div className="page-heading__actions">{actions}</div> : null}
    </header>
  );
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`field ${error ? "field--error" : ""}`}>
      <label htmlFor={htmlFor}>
        {label}
        {required ? (
          <span className="field__required" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p className="field__error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="field__hint">{hint}</p>
      ) : null}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  size = "md",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  size?: "sm" | "md" | "lg" | "xl";
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className={`modal modal--${size}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal__panel">
        <header className="modal__header">
          <div>
            {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
            <h2 id={titleId}>{title}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭弹窗">
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="modal__body">{children}</div>
      </div>
    </dialog>
  );
}

export function ConfirmDialog({
  open,
  title,
  eyebrow,
  description,
  confirmLabel,
  cancelLabel = "取消",
  tone = "primary",
  loading = false,
  onCancel,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  eyebrow?: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} eyebrow={eyebrow} size="sm">
      <p className="confirm-copy">{description}</p>
      {children}
      <div className="modal__actions">
        <Button variant="secondary" onClick={onCancel} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button
          variant={tone === "danger" ? "danger" : "primary"}
          onClick={onConfirm}
          loading={loading}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

const STATUS_META: Record<string, { label: string; tone: string; icon: LucideIcon }> = {
  PENDING_PAYMENT: { label: "待支付", tone: "pending", icon: Clock },
  PAID: { label: "已支付 · 待发货", tone: "gold", icon: CreditCard },
  SHIPPED: { label: "已发货", tone: "sky", icon: Truck },
  DELIVERED: { label: "已签收", tone: "success", icon: PackageCheck },
  CANCELLED: { label: "已取消", tone: "muted", icon: CircleOff },
  REFUNDED: { label: "已退款", tone: "refund", icon: RotateCcw },
  PENDING: { label: "待审核", tone: "pending", icon: Hourglass },
  APPROVED: { label: "已批准", tone: "success", icon: BadgeCheck },
  REJECTED: { label: "已拒绝", tone: "danger", icon: XCircle },
  ACTIVE: { label: "已上架", tone: "success", icon: CheckCircle2 },
  INACTIVE: { label: "已下架", tone: "muted", icon: CircleOff },
};

export function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? {
    label: status,
    tone: "muted",
    icon: Info,
  };
  const Icon = meta.icon;
  return (
    <span className={`status-badge status-badge--${meta.tone}`}>
      <Icon size={13} strokeWidth={2.2} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function StockBadge({ stock }: { stock: number }) {
  const tone = stock === 0 ? "danger" : stock <= 5 ? "warning" : "ready";
  const label = stock === 0 ? "缺货" : stock <= 5 ? "低库存" : "库存充足";
  return (
    <span className={`stock-badge stock-badge--${tone}`}>
      <span className="stock-badge__dot" aria-hidden="true" />
      {label} · {stock}
    </span>
  );
}

export function Spinner({ label = "正在载入" }: { label?: string }) {
  return (
    <span className="spinner" role="status">
      <LoaderCircle size={18} className="spin" aria-hidden="true" />
      {label}
    </span>
  );
}

export function LoadingBlock({ lines = 4 }: { lines?: number }) {
  return (
    <div className="skeleton-block" aria-label="正在载入内容" role="status">
      {Array.from({ length: lines }).map((_, index) => (
        <span key={index} className="skeleton-line" style={{ width: `${92 - index * 9}%` }} />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-state__sigil" aria-hidden="true">
        <svg viewBox="0 0 64 64" fill="none">
          <path d="M32 4 42 14 58 32 42 50 32 60 22 50 6 32 22 14Z" stroke="currentColor" />
          <path d="M32 18 37 27 46 32 37 37 32 46 27 37 18 32 27 27Z" stroke="currentColor" />
        </svg>
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="error-state" role="alert">
      <AlertCircle size={24} aria-hidden="true" />
      <div>
        <strong>请求未完成</strong>
        <p>{message}</p>
      </div>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          <RefreshCw size={15} aria-hidden="true" />
          重试
        </Button>
      ) : null}
    </div>
  );
}

export function InlineNotice({
  tone = "info",
  children,
}: {
  tone?: "info" | "warning" | "danger" | "success";
  children: ReactNode;
}) {
  const Icon =
    tone === "warning" || tone === "danger"
      ? AlertTriangle
      : tone === "success"
        ? CheckCircle2
        : Info;
  return (
    <div className={`notice notice--${tone}`} role={tone === "danger" ? "alert" : "status"}>
      <Icon size={17} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="pagination" aria-label="分页">
      <p>
        第 <strong>{Math.min(page, pageCount)}</strong> / {pageCount} 页
        <span aria-hidden="true"> · </span>
        共 {total} 条
      </p>
      <div className="pagination__actions">
        <button
          type="button"
          className="page-btn"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="上一页"
        >
          <ChevronLeft size={17} aria-hidden="true" />
          上一页
        </button>
        <button
          type="button"
          className="page-btn"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
          aria-label="下一页"
        >
          下一页
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function ProductThumb({ src, alt }: { src: string; alt: string }) {
  return (
    <span className="product-thumb">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onError={(event) => {
          if (!event.currentTarget.src.endsWith("/assets/fallback.svg")) {
            event.currentTarget.src = "/assets/fallback.svg";
          }
        }}
      />
    </span>
  );
}

type ToastTone = "success" | "error" | "info";
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}
interface ToastContextValue {
  push: (message: string, tone?: ToastTone) => void;
}
const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const push = useCallback((message: string, tone: ToastTone = "success") => {
    const id = Date.now() + Math.random();
    setToasts((items) => [...items, { id, message, tone }].slice(-4));
    window.setTimeout(() => {
      setToasts((items) => items.filter((item) => item.id !== id));
    }, 4500);
  }, []);
  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toasts.map((toast) => {
          const Icon =
            toast.tone === "error"
              ? AlertTriangle
              : toast.tone === "info"
                ? Info
                : CheckCircle2;
          return (
            <div key={toast.id} className={`toast toast--${toast.tone}`}>
              <Icon size={17} aria-hidden="true" />
              <span>{toast.message}</span>
              <button
                type="button"
                className="toast__close"
                onClick={() => setToasts((items) => items.filter((t) => t.id !== toast.id))}
                aria-label="关闭提示"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}

import {
  Boxes,
  ClipboardList,
  LifeBuoy,
  LogOut,
  Package,
} from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { roleLabel } from "../lib/format";
import { Backdrop, BrandMark } from "./Backdrop";

const navigation = [
  { to: "/products", label: "商品管理", sub: "CATALOG", icon: Package },
  { to: "/inventory", label: "库存管理", sub: "INVENTORY", icon: Boxes },
  { to: "/orders", label: "订单履约", sub: "FULFILLMENT", icon: ClipboardList },
  { to: "/after-sales", label: "售后工单", sub: "AFTER-SALES", icon: LifeBuoy },
];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const active = navigation.find((item) => location.pathname.startsWith(item.to));

  return (
    <div className="admin-shell">
      <Backdrop variant="admin" />
      <aside className="admin-sidebar">
        <NavLink to="/products" className="brand brand--admin" aria-label="小满经营台首页">
          <BrandMark />
          <span className="brand__text">
            <strong>小满经营台</strong>
            <small>XIAOMAN OPERATIONS</small>
          </span>
        </NavLink>
        <div className="sidebar-caption">OPERATIONS // 经营导航</div>
        <nav className="admin-nav" aria-label="后台主导航">
          {navigation
            .filter((item) =>
              user?.role === "SUPPORT" ? ["/orders", "/after-sales"].includes(item.to) : true,
            )
            .map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `admin-nav__item ${isActive ? "is-active" : ""}`}
              >
                <span className="admin-nav__icon">
                  <Icon size={19} strokeWidth={1.7} aria-hidden="true" />
                </span>
                <span className="admin-nav__label">
                  <strong>{item.label}</strong>
                  <small>{item.sub}</small>
                </span>
                <span className="admin-nav__marker" aria-hidden="true" />
              </NavLink>
            );
          })}
        </nav>
        <div className="sidebar-orbit" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="sidebar-operator">
          <div className="operator-sigil" aria-hidden="true">
            {user?.display_name.slice(0, 1) ?? "员"}
          </div>
          <div>
            <strong>{user?.display_name}</strong>
            <small>{roleLabel(user?.role ?? "")} · {user?.username}</small>
          </div>
        </div>
        <button
          type="button"
          className="sidebar-logout"
          onClick={() => {
            logout();
            navigate("/login", { replace: true });
          }}
        >
          <LogOut size={16} aria-hidden="true" />
          退出经营终端
        </button>
      </aside>
      <div className="admin-main">
        <header className="admin-topbar">
          <div>
            <span className="topbar-crumb">经营终端</span>
            <span className="topbar-divider" aria-hidden="true">/</span>
            <strong>{active?.label ?? "工作台"}</strong>
          </div>
          <div className="topbar-status">
            <span className="pulse-dot" aria-hidden="true" />
            本地演示环境 · 共享业务数据库
          </div>
        </header>
        <main className="admin-content">
          <Outlet />
        </main>
        <footer className="admin-footer">
          <span>小满商城 · 经营管理终端</span>
          <span>SILVER PROTOCOL / OPS-01</span>
        </footer>
      </div>
    </div>
  );
}

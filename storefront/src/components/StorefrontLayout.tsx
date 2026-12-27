import { useQuery } from "@tanstack/react-query";
import {
  LogOut,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../api/client";
import type { Cart } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Backdrop, BrandMark } from "./Backdrop";
import { useToast } from "./ui";

export function StorefrontLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  const cartQuery = useQuery({
    queryKey: ["cart"],
    queryFn: () => apiRequest<Cart>("/cart"),
    enabled: Boolean(user),
    staleTime: 5_000,
  });
  const cartCount = cartQuery.data?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = query.trim();
    navigate(text ? `/?q=${encodeURIComponent(text)}#collection` : "/#collection");
    setMobileOpen(false);
  }

  function handleLogout() {
    logout();
    toast.push("已退出登录，本地会话令牌已清除", "info");
    navigate("/");
  }

  return (
    <div className="site-shell">
      <Backdrop variant="storefront" />
      <header className="site-header">
        <div className="announcement">
          <span>小满商城 · 白银章节</span>
          <span className="announcement__center">模拟支付 · 模拟履约 · 整单售后</span>
          <span className="announcement__code">XIAOMAN // 01</span>
        </div>
        <div className="header-main">
          <Link to="/" className="brand brand--store" aria-label="小满商城首页">
            <BrandMark />
            <span className="brand__text">
              <strong>小满商城</strong>
              <small>XIAOMAN · SILVER EDITION</small>
            </span>
          </Link>

          <nav className="primary-nav" aria-label="消费者主导航">
            <NavLink to="/" end className={({ isActive }) => (isActive ? "is-active" : "")}>
              首页
            </NavLink>
            <NavLink to="/orders" className={({ isActive }) => (isActive ? "is-active" : "")}>
              我的订单
            </NavLink>
            <NavLink to="/after-sales" className={({ isActive }) => (isActive ? "is-active" : "")}>
              售后中心
            </NavLink>
          </nav>

          <form className="header-search" role="search" onSubmit={submitSearch}>
            <Search size={16} aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索日常好物"
              aria-label="搜索商品"
              maxLength={100}
            />
            <button type="submit" aria-label="提交搜索">
              搜索
            </button>
          </form>

          <div className="header-actions">
            <Link
              to="/cart"
              className="cart-link"
              aria-label={`购物车${user ? `，共 ${cartCount} 件` : ""}`}
            >
              <ShoppingBag size={18} aria-hidden="true" />
              <span>购物车</span>
              {user ? <span className="cart-count">{cartCount}</span> : null}
            </Link>
            {user ? (
              <div className="user-chip">
                <span className="user-chip__avatar" aria-hidden="true">
                  {user.display_name.slice(0, 1)}
                </span>
                <span className="user-chip__name">{user.display_name}</span>
                <button type="button" className="user-chip__logout" onClick={handleLogout}>
                  <LogOut size={15} aria-hidden="true" />
                  <span>退出</span>
                </button>
              </div>
            ) : (
              <Link to="/login" className="login-link">
                <User size={17} aria-hidden="true" />
                登录
              </Link>
            )}
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileOpen((open) => !open)}
              aria-expanded={mobileOpen}
              aria-controls="store-mobile-menu"
              aria-label={mobileOpen ? "关闭导航菜单" : "打开导航菜单"}
            >
              {mobileOpen ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
            </button>
          </div>
        </div>
        {mobileOpen ? (
          <div className="mobile-menu" id="store-mobile-menu">
            <nav aria-label="移动端导航">
              <NavLink to="/" end>首页</NavLink>
              <NavLink to="/orders">我的订单</NavLink>
              <NavLink to="/after-sales">售后中心</NavLink>
              <NavLink to="/cart">购物车</NavLink>
            </nav>
            <form role="search" onSubmit={submitSearch}>
              <Search size={16} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索日常好物"
                aria-label="移动端搜索商品"
                maxLength={100}
              />
              <button type="submit">搜索</button>
            </form>
            {user ? (
              <div className="mobile-menu__user">
                <span>{user.display_name}</span>
                <button type="button" onClick={handleLogout}>
                  <LogOut size={15} aria-hidden="true" />
                  退出登录
                </button>
              </div>
            ) : (
              <Link className="mobile-menu__login" to="/login">
                登录 / 进入会员空间
              </Link>
            )}
          </div>
        ) : null}
      </header>

      <main className="site-main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="site-footer__brand">
          <BrandMark />
          <div>
            <strong>小满商城</strong>
            <p>把日常器物，放进一束柔和的星辉里。</p>
          </div>
        </div>
        <div className="site-footer__links">
          <div>
            <span className="eyebrow">EXPLORE</span>
            <Link to="/">本期甄选</Link>
            <Link to="/cart">购物车</Link>
          </div>
          <div>
            <span className="eyebrow">SERVICE</span>
            <Link to="/orders">我的订单</Link>
            <Link to="/after-sales">售后中心</Link>
          </div>
        </div>
        <div className="site-footer__note">
          <span>本地演示环境 · 模拟支付 · 模拟物流</span>
          <span>所有账号、商品、订单均为虚构 · 禁止公网部署</span>
          <span className="site-footer__code">SILVER PROTOCOL / STOREFRONT-01</span>
        </div>
      </footer>
    </div>
  );
}

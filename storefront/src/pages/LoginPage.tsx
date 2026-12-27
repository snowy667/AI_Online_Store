import { ArrowRight, Eye, EyeOff, Lock, ShoppingBag, User } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { errorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Backdrop, BrandMark } from "../components/Backdrop";
import { Button, Field, InlineNotice } from "../components/ui";

export function LoginPage() {
  const { user, login, sessionNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) navigate(from, { replace: true });
  }, [user, from, navigate]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: { username?: string; password?: string } = {};
    if (!username.trim()) nextErrors.username = "请输入账号";
    if (!password) nextErrors.password = "请输入密码";
    setFieldErrors(nextErrors);
    setError("");
    if (Object.keys(nextErrors).length > 0) return;
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      navigate(from, { replace: true });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemo(name: "demo01" | "demo02") {
    setUsername(name);
    setPassword("DemoOnly123!");
    setError("");
    setFieldErrors({});
    clearSessionNotice();
  }

  return (
    <div className="login-screen login-screen--store">
      <Backdrop variant="storefront" />
      <div className="login-frame">
        <section className="login-visual" aria-label="小满商城介绍">
          <div className="login-visual__brand">
            <BrandMark />
            <div>
              <span>小满商城</span>
              <small>XIAOMAN · SILVER EDITION</small>
            </div>
          </div>
          <div className="login-visual__copy">
            <p className="eyebrow">SILVER CHAPTER // EVERYDAY OBJECTS</p>
            <h1>
              把日常，
              <br />
              <em>过成银色诗篇。</em>
            </h1>
            <p>
              从一只保温杯到一张桌面，精选日用品在白银与香槟金的光里重新排列。
              轻松选购，清楚追踪每一份订单。
            </p>
          </div>
          <div className="login-visual__axes">
            <div>
              <span className="axis-index">01</span>
              <strong>精挑日常</strong>
              <small>水杯 / 雨具 / 收纳 / 箱包</small>
            </div>
            <div>
              <span className="axis-index">02</span>
              <strong>规格清晰</strong>
              <small>价格与可售库存实时读取</small>
            </div>
            <div>
              <span className="axis-index">03</span>
              <strong>妥帖售后</strong>
              <small>签收后可申请整单退货退款</small>
            </div>
          </div>
          <div className="login-visual__coords">
            <span>STORE-01</span>
            <span>LOCAL DEMO ENVIRONMENT</span>
          </div>
        </section>
        <section className="login-panel">
          <div className="login-card cut-card">
            <div className="login-card__top">
              <span className="login-card__emblem">
                <ShoppingBag size={22} aria-hidden="true" />
              </span>
              <div>
                <p className="eyebrow">MEMBER ACCESS</p>
                <h2>欢迎回来</h2>
              </div>
            </div>
            <p className="login-card__lead">
              登录后查看购物车、订单与售后进度。访问令牌仅保存在内存，刷新页面后需重新登录。
            </p>
            {sessionNotice && !error ? (
              <InlineNotice tone="warning">{sessionNotice}</InlineNotice>
            ) : null}
            <form onSubmit={handleSubmit} noValidate>
              <Field label="账号" htmlFor="store-username" required error={fieldErrors.username}>
                <div className="input-shell">
                  <User size={17} aria-hidden="true" />
                  <input
                    id="store-username"
                    name="username"
                    className="input input--with-icon"
                    value={username}
                    onChange={(event) => {
                      setUsername(event.target.value);
                      if (sessionNotice) clearSessionNotice();
                    }}
                    autoComplete="username"
                    placeholder="如 demo01"
                    disabled={submitting}
                    aria-invalid={Boolean(fieldErrors.username)}
                  />
                </div>
              </Field>
              <Field label="密码" htmlFor="store-password" required error={fieldErrors.password}>
                <div className="input-shell">
                  <Lock size={17} aria-hidden="true" />
                  <input
                    id="store-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    className="input input--with-icon input--with-action"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (sessionNotice) clearSessionNotice();
                    }}
                    autoComplete="current-password"
                    placeholder="输入登录密码"
                    disabled={submitting}
                    aria-invalid={Boolean(fieldErrors.password)}
                  />
                  <button
                    type="button"
                    className="input-action"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "隐藏密码" : "显示密码"}
                  >
                    {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                  </button>
                </div>
              </Field>
              {error ? (
                <div className="form-error" role="alert">
                  {error}
                </div>
              ) : null}
              <Button type="submit" variant="primary" className="btn--block btn--tall" loading={submitting}>
                {submitting ? "正在验证身份" : "进入银辉商城"}
                {!submitting ? <ArrowRight size={17} aria-hidden="true" /> : null}
              </Button>
            </form>
            <div className="demo-credentials">
              <span>本地演示账号 · 密码 DemoOnly123!</span>
              <div>
                <button type="button" onClick={() => fillDemo("demo01")} disabled={submitting}>
                  填入 demo01
                </button>
                <button type="button" onClick={() => fillDemo("demo02")} disabled={submitting}>
                  填入 demo02
                </button>
              </div>
            </div>
          </div>
          <p className="login-panel__footnote">
            模拟支付 · 模拟物流 · 虚构演示数据 · 禁止公网部署
          </p>
        </section>
      </div>
    </div>
  );
}

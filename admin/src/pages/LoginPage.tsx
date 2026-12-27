import { ArrowRight, Eye, EyeOff, Lock, ShieldCheck, User } from "lucide-react";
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
  const explicitFrom = (location.state as { from?: string } | null)?.from;
  const from = explicitFrom ?? (user?.role === "SUPPORT" ? "/orders" : "/products");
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
    if (!username.trim()) nextErrors.username = "请输入员工账号";
    if (!password) nextErrors.password = "请输入密码";
    setFieldErrors(nextErrors);
    setError("");
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const loggedIn = await login(username.trim(), password);
      navigate(
        explicitFrom ?? (loggedIn.role === "SUPPORT" ? "/orders" : "/products"),
        { replace: true },
      );
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemo(name: "admin" | "support") {
    setUsername(name);
    setPassword("DemoOnly123!");
    setError("");
    setFieldErrors({});
    clearSessionNotice();
  }

  return (
    <div className="login-screen login-screen--admin">
      <Backdrop variant="admin" />
      <div className="login-frame">
        <section className="login-visual" aria-label="小满经营台介绍">
          <div className="login-visual__brand">
            <BrandMark />
            <div>
              <span>小满经营台</span>
              <small>XIAOMAN OPERATIONS</small>
            </div>
          </div>
          <div className="login-visual__copy">
            <p className="eyebrow">SILVER PROTOCOL // STAFF TERMINAL</p>
            <h1>
              经营有序，
              <br />
              <em>万物有光。</em>
            </h1>
            <p>
              连接商品、库存、订单履约与售后工单的统一经营终端。
              每一笔库存变更、每一次审核决定，都清楚留痕。
            </p>
          </div>
          <div className="login-visual__axes">
            <div>
              <span className="axis-index">01</span>
              <strong>商品与库存</strong>
              <small>SPU / SKU / 库存流水</small>
            </div>
            <div>
              <span className="axis-index">02</span>
              <strong>订单履约</strong>
              <small>支付 / 发货 / 签收</small>
            </div>
            <div>
              <span className="axis-index">03</span>
              <strong>售后审核</strong>
              <small>批准 / 拒绝 / 模拟退款</small>
            </div>
          </div>
          <div className="login-visual__coords">
            <span>OPS-01</span>
            <span>LOCAL DEMO ENVIRONMENT</span>
          </div>
        </section>

        <section className="login-panel">
          <div className="login-card cut-card">
            <div className="login-card__top">
              <span className="login-card__emblem">
                <ShieldCheck size={22} aria-hidden="true" />
              </span>
              <div>
                <p className="eyebrow">STAFF ACCESS</p>
                <h2>员工登录</h2>
              </div>
            </div>
            <p className="login-card__lead">
              仅限管理员与售后专员。消费者账号无法登录经营终端。
            </p>
            {sessionNotice && !error ? (
              <InlineNotice tone="warning">{sessionNotice}</InlineNotice>
            ) : null}
            <form onSubmit={handleSubmit} noValidate>
              <Field label="员工账号" htmlFor="admin-username" required error={fieldErrors.username}>
                <div className="input-shell">
                  <User size={17} aria-hidden="true" />
                  <input
                    id="admin-username"
                    name="username"
                    className="input input--with-icon"
                    value={username}
                    onChange={(event) => {
                      setUsername(event.target.value);
                      if (sessionNotice) clearSessionNotice();
                    }}
                    autoComplete="username"
                    placeholder="如 admin / support"
                    disabled={submitting}
                    aria-invalid={Boolean(fieldErrors.username)}
                  />
                </div>
              </Field>
              <Field label="密码" htmlFor="admin-password" required error={fieldErrors.password}>
                <div className="input-shell">
                  <Lock size={17} aria-hidden="true" />
                  <input
                    id="admin-password"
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
                {submitting ? "正在验证身份" : "进入经营终端"}
                {!submitting ? <ArrowRight size={17} aria-hidden="true" /> : null}
              </Button>
            </form>
            <div className="demo-credentials">
              <span>本地演示账号 · 密码 DemoOnly123!</span>
              <div>
                <button type="button" onClick={() => fillDemo("admin")} disabled={submitting}>
                  填入 admin
                </button>
                <button type="button" onClick={() => fillDemo("support")} disabled={submitting}>
                  填入 support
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

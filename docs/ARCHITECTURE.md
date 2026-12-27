# 系统架构

```mermaid
flowchart LR
  U[消费者端 React] --> API[FastAPI 路由]
  A[管理端 React] --> API
  API --> S[业务 Service]
  S --> R[Repository / 事务]
  R --> DB[(PostgreSQL 16)]
  SEED[种子导入 CLI] --> DB
```

## 目录

```text
storefront/         消费者端独立 SPA（React + TypeScript + Vite）
admin/              管理端独立 SPA
backend/app/        FastAPI 应用：api / services / repositories / models / schemas / auth
backend/alembic/    数据库迁移
backend/tests/      pytest 单元、接口与并发测试
contracts/          对外 OpenAPI 事实源
datasets/           基础种子数据与商品图
tests/acceptance/   需求包原样验收脚本与场景
docs/               产品、架构、契约、测试说明
compose.yaml        四服务本地运行环境
```

## 运行拓扑

- `storefront` 与 `admin` 是独立构建的静态 SPA，由各自容器内的 Nginx 提供 `/` 静态资源和 `/api/` 反向代理；代理会去掉 `/api` 前缀，后端公开路径仍为 `/auth/login`、`/products` 等，无额外前缀。
- 浏览器只请求同源前端地址（3000/3001），不直接访问 Docker 内部主机名。后端同时配置 CORS allowlist，仅允许两个本地前端来源直连。
- `backend` 在启动时执行 `alembic upgrade head`，随后启动 Uvicorn；健康检查访问 `/health`，数据库不可用时失败。
- `db` 使用 PostgreSQL 16，仅挂在内部网络，不映射宿主端口；数据保存在命名卷。
- 种子导入是独立命令，不与启动绑定；支持幂等跳过与仅 demo/test 环境可用的显式重置。

## 后端分层

- `api/`：路由、请求校验、鉴权依赖、HTTP 状态与响应。
- `services/`：业务规则、状态机、权限归属、事务边界、行锁与审计流水。
- `repositories/`：查询与持久化封装。
- `models/`：SQLAlchemy 2 映射、约束、索引。
- `schemas/`：Pydantic 2 严格请求与响应模型。
- `auth/`：Argon2id 密码、HS256 JWT、角色守卫。

所有写业务在 PostgreSQL 事务内完成；并发重复操作通过行锁和当前状态校验保证只生效一次，数据库 `CHECK/UNIQUE/FK` 作为最后防线。

## 前端实现

- `storefront/`：独立 React 18 + TypeScript + Vite SPA。路由包括 `/login`、`/`、`/products/:id`、`/cart`、`/checkout`、`/orders`、`/orders/:id`、`/after-sales`；公开目录可直接访问，购物车、结算、订单与售后由内存身份守卫保护。
- `admin/`：独立 React 18 + TypeScript + Vite SPA。路由包括 `/login`、`/products`、`/inventory`、`/orders`、`/after-sales`；SUPPORT 登录后进入订单履约，只显示订单履约与售后导航，直接访问 ADMIN 页面时展示无权限说明。
- 两个前端都用 React Query 管理服务端状态与请求生命周期，mutation 不自动重试；访问令牌只存于模块内存（不写 localStorage/sessionStorage），刷新即回到登录页，服务端购物车/订单/售后状态不丢失。令牌过期（401）时清除内存身份，在登录页明确提示原因并保留回跳目标，重新登录后继续原页面操作。
- 账户无权限、409 状态冲突、网络结果未知分别有明确提示；下单、支付/取消、发货、确认收货、售后审核遇到未知结果只刷新真实状态，不自动重复提交。
- 两个容器均以 Node 22 构建静态资源，由 Nginx 托管 SPA fallback 与 `/api/` 反向代理（代理去前缀）。商品图和背景纹样全部本地提供，不请求外部素材或字体。
- Playwright 端到端测试位于 `e2e/`，使用系统 Chrome 通道，直接访问 `localhost:3000/3001/8000`，按验收场景覆盖桌面 1440/1280 与移动 390/360。

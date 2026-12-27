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

# 小满商城（AI_Online_Store）

白银金色视觉主题的基础日用品商城：独立消费者端、管理端与共享业务后端，实现商品、购物车、订单、模拟支付、模拟履约、售后与库存闭环。支付与配送均为本地模拟，所有账号、商品与订单均为虚构演示数据，**不得用于公网部署**。

## 快速开始

前置：Docker Desktop（Linux 容器）、Docker Compose、Python 3（仅用于无需依赖的数据校验）。

```bash
# 1. 准备本地环境（.env 已被 .gitignore 忽略，禁止提交）
cp .env.example .env
# 编辑 .env，替换数据库密码与 JWT_SECRET；其余本地默认值可按需调整

# 2. 构建并启动 storefront / admin / backend / db 四服务
docker compose up -d --build
docker compose ps

# 3. 独立导入基础种子（重复执行会跳过，不覆盖业务变更）
docker compose exec backend python -m app.seed --dataset /app/datasets/base-commerce
```

访问地址：

| 入口 | 地址 |
|---|---|
| 消费者商城 | http://localhost:3000 |
| 管理端 | http://localhost:3001 |
| 接口文档 | http://localhost:8000/docs |
| 健康检查 | http://localhost:8000/health |

演示账号（仅隔离的本地环境）：消费者 `demo01`–`demo10`，员工 `admin`、`support`，初始密码均为 `DemoOnly123!`。

## 常用命令

```bash
# 静态校验种子（不写数据库）
python tests/acceptance/validate_dataset.py

# 应用单元/集成测试（在独立测试库 xiaoman_test 中运行）
docker compose exec backend pytest -q

# 黑盒验收：仅对一个刚导入基础种子、可重置的独立测试环境执行；会改写业务数据
python tests/acceptance/smoke.py --confirm-test-db

# 仅 demo/test 环境、且明确确认后重置业务表并重新导入基础种子
docker compose exec -e APP_ENV=demo backend python -m app.seed \
  --dataset /app/datasets/base-commerce --reset --confirm-demo-reset

# 重新验收前从干净卷启动（会删除本项目专用的命名卷，仅限本地演示）
docker compose down -v
docker compose up -d --build
docker compose exec backend python -m app.seed --dataset /app/datasets/base-commerce
```

> `smoke.py` 依赖刚导入的基础种子（如 `S001-1` 初始库存 36），执行后会改变数据库。再次运行前必须重置到全新基础种子状态。`seed --reset` 仅允许 `APP_ENV=demo/test` 且带 `--confirm-demo-reset`；不会删除未知数据库或执行 DROP。

## 文档

- [产品说明](docs/PRODUCT.md)
- [架构与运行拓扑](docs/ARCHITECTURE.md)
- [有效契约与错误码](docs/CONTRACTS.md)
- [测试与验收](docs/TESTING.md)
- [OpenAPI 事实源](contracts/api.openapi.json)
- [工程规范](AGENTS.md)

## 范围

仅建设当前明确的基础商城：无优惠券、真实支付/退款、真实物流、多商家、注册/找回密码、营销或智能体功能。视觉主题按用户要求在需求包基础上调整为原创白银金色科幻 HUD 风格。

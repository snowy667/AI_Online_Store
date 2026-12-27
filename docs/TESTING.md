# 测试与验收说明

## 验收资产

- `datasets/base-commerce/seed.json`、`assets/` 与 `tests/acceptance/` 原样来自需求包。
- `python tests/acceptance/validate_dataset.py`：仅静态校验基础种子，不改数据库。
- `python tests/acceptance/smoke.py --confirm-test-db`：黑盒接口验收，**会写入数据**，只能对独立、刚初始化的测试库执行。
- `tests/acceptance/scenarios.json`：补充场景，由后端集成测试覆盖并在测试报告中映射。

## 运行方式

后端应用测试在 `backend` 容器内执行，使用同一 PostgreSQL 服务中的独立 `*_test` 数据库；测试夹具会拒绝删除数据库名不以 `_test` 结尾的目标，并创建缺失的测试库。

```bash
docker compose exec backend pytest -q
```

页面验收采用浏览器自动化与截图记录，覆盖两个独立前端、360px 消费者端、1280px 管理端与核心业务闭环。

## 状态记录

每阶段完成后在本文件与最终测试报告中追加实际命令、结果、未执行项和已知问题。未执行的测试不得写为通过。

### 阶段 0：工程基线与运行骨架（2026-12-27）

实际执行：

- `docker compose config --quiet`：通过。
- `docker compose up -d --build`：四个镜像构建成功；`db`、`backend`、`storefront`、`admin` 全部为 `healthy`。
- `GET http://localhost:8000/health`：HTTP 200，`{"status":"ok"}`。
- `GET http://localhost:3000/healthz`、`GET http://localhost:3001/healthz`：HTTP 200；两个独立前端标题正确。
- `docker inspect xiaoman-commerce-db-1`：5432 仅容器内部暴露，无宿主发布端口；命名卷 `xiaoman-commerce-pgdata` 已创建。
- 数据库 `alembic_version`：`0001_bootstrap`。
- CORS：`Origin: http://localhost:3000` 预检返回允许来源；`http://evil.example` 返回 400 且无允许头。
- `git check-ignore .env storefront/node_modules storefront/dist`：均被忽略。

尚未执行：业务接口、应用 pytest、浏览器页面验收与 smoke（将在后续阶段执行）。

### 后端业务主体：认证、目录、库存、购物车、订单、履约、售后（2026-12-27）

实际执行：

- `docker compose build backend && docker compose up -d backend`：镜像构建、迁移 `0001_bootstrap → 0002_domain_schema`、健康检查通过。
- 种子首次导入：`IMPORTED: base-commerce-v1（用户 12、商品 6、SKU 18、订单 20、售后 0）`；重复导入输出 `SKIPPED` 并保留数据。
- `python tests/acceptance/validate_dataset.py`：PASS。
- 全新种子下 `python tests/acceptance/smoke.py --confirm-test-db`：**PASS**（catalog、auth、cart、order、state guards、cross-user isolation、shipping、after-sales、stock、cancellation）。
- `docker compose exec -T backend pytest -q --disable-warnings --maxfail=5`：**38 passed**。覆盖：
  - 认证入口角色隔离、统一 401、token 篡改/过期、422 统一错误结构与请求体上限；
  - 公共目录检索/分类/分页/详情、仅上架可见、后台商品/SKU 管理、历史订单快照不可变；
  - 库存查询与绝对值调整、非负/严格整数/原因必填、操作者与差额流水；
  - 购物车非累加、持久化、用户隔离、实时价格、不占库存；
  - 订单服务端计价、超卖回滚、购物车清理、支付/取消状态机、重复操作 409、并发下单/支付/取消竞争；
  - 发货唯一物流、跨端可见、确认收货归属与状态校验；
  - 售后仅签收可申请、一单一售后、审核原因、批准退款并恢复每个 SKU 库存一次、拒绝不变更订单库存、并发审核幂等；
  - 补充场景 T05-ROLLBACK、T05-STATE、T06-ROLE、T01-IMPORT、T04-REJECT。
- 重置守卫：`--reset` 缺少 `--confirm-demo-reset` 返回退出码 2 且不修改数据；带确认仅在 demo/test 执行，重置后种子导入成功。
- 接口面核对：需求包 OpenAPI 的 32 个方法与路径均已在 FastAPI 实现，无缺失或额外路径。
- 依赖锁与容器 `pip freeze` 对比一致（运行时与测试依赖）。

尚未执行：双端页面与浏览器 E2E 验收（前端业务页面将在下一阶段实现）。

### 阶段 3–8：双端页面、联调与最终验收（2026-12-27）

实际执行：

- `storefront` 与 `admin` 分别通过 `npm run build`（TypeScript 检查 + Vite 构建）；容器由 Node 22 多阶段构建，Nginx 提供静态资源与 `/api/` 代理。
- 真实 Chrome 走查并截图：消费者端桌面 1440px、移动 390px；管理端登录、商品、库存、订单与售后页面均正常，无浏览器控制台错误。
- 最终在**确认属于本项目的命名卷**上执行 `docker compose down -v` 后 `docker compose up -d --build`，四服务全部 healthy，PostgreSQL 无宿主发布端口。
- 全新卷上：首次种子导入成功、重复导入 `SKIPPED`；`validate_dataset.py` PASS；`smoke.py --confirm-test-db` PASS；缺少确认参数的 `--reset` 返回退出码 2 且不改数据。
- `docker compose exec -T backend pytest -q --disable-warnings`：**38 passed**。
- `cd e2e && npm test`（Playwright 1.66.1，系统 Chrome 159）：最终 **12 passed (1.2m)**；第 12 条为登录令牌过期后提示、回跳原订单并重新登录继续确认收货的回归用例。
- `npm run screenshots` 从干净基础种子生成 9 张截图证据至 `docs/screenshots/`，无页面错误。
- 追踪文件检查：`.env`、`node_modules`、`dist`、Playwright 报告/结果目录均未入 Git。

完整结果、场景追踪与未执行项见 [最终验收与测试报告](TEST_REPORT.md)。

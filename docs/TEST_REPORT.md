# 最终验收与测试报告

- 项目：小满商城（AI_Online_Store）
- 验收日期：2026-12-27（Australia/Sydney）
- 范围：基础商城双前端、FastAPI 后端、PostgreSQL 16、迁移/种子、Compose、契约、安全、测试与文档
- 结论：**最终验收通过**。需求包静态校验、原样 `smoke.py`、后端 pytest、双端 Playwright 与全新卷运行验收均通过。

## 1. 最终验收环境

| 项目 | 版本/配置 |
|---|---|
| 操作系统/浏览器 | Windows，Chrome 159.0.8154.113（Playwright channel: chrome，headless） |
| Docker / Compose | Docker 29.10.2 / Docker Compose v5.8.1 |
| 容器运行时 | 后端 Python 3.12-slim；前端 Node 22 Alpine 构建 + Nginx 1.27 Alpine；数据库 PostgreSQL 16 Alpine |
| 后端依赖 | 通过 `backend/requirements.lock` 精确锁定（运行时 + 本地验收测试工具），已在空卷重建镜像中实际安装 |
| 前端依赖 | `storefront/package-lock.json`、`admin/package-lock.json`、`e2e/package-lock.json` 锁定 |
| 验收 URL | storefront `http://localhost:3000`；admin `http://localhost:3001`；API `http://localhost:8000` |
| 隔离环境 | 本项目 Compose 命名卷 `xiaoman-commerce-pgdata`（labels：project=xiaoman-commerce，volume=pgdata） |

**注意**：`smoke.py`、`seed --reset --confirm-demo-reset` 以及 Playwright 的 `resetSeed()` 都会修改数据。它们只允许用于本项目专用的本地隔离演示环境；不要指向真实、共享或未知数据库。

## 2. 最终实际执行结果

最终验收先确认命名卷归属，再执行 `docker compose down -v`（只删除上述确认过的本地演示卷）与 `docker compose up -d --build`，以下均在全新空卷环境完成：

| 步骤 | 实际命令 | 结果 |
|---|---|---|
| 四服务启动 | `docker compose up -d --build`、`docker compose ps` | `storefront/admin/backend/db` 全部 `Up (healthy)` |
| 端口隔离 | `docker inspect xiaoman-commerce-db-1 --format '{{json .NetworkSettings.Ports}}'` | `{"5432/tcp":null}`，数据库无宿主发布端口 |
| 首次种子导入 | `docker compose exec backend python -m app.seed --dataset /app/datasets/base-commerce` | `IMPORTED: base-commerce-v1（用户 12、商品 6、SKU 18、订单 20、售后 0）` |
| 幂等重复导入 | 同一命令再次执行 | `SKIPPED: 种子已导入（base-commerce-v1），保留现有业务数据。` |
| 静态数据校验 | `python tests/acceptance/validate_dataset.py` | `PASS: base seed counts, IDs, foreign keys, order amounts, statuses, stock, assets` |
| 原样黑盒验收 | 全新种子下 `python tests/acceptance/smoke.py --confirm-test-db` | `PASS: catalog, auth, cart, order, state guards, cross-user isolation, shipping, after-sales, stock, cancellation` |
| 重置守卫 | `... --reset`（无确认参数） | 输出 `REFUSED: 重置必须同时提供 --confirm-demo-reset。`，退出码 2，数据未修改 |
| 恢复全新种子 | `... --reset --confirm-demo-reset`，`APP_ENV=demo` | `IMPORTED: base-commerce-v1(...)` |
| 后端自动化测试 | `docker compose exec -T backend pytest -q --disable-warnings` | **38 passed in 5.61s** |
| 浏览器端到端验收 | `cd e2e && npm test`，Playwright 1.66.1 | 首版空卷验收 11 passed；登录过期 UX 修复后全量复跑 **12 passed (1.2m)** |
| 截图证据 | `npm run screenshots`（干净基础种子） | `docs/screenshots/` 生成 9 张 JPG，无页面错误 |
| 交付卫生 | `git ls-files` 检查 | `.env`、`node_modules/`、`dist/`、`playwright-report/`、`test-results/`、`.agent-work/` 均未跟踪 |

## 3. 后端自动化测试（38 项）

运行位置：`backend` 容器，独立测试库名以 `_test` 结尾，测试夹具拒绝非 `_test` 库名，只清理本应用的已知表。

| 测试文件 | 数量 | 覆盖重点 |
|---|---:|---|
| `tests/test_auth.py` | 4 | 消费者/员工登录入口角色隔离、错误凭证统一 401、token 缺失/篡改/过期、`/auth/me`、422 错误统一结构 |
| `tests/test_seed.py` | 2 | 真实种子导入与 Argon2id 哈希、重复导入跳过并保留业务修改、环境/确认双重重置守卫 |
| `tests/test_catalog.py` | 5 | 公共列表搜索/分类/分页/稳定排序、空结果、商品详情全 SKU（含缺货）、库存接口、仅上架可见、ADMIN 商品/SKU 编辑、历史订单快照不变、SUPPORT/CUSTOMER 403 |
| `tests/test_inventory.py` | 2 | 库存查询与 SKU 搜索、绝对值调整、差额/原因/操作者流水、负值/浮点/字符串/缺失原因 422、SUPPORT 403 |
| `tests/test_cart.py` | 2 | 空购物车、非累加 PUT、删除幂等、用户隔离、严格整数、不占库存、实时价格、角色限制 |
| `tests/test_orders.py` | 6 | 服务端重算与不可变快照、忽略客户端伪造金额/用户、混合缺货整单回滚、下架/不存在/非法行、支付/取消状态机、重复 409、库存只恢复一次、订单列表排序筛选与归属 |
| `tests/test_fulfillment.py` | 3 | 仅 PAID 发货、唯一物流记录、ADMIN/SUPPORT 均可发货、消费者不可发货、承运商/单号必填、仅订单归属且 SHIPPED 可确认收货、跨端状态一致 |
| `tests/test_after_sales.py` | 5 | 仅 DELIVERED 可申请、归属 404、一单一售后、草稿/空原因 422、拒绝不变订单库存、批准同事务改单/退款/恢复每个 SKU 一次、审核人/原因/时间留痕、重复审核 409、并发审核幂等、完整多 SKU 闭环 |
| `tests/test_concurrency.py` | 3 | 并发下单防超卖（库存不为负）、支付与取消竞争仅一个成功、并发重复支付只生效一次 |
| `tests/test_security_and_acceptance_scenarios.py` | 6 | 统一 404/405/422、CORS allowlist、请求体 1MiB 上限、角色矩阵，以及补充场景 T05-ROLLBACK、T05-STATE、T06-ROLE、T01-IMPORT、T04-REJECT |
| **合计** | **38** | 全部通过 |

## 4. 浏览器 E2E 验收（12 项）

运行位置：宿主机 `e2e/`，通过真实 Nginx 前端访问 `/api/` 代理到后端；每条用例开始前重置隔离的本地演示种子，单 worker 顺序执行。

| 用例 | 覆盖 |
|---|---|
| 核心业务闭环 | demo01 搜索“保温杯”→详情选择蓝色 500ml（缺货 SKU 禁用）→数量 2→购物车 ¥158.00→结算→创建待支付订单→确认模拟支付→admin 后台搜索订单→填写物流单号发货→消费者刷新订单/物流→确认收货→申请整单售后→admin 两步确认批准→消费者看到已退款和审核原因→管理端库存恢复为 36 |
| 管理端商品/SKU 与库存 | admin 新建 SPU→添加 SKU（初始库存 8）→编辑名称/价格（库存保持 8）→消费者端检索新品与价格→确认下架→消费者空结果→重新上架→消费者重新可见→库存绝对值 8→3 显示 -5 与低库存徽标；SUPPORT 默认进入订单履约且导航不暴露商品/库存管理 |
| 空结果/缺货/刷新/令牌 | 搜索空结果与清空筛选、缺货规格无法选择、SKU 必选、购物车跨刷新重新登录后保留；`localStorage`/`sessionStorage` 均无令牌 |
| 取消待支付订单 | 下单预扣库存（30→29）→确认取消弹窗→已取消→库存恢复 30→支付与取消按钮消失 |
| 409 库存冲突 | 结算前外部调低库存→提交订单返回 409 可售库存不足→错误可见、刷新后按钮禁用、未生成部分订单（demo01 仍仅 2 笔种子订单）、库存未被扣减 |
| 网络结果未知不重试 | 拦截 `POST /api/orders` 仅一次并强制网络失败→提示订单创建结果未知、提交按钮禁用、不自动二次提交（计数=1）→引导进入订单列表且无多余订单 |
| 仅已签收可申请 | demo01 只有待支付/已发货种子订单，售后表单显示暂无可申请订单且无选择控件 |
| 售后拒绝 | demo04 对 O004 申请→support 审核选择拒绝并两步确认→消费者刷新看到已拒绝、审核原因、订单仍已签收、无再次申请入口、相关工单显示已拒绝、库存仍为 50 |
| 登录隔离与退出 | 消费者账号无法登录经营终端、员工账号无法登录消费者端；未登录访问受保护路由回跳原页面；退出清理内存身份并回到登录页 |
| 消费者 360px | 无水平溢出、商品网格 2 列、键盘 Tab 焦点可见、移动菜单开合、详情与购物车在 360px 下可用 |
| 管理端 1280px | 左侧导航宽约 232px（规范约 220px）、登录/商品/库存/订单/售后五页无页面水平溢出且可导航 |
| 登录过期回归 | 模拟确认收货时令牌过期返回 401：不产生部分写入；清除内存身份后登录页显示“登录已过期”，重新登录回到原订单 `O011`，再次确认收货成功并持久化为 DELIVERED |

### 4.1 验收原始证据摘要

```text
IMPORTED: base-commerce-v1（用户 12、商品 6、SKU 18、订单 20、售后 0）。
SKIPPED: 种子已导入（base-commerce-v1），保留现有业务数据。
PASS: base seed counts, IDs, foreign keys, order amounts, statuses, stock, assets
PASS: catalog, auth, cart, order, state guards, cross-user isolation, shipping, after-sales, stock, cancellation
REFUSED: 重置必须同时提供 --confirm-demo-reset。
38 passed in 5.61s
12 passed (1.2m)
```

## 5. 需求验收追踪

| 验收 ID | 通过依据 |
|---|---|
| T01 全新环境启动、迁移、初始化 | 空卷重建四服务 healthy；首次导入 6 SPU/18 SKU/10 消费者/2 员工/20 订单；重复导入跳过并保留变更（`test_seed.py`、E2E T01-IMPORT 场景） |
| T02 登录、搜索、详情、SKU、购物车 | `test_auth.py`、`test_cart.py`、`test_catalog.py`；E2E 空结果/缺货禁用/购物车跨刷新 |
| T03 下单、支付、重复支付、双端同一订单 | `test_orders.py`、`test_concurrency.py`；E2E 核心闭环中双上下文同一订单显示发货/发货后物流；重复支付由后端测试与 smoke 验证 409 且库存不变 |
| T04 发货、收货、售后批准/拒绝 | `test_fulfillment.py`、`test_after_sales.py`；E2E 核心闭环（批准）与售后拒绝场景 |
| T05 缺货、非法数量、取消、非法状态 | `test_orders.py`、`test_after_sales.py`、`test_security_and_acceptance_scenarios.py`；E2E 409 库存冲突与取消恢复一次 |
| T06 跨用户、角色越权 | 后端权限/归属测试（404/403 且数据不变）；E2E 登录入口隔离、SUPPORT 导航与权限边界、他人订单 404 由后端验证 |
| T07 双端页面、运行与交付 | 两个独立 SPA、后端与 Compose 跑通；Playwright 12 项 + 360px/1280px 无溢出/可操作；依赖锁、迁移、种子、README、AGENTS、产品/架构/契约/测试文档与截图证据齐全 |

## 6. 页面截图证据

截图位于 `docs/screenshots/`，由 `e2e/scripts/capture-screenshots.mjs` 在干净基础种子下用真实 Chrome 生成：

| 截图 | 内容 |
|---|---|
| `storefront-login.jpg` | 消费者端白银金登录页（星环 HUD 主视觉） |
| `storefront-home.jpg` | 已登录消费者首页：主视觉、实时目录计数、搜索/分类工具栏 |
| `storefront-product.jpg` | 通勤保温杯详情：规格选择、库存/价格、加购区 |
| `storefront-home-mobile.jpg` | 390px 移动端首页（2 倍像素密度） |
| `storefront-product-mobile.jpg` | 390px 移动端商品详情 |
| `admin-login.jpg` | 管理端员工登录页 |
| `admin-products.jpg` | 管理端商品目录与操作列 |
| `admin-inventory.jpg` | 管理端库存台账与调整入口 |
| `admin-orders.jpg` | 管理端订单列表与筛选 |

## 7. 测试中发现并修复的问题

以下问题均在阶段测试中复现、修复并重新验收：

1. 创建订单时订单主记录与库存流水同一 flush，流水外键先插入导致 500；改为先 flush 订单主记录，失败仍整单回滚（smoke 复验通过）。
2. 创建 SKU 的初始库存流水引用尚未 flush 的 SKU 行；显式 flush 后流水与 SKU 同事务生效。
3. 发货后已加载的订单响应关系缓存仍为 `shipment: null`；通过关系赋值使响应和跨端详情可见新物流。
4. SUPPORT 原本可在管理端看到 ADMIN 导航并进入商品/库存页面；已改为角色化导航、SUPPORT 登录默认进入订单履约、直接访问 ADMIN 页面展示无权限说明，后端 403 仍保留。
5. 登录令牌过期（默认 30 分钟）后，确认收货等操作会按安全规则返回 401 并退出到登录页，但原先没有说明原因；已改为在登录页明确显示“登录已过期，请重新登录后继续。”、重新登录自动回到原订单，并新增 E2E 回归用例。过期请求不会写入订单状态；如本地演示需要更长有效期，可通过 `.env` 的 `ACCESS_TOKEN_EXPIRE_MINUTES` 调整后重建 backend，默认值保持 30 分钟。

## 8. 未执行项与已知限制

- 未做 Firefox/Safari 或真机矩阵；浏览器验收使用本机 Chrome 的无头模式，移动端通过 360px/390px 视口与触控上下文模拟。最终环境未报告页面脚本错误或水平溢出。
- 未做真实支付、真实退款、真实物流、真实短信/邮件、多商家或高可用多副本压测；这些属于需求明确非目标或超出本地演示范围。
- 真实公网部署、TLS 终止、外部密钥管理不在范围；随包演示账号仅限隔离本地环境。
- 没有未解决的验收失败项；若后续重置脚本被指向非本项目数据库，应停止并重新确认目标。

## 9. 复现步骤

```bash
# 1) 仅本项目本地环境：从干净命名卷重建
docker compose down -v
docker compose up -d --build

# 2) 首次导入与静态校验
docker compose exec backend python -m app.seed --dataset /app/datasets/base-commerce
python tests/acceptance/validate_dataset.py

# 3) 全新种子黑盒验收（会写库）
python tests/acceptance/smoke.py --confirm-test-db

# 4) 后端测试（独立 *_test 数据库）
docker compose exec backend pytest -q --disable-warnings

# 5) 浏览器 E2E（宿主 Chrome；每个用例会重置隔离的本地种子）
cd e2e
npm ci
npm test
cd ..

# 6) 可选：重新生成截图（先恢复干净种子，再回到 e2e 目录）
docker compose exec backend python -m app.seed \
  --dataset /app/datasets/base-commerce --reset --confirm-demo-reset
cd e2e
npm run screenshots
```

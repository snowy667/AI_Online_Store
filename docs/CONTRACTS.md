# 有效契约

对外请求/响应字段、类型与约束以 [`contracts/api.openapi.json`](../contracts/api.openapi.json) 为准；业务语义见需求包 API 契约与本文补充约定。

## 通用约定

- 后端 Base URL：`http://localhost:8000`，无 `/api` 前缀；两个前端通过同源 `/api` 反代访问，代理去前缀。
- JSON UTF-8；认证请求使用 `Authorization: Bearer <token>`；访问令牌仅保存在前端内存，刷新后重新登录。
- 错误统一 `{"code":"...","message":"..."}`；成功不包装错误。
- 分页默认 `page=1, page_size=20`，`page_size` 最大 100；搜索词最长 100 字符；非法页码/参数统一 422 `VALIDATION_ERROR`。
- 所有列表按 ID 升序稳定排序；订单列表按 `created_at DESC, id DESC`。购物车按 SKU ID 升序。
- 时间使用 UTC ISO8601。

## 错误码

| HTTP | code | 场景 |
|---|---|---|
| 401 | `UNAUTHORIZED` | 未登录、token 无效/过期、登录凭证错误（统一“用户名或密码错误”） |
| 403 | `FORBIDDEN` | 角色无权访问，包括消费者/员工登录入口混用 |
| 404 | `NOT_FOUND` | 资源不存在或不属于当前消费者 |
| 409 | `INSUFFICIENT_STOCK` | 下单库存不足，整单回滚 |
| 409 | `PRODUCT_INACTIVE` | 下单时商品已下架 |
| 409 | `INVALID_STATE` | 状态机不允许或重复执行写操作 |
| 409 | `AFTER_SALE_EXISTS` | 同一订单已有售后记录（含已拒绝） |
| 413 | `PAYLOAD_TOO_LARGE` | 请求体超过 1 MiB 安全上限 |
| 422 | `VALIDATION_ERROR` | 请求字段、类型、范围或必填校验失败 |
| 500 | `INTERNAL_ERROR` | 未预期服务端错误，不泄露堆栈与数据库细节 |

## 补充约定（不改变 OpenAPI 字段）

- 必需的业务文本（审核原因、库存调整原因、承运商、物流单号、售后原因等）去除首尾空白后不得为空，否则 422。
- 公共商品列表、商品详情与 SKU 库存接口只接受上架商品；下架或不存在的公开详情/库存返回 404。
- 请求体多余字段不参与计算；价格、库存、用户、角色、总额永远由服务端决定。
- 购物车设置数量为非累加；删除不存在项按幂等成功返回当前购物车。
- 购物车价格与合计实时取当前 SKU 价格；下单时快照固化，后续改价不影响历史订单。
- 管理端创建 SKU 的初始库存、人工绝对量调整、订单预扣/取消恢复、售后退款恢复均写入 `inventory_movements`，记录操作者、原因与关联订单（适用时）。
- 无 `/auth/logout` 接口；前端退出清理内存 token。JWT 有效期默认 30 分钟，不提供刷新令牌。
- 请求体上限 1 MiB；密码使用 Argon2id；JWT 使用 HS256。

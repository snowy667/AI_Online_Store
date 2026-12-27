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

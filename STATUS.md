# STATUS

## 当前阶段
- **留白 v5（统一子步骤清单 + 全站触摸/鼠标拖拽排序）已完成并构建上线**，服务运行在 `http://localhost:3001`。

## 本轮已落地
- **统一子步骤 `steps: StepItem[]`（[StepChecklist.tsx](file:///d:/Workspace/life-frame/src/components/StepChecklist.tsx)）**：
  - `今天 -> 今日安排`（点滑块展开）与 `厚度` 盼头卡片（点清单图标展开）共用同一套原地子步骤清单，不拆就零噪音，拆了自动显示 `x/y` 进度。
  - 已撤掉之前别扭的「放到今天」复制弹窗与 `近期盼头` 置顶横幅。
- **全站拖拽排序（[useDragReorder.ts](file:///d:/Workspace/life-frame/src/hooks/useDragReorder.ts) + `POST /api/reorder`）**：
  - 基于 Pointer Events 实现（手机触摸 + 电脑鼠标通用），覆盖 `长期底座`（`调整`态）、`今日安排`、`厚度`、`留痕 -> 记录 / 日常 / 底座总览`，顺序实时持久化到 SQLite `sort_order`。
- **数据库**：`anchors / tasks_v3 / wishes / traces` 均已安全迁移增加 `sort_order`，`tasks_v3 / wishes` 增加 `steps` JSON 列。

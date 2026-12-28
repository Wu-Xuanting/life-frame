# life-frame（留白）工作区规则

- 技术栈：Bun 1.4+ 全栈单仓（前端 Vite + React 19 + TypeScript + Tailwind v4 + PWA，后端 Hono + `bun:sqlite`）。
- 包管理与运行统一使用 `bun`（禁止混用 `npm`）。本机 `node` 版本较低，前端构建与开发统一用 `bun --bun vite`。
- 领域真源：`shared/framework.ts` 定义 `实事 / 玩 / 睡觉` 三桶分类、统一长期底座（`LongTermAnchor`）、厚度 5 类（`ThicknessTypeId`）、日常留痕标签（`daily`）与 `inferTraceTag` 推荐规则，前后端共用。
- 数据存储：SQLite 文件默认位于 `data/life-frame.sqlite`（已忽略提交），前端 `localStorage` 仅作离线缓存与待同步队列（`life_frame_pending_ops_v3`）。
- 常用命令：
  - `bun run dev`：并行启动后端 API (`:3001`) 与前端 Vite (`:5173`，代理 `/api`)
  - `bun run build`：构建前端静态资源到 `dist/`
  - `bun run start`：单进程启动 Hono 服务（托管 `/api/*` 与 `dist/`）
  - `bun run typecheck`：TypeScript 类型检查

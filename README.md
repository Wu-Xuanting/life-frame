# 留白 · Life Frame

一个轻量的生活框架记录工具，把一天从「排满小时块」的焦虑里解出来——只管三件事：**今天做什么、接下来想做什么、已经沉淀了什么**。

支持 **Web（Bun + Hono + SQLite）** 与 **Android 独立版 APK（Capacitor 本地存储）** 两种运行方式。

## 核心结构

底部只有三个页面，按时间态切分：

| 页面 | 定位 | 内容 |
| --- | --- | --- |
| **今天** | 当下发生 | **长期底座**（每天 / 每周固定推进）+ **今日安排**（`实事` / `玩`） |
| **待办** | 还没发生 | **想做的**（作品 / 关系 / 跨度 / 探索 / 沉浸）+ **事项**（可一键移入今天） |
| **厚度** | 已经沉淀 | **厚度**（沉淀记录） / **日常**（按天回顾与补记） / **底座总览**（打卡与月汇总） |

### 分类设计
- **实事（5 类）**：`赚钱` / `成长` / `健康` / `日常` / `意义`
- **玩（3 类）**：`兴趣` / `恋爱` / `社交`
- **想做的（5 类厚度）**：`作品` / `关系` / `跨度` / `探索` / `沉浸`

## 功能亮点
- **零压轻交互**：不填小时块，卡片支持子步骤拆解、拖拽排序（真实高度让位 + FLIP 落位）、双向开合抽屉动画。
- **底座软归档**：移出底座保留历史打卡记录，可在「底座总览 → 已归档底座」随时恢复或彻底删除。
- **补记与二次确认**：支持触控日历补记往日记录，所有删除动作均有二次确认，关键操作支持撤销。
- **离线队列 & 备份**：Web 版内置离线待同步队列，支持一键 JSON 导出 / 导入（完整保留子步骤与排序）。

## 技术栈
- **前端**：React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Lucide Icons
- **后端（Web 模式）**：Bun + Hono + `bun:sqlite`
- **移动端（独立版）**：Capacitor 9（`VITE_STANDALONE=1` 时自动切换至本地存储 `localStorage`，不依赖电脑后端）

## 本地运行（Web + SQLite）

```bash
# 安装依赖
bun install

# 开发模式（API :3001 + Vite :5173）
bun run dev

# 类型检查与构建
bun run typecheck
bun run build

# 生产启动（托管 /api/* 与 dist/）
bun run start
```

数据库默认生成在 `data/life-frame.sqlite`（已忽略提交）。

## 构建 Android 独立版 APK

```bash
# 1. 构建纯本地存储前端包
VITE_STANDALONE=1 bun run build

# 2. 同步到 Capacitor Android 工程
bun --bun ./node_modules/@capacitor/cli/bin/capacitor sync android

# 3. 编译 Debug APK（需要 JDK 21 + Android SDK）
cd android
./gradlew assembleDebug
```

产物位于 `android/app/build/outputs/apk/debug/app-debug.apk`。

## License

MIT

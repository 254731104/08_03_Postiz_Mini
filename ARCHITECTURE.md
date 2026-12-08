# Postiz Mini — 架构契约

版本：v1.0（2026-12-08）。所有模块按本文件对齐；改动契约必须先改本文件。

## 1. 技术栈

Cloudflare Pages（静态站点 + Pages Functions），零数据库、零登录、零付费依赖、零环境变量。排程与校验引擎为纯 ES Module，浏览器与 Worker 共用。GitHub 仓库 main 分支直连生产部署。

## 2. 目录与职责

| 路径 | 职责 |
|---|---|
| `lib/schedule.js` | 唯一引擎源：平台规格、字数口径、时区换算、排程分配、风险检测、ICS 生成 |
| `functions/api/health.js` | 健康检查 |
| `functions/api/platforms.js` | 平台规则表 |
| `functions/api/plan.js` | 排程主端点 |
| `functions/api/mcp/tools.js` | Agent 工具清单 |
| `js/app.js` | 工作台交互，优先调 API，失败降级本地引擎 |
| `css/main.css` | 设计系统：4px 网格、CSS 变量、亮/暗主题、响应式 |

## 3. 引擎接口

```js
export const PLATFORMS = [{ id, name, limit, countMode, linkPolicy, hashtagMax, note }]
export function generatePlan({ drafts, platforms, startDate, timezone, slots, days }) -> {
  success: true,
  plan: { summary, items: [{ id, platform, localTime, utcTime, text, firstComment, length, limit, status, issues }] },
  meta: { engine: 'postiz-mini/1.0', generatedAt: ISO, timezone, slotCount }
}
export function buildIcs(plan) -> string
```

`status` 取值：`ok` / `warning` / `error`；`issues[].severity` 取值：`info` / `warning` / `error`。

字数口径：`weighted`（X：URL 计 23，emoji/CJK 计 2）、`graphemes`（Bluesky：按字形；URL 按全文）、`url-23`（Mastodon：URL 计 23）、`characters`（LinkedIn/Telegram：按 Unicode 码点）。链接策略：X 将 URL 剥离到首评，其余平台保留在正文。

时区：仅开放 5 个固定选项（UTC、Asia/Shanghai、Asia/Tokyo、Europe/London、America/New_York），用 `Intl.DateTimeFormat` 的 `shortOffset` 读取真实偏移并做二次迭代，自动处理夏令时；生成的 `utcTime` 为 ISO 8601，界面同时显示本地时间与 UTC。

排程分配：按日期升序、时段升序、平台顺序轮询消费草稿；草稿不足则停止，平台不足则跳过；单平台单日最多 1 帖，因此「同平台当日重复」作为异常输入校验而非正常输出。

## 4. HTTP 接口

| 方法 | 路径 | 请求 | 响应 |
|---|---|---|---|
| GET | `/api/health` | — | `{success:true, service, version, time}` |
| GET | `/api/platforms` | — | `{success:true, platforms:[...]}` |
| POST | `/api/plan` | `{drafts:[string], platforms:[id], startDate, timezone, slots:[HH:MM], days}` | 同 `generatePlan` 结构；错误 `{success:false,error:{code,message}}` |
| GET | `/api/mcp/tools` | — | `{success:true, tools:[{name,description,inputSchema}]}` |

所有 API 返回 `Access-Control-Allow-Origin: *` 与 `Content-Type: application/json; charset=utf-8`，OPTIONS 预检返回 204。

输入约束：`drafts` 1–20 条、每条 1–5000 字符；`platforms` 1–5 个合法 id；`startDate` 为 `YYYY-MM-DD`；`timezone` 属允许列表；`slots` 1–4 个 `HH:MM`；`days` 1–14。违规返回 400。

## 5. 安全与隐私

- 不接收账号、令牌、邮箱；不落盘任何用户输入；计划只在请求生命周期内存在。
- 不在前端或代码内写密钥；Pages 项目无需环境变量。
- 站点仅用 `pages.dev` 域名；canonical / OG / sitemap 全部使用真实部署域名。
- ICS 文件只含用户主动输入的文案与时间，不含任何追踪字段。

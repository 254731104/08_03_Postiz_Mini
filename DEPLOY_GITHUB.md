# Postiz Mini 部署与运维

## 当前部署方式（2026-12-08 起）

Cloudflare Pages，**Connect to Git（连接 Git 仓库）** 模式，项目名 `postiz-mini`，项目 ID `6afe203c-c387-45bc-bcfd-c2655a49f2ad`，账号 Vizone（ID `b149672d98dcf7f176a283bf30ced352`）。源码仓库 `git@github.com:254731104/08_03_Postiz_Mini.git`，生产分支 `main`。推送到 `main` 自动触发生产部署。

构建配置：Framework preset（框架预设）= None，Build command（构建命令）留空，Output directory（输出目录）= `/`，Build caching（构建缓存）= false。

日常更新只需：

```bash
git add -A && git commit -m "..." && git push origin main
```

手动 `wrangler pages deploy` 只作为紧急回退手段。

## 资源与配置

- 无 KV、无 R2、无环境变量、无密钥。
- 域名：`https://postiz-mini.pages.dev`；canonical / OG / sitemap 均使用该域名。
- API 令牌只保存在本机临时目录，不写入项目文件、文档或记忆文件。

## 网络事实（继承 01/02 实测）

- `api.cloudflare.com` 可达；`dash.cloudflare.com` 命令行常被 WAF 拦截。
- GitHub HTTPS 不通，SSH（22 端口）通；推送代码用 SSH remote。
- 创建 GitHub 仓库与 Cloudflare Git 项目均走官方 API，令牌不落盘到项目。
- Cloudflare 同域 `/api/v4/...` 建项目时报 schema 错误时，改用官方 `api.cloudflare.com` 端点；`source.config.repo_id` 必须传字符串或省略。

## 部署后验证

```bash
BASE=https://postiz-mini.pages.dev
curl -s -o /dev/null -w "%{http_code}\n" "$BASE/"
curl -s "$BASE/api/health"
curl -s "$BASE/api/platforms" | head -c 200
curl -s -X POST "$BASE/api/plan" -H 'Content-Type: application/json' \
  -d '{"drafts":["Launch day. https://example.com"],"platforms":["x","linkedin"],"startDate":"2026-12-09","timezone":"Asia/Shanghai","slots":["09:00","20:00"],"days":2}'
curl -s "$BASE/api/mcp/tools" | head -c 200
```

页面逐路径验证见上层目录 `BROWSER_QA_REPORT.md`。

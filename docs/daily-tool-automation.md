# 连续生成工具：目标 10000 个

## 当前行为

目标为站点总计 **10000 个工具页面**，包括已有工具及暂时隐藏但保留路由的工具。启用时已有 97 个工具，不是另外新增 10000 个。

`it-tools-continuous.service` 开机自动运行，按以下顺序串行循环：

1. 读取 Git 中实际工具页面数量，持久化下一任务编号。
2. 在独立 worktree 中新增一个不重复且完整可用的工具。
3. 评估整站的导航、搜索、移动端、RTL、无障碍和性能；需要时自主调整共享网站布局，并补齐 12 语言。
4. 检查恰好新增一个工具且未移除旧工具，以及本轮布局评估 JSON 和浏览器测试是否存在。
5. 完成生产构建、独立的 12 语言预渲染 SEO 产物检查（`script/check-tool-seo.py`）、全量前端测试、新工具和公共导航 Playwright 测试、Go 测试及 `go vet`。
6. 创建中文提交、推送 main、快进主工作目录，执行 `bash deploy.sh` 构建 Docker 并等待健康检查。
7. 仅在部署成功后写完成标记，清理本轮干净的临时 worktree（包括 node_modules 和构建产物），保留提交、日志、会话和布局评估。部署健康后尝试移除本应用上一版本已无标签的镜像；Docker 仍在使用的镜像不会删除，不执行全局 Docker 清理。
8. **立即开始下一个工具，成功任务之间没有定时间隔**；达到总数目标并完成最后一次部署后正常退出。

失败时默认等待 60 秒，继续同一编号、同一 worktree 和会话。构建或测试失败会回到模型修复同一个工具；已提交或已推送但尚未部署的工具只恢复验证和发布，不重新开发。主目录有人工修改、远端有不兼容更新时，保留现场并等待冲突解决，不强推或覆盖。不会绕过失败检查开始下一个工具。

## 文件与参数

- 连续控制器：`script/continuous-tools.py`。
- 单工具开发、验证和发布：`script/daily-tool.sh`。
- 开发与布局评估要求：`script/daily-tool-prompt.md`。
- API 有限重试与会话恢复：`script/daily-tool-codex.py`。
- 独立的 SEO 检查：`script/check-tool-seo.py`，校验新工具全部 12 语言的实际 HTML、h1、标题、描述、关键词、canonical、hreflang、社交元数据、可索引性和 sitemap。
- 生产预览浏览器测试配置：`playwright.automation.config.ts`。
- 服务：`script/systemd/it-tools-continuous.service`。
- 本机参数：`/etc/it-tools-daily.env`，权限 0600，格式见 `script/systemd/it-tools-daily.env.example`。

```dotenv
DAILY_TOOL_MODE=deploy
DAILY_TOOL_TARGET=10000
DAILY_TOOL_LOOP_RETRY_SECONDS=60
DAILY_TOOL_CYCLE_TIMEOUT_SECONDS=10800
DAILY_TOOL_TIMEZONE=Asia/Shanghai
DAILY_TOOL_AGENT_TIMEOUT=90m
DAILY_TOOL_CODEX_ATTEMPTS=4
DAILY_TOOL_RETRY_DELAY_SECONDS=60
DAILY_TOOL_GOPROXY=https://goproxy.cn
```

连续服务强制使用 deploy 模式；目标按实际页面总数判断。成功后没有延时，`LOOP_RETRY_SECONDS` 仅用于失败。每工具外层执行最多 3 小时，Codex 开发总时限默认 90 分钟。服务不设总运行时限，异常退出由 systemd 60 秒后重启，正常达到目标不重启。改参数后重启服务生效。

模型和凭据沿用 root 的 `/root/.codex/config.toml`，`DAILY_TOOL_MODEL` 留空时使用当前模型。API 暂时性 429、5xx 或断流最多尝试 4 次，间隔 60、120、240 秒，并恢复原会话；其他错误结束本轮，由连续服务稍后重新尝试。持续认证或额度问题需要修复凭据或额度，重试不会自行解决。代理环境需写入 EnvironmentFile，systemd 不继承终端环境，不要把密钥加入 Git。

## 安装或从每小时模式升级

```bash
cd /www/guhl/code/it-tools-app
bash script/daily-tool.sh --check
# 可选：额外发一次简短 API 请求，不开发、不提交、不部署
bash script/daily-tool.sh --check-api

sudo systemctl disable --now it-tools-daily.timer
# 如旧单次服务还在运行，先等待其完成，再启动连续服务。
sudo install -m 0644 script/systemd/it-tools-continuous.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now it-tools-continuous.service
```

旧 `.timer` 和 `.service` 模板仅保留兼容用途；本机每小时定时器已停用。不要同时启用两套调度。控制器锁和单工具锁用于防并发；历史日志和 worktree 不会自动删除。直接执行 `daily-tool.sh` 仍保留按小时手动运行的兼容模式，但不负责持续循环。

## 查看进度和结果

```bash
systemctl status it-tools-continuous.service
journalctl -u it-tools-continuous.service -f
python3 script/continuous-tools.py --status
ls -lt /var/lib/it-tools-daily/runs/
git log -3 --oneline
bash deploy.sh status
```

`/var/lib/it-tools-daily/continuous.json` 记录目标、当前总数、正在处理的编号、最近完成编号及状态；`total` 为最近一次循环检查时的数量，不能单独代表已经部署。`continuous-NNNNNN.done` 才表示该轮通过检查并成功部署。即使最后一个提交已使页面数达到目标，仍会完成其未完成的部署。

每轮日志目录为 `/var/lib/it-tools-daily/runs/continuous-NNNNNN.随机后缀/`，保留 `run.log`、`prompt.md`、每次尝试的 `events.attempt-N.jsonl`、`codex.attempt-N.stderr.log` 和 `summary.md`。`events.jsonl`、`codex.stderr.log` 指向最近一次 API 尝试。发布恢复轮不会再次运行模型，因此该轮可能没有新的 summary；原开发报告保留在先前日志目录。`continuous-NNNNNN.last-run` 指向最近一次开发运行。

布局评估随代码提交到 `docs/tool-reviews/continuous-NNNNNN.json`，记录是否修改布局、具体理由与验证。新工具必须提供 `e2e/工具ID.spec.ts`。公共导航回归测试限制首页每页最多 36 个卡片，侧栏最多展开一个分类、最多展示 8 个工具，并验证全部分类入口、搜索、移动端、RTL 及主题。当前工具不在该分类前 8 项时仍加入侧栏预览。

## 暂停、恢复

```bash
# 停止当前执行并取消开机启动；未完成进度保留
sudo systemctl disable --now it-tools-continuous.service
# 恢复当前未完成工具并继续到目标
sudo systemctl enable --now it-tools-continuous.service
```

服务停止会结束本服务进程组。重启后使用持久化 active 编号恢复，不要手动删除状态、分支或 worktree 来重做。失败任务的临时目录会保留，成功任务仅清理状态干净的临时目录，不删除主目录或旧工具。

## 验证与部署说明

Python 本地 Git 集成测试使用替身模型、测试命令和部署命令，验证测试失败不发布、原会话恢复、推送或部署中断恢复、最后一轮部署、串行顺序、完成目标和目录清理。它们不消耗真实模型额度，也不新增线上工具。前端全量 Vitest、生产构建及导航 Playwright 另外验证实际网站。

本机浏览器测试环境已安装 `fonts-noto-cjk` 和 `fonts-noto-core`，覆盖中日韩及印地文等字符；新机器也应安装对应字体，避免截图出现方框。

Docker 健康检查验证源站。Cloudflare 若强制缓存 HTML，需让 HTML 与 `/api/*` 遵守源站缓存头或绕过缓存；带哈希的 `/assets/*` 可长期缓存。自动服务没有 Cloudflare 管理凭据，无法代替修改其规则或清缓存。

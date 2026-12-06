# 每日生成 3 个工具

## 当前行为

目标为站点总计 **10000 个工具页面**，包括已有工具及暂时隐藏但保留路由的工具。启用时已有 97 个工具，不是另外新增 10000 个。

`it-tools-daily.timer` 每天北京时间 **09:00** 启动 `it-tools-daily.service`，调用控制器 `continuous-tools.py --daily-limit 3`，按以下顺序串行执行：

1. 读取 Git 中实际工具页面数量，持久化下一任务编号。
2. 从 `origin/main` 创建独立 worktree，新增一个完整可用且与目录中现有工具不同的工具。
3. 评估整站的导航、搜索、移动端、RTL、无障碍和性能；需要时自主调整共享网站布局，并补齐 12 语言。
4. 检查恰好新增一个工具且未移除旧工具，以及本轮布局评估 JSON 和浏览器测试是否存在。
5. 更新 `src/lib/tool-releases.json` 后执行生产构建、独立的 12 语言预渲染 SEO 产物检查（`script/check-tool-seo.py`）、全量前端测试、新工具和公共导航 Playwright 测试、Go 测试及 `go vet`。同时通过浏览器确认 12 种语言的首页小猫告示牌按顺序展示最新 3 个可见工具，本轮工具排第一且链接指向对应语言的页面。
6. 创建中文提交、推送 main、快进主工作目录，执行 `bash deploy.sh` 构建 Docker 并等待健康检查。部署后用同一浏览器检查复核公网首页，使用正常网址以捕捉 CDN 旧缓存。公网检查失败会写入本轮日志，源站成功部署仍计入当日额度。
7. 仅在部署成功后写完成标记，清理本轮干净的临时 worktree（包括 node_modules 和构建产物），保留提交、日志、会话和布局评估。部署健康后尝试移除本应用上一版本已无标签的镜像；Docker 仍在使用的镜像不会删除，不执行全局 Docker 清理。
8. 每次继续前统计北京时间当天的成功部署标记，**每天最多上线 3 个**，达到额度后退出并等待次日定时器；达到总数目标也正常退出。重启、重试与手动触发均不会重置额度。旧连续任务当天已完成的工具同样计入，切换时不额外补发。

相同工具重试时，告示牌沿用原发布时间和记录。

失败时默认等待 60 秒，继续同一编号、同一 worktree 和会话。构建或测试失败会回到模型修复同一个工具；已提交或已推送但尚未部署的工具只恢复验证和发布，不重新开发。主目录有人工修改、远端有不兼容更新时，保留现场并等待冲突解决，不强推或覆盖。不会绕过失败检查开始下一个工具。

## 文件与参数

- 连续控制器：`script/continuous-tools.py`。
- 单工具开发、验证和发布：`script/daily-tool.sh`。
- 开发与布局评估要求：`script/daily-tool-prompt.md`。
- API 有限重试与会话恢复：`script/daily-tool-codex.py`。
- `script/check-tool-seo.py` 校验 12 种语言的首页预渲染 SEO 及新工具实际 HTML。首页检查标题、描述、社交标签、canonical、12 种语言 hreflang 和 `x-default`，同时核对更新日志与 Linux 日志助手的 canonical 和 hreflang。新工具检查本地化 h1、元数据、可索引性、sitemap、工具介绍、使用步骤及 FAQ 问答。
- 生产预览浏览器测试配置：`playwright.automation.config.ts`。
- 服务和定时器：`script/systemd/it-tools-daily.service`、`script/systemd/it-tools-daily.timer`。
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

每日控制器强制使用 deploy 模式；总目标按实际页面总数判断，每日额度按 `.done` 文件的部署完成时间统计（Asia/Shanghai）。`LOOP_RETRY_SECONDS` 仅用于失败；每工具外层执行最多 3 小时，Codex 开发总时限默认 90 分钟。失败重试同一个工具，达到每日额度后退出。定时器启用 Persistent，错过触发会在恢复后补执行，仍受当日额度限制。

模型和凭据沿用 root 的 `/root/.codex/config.toml`，`DAILY_TOOL_MODEL` 留空时使用当前模型。API 暂时性 429、5xx 或断流最多尝试 4 次，间隔 60、120、240 秒，并恢复原会话；其他错误结束本轮，由连续服务稍后重新尝试。持续认证或额度问题需要修复凭据或额度，重试不会自行解决。代理环境需写入 EnvironmentFile，systemd 不继承终端环境，不要把密钥加入 Git。

## 安装或从连续模式切换

```bash
cd /www/guhl/code/it-tools-app
bash script/daily-tool.sh --check
# 可选：额外发一次简短 API 请求，不开发、不提交、不部署
bash script/daily-tool.sh --check-api

sudo systemctl disable --now it-tools-continuous.service
sudo install -m 0644 script/systemd/it-tools-daily.service script/systemd/it-tools-daily.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now it-tools-daily.timer
```

不要同时启用旧连续服务。原有任务编号、完成标记、日志与未完成 worktree 均保留，每日服务接续原进度；控制器和单工具的文件锁防止并发。人工修改主分支后，应先将未完成 worktree 安全同步到新基线，再恢复任务。直接运行 `daily-tool.sh` 是底层单工具接口，不应用作每日调度或手动触发入口。

## 查看进度和结果

```bash
systemctl status it-tools-daily.timer it-tools-daily.service
journalctl -u it-tools-daily.service -f
python3 script/continuous-tools.py --status
ls -lt /var/lib/it-tools-daily/runs/
git log -3 --oneline
bash deploy.sh status
```

`/var/lib/it-tools-daily/continuous.json` 还记录 daily_limit、completed_today、day；daily_complete 表示当日额度已用完。这些是最近一次执行的快照。它记录目标、当前总数、正在处理的编号、最近完成编号及状态；`total` 为最近一次循环检查时的数量，不能单独代表已经部署。`continuous-NNNNNN.done` 才表示该轮通过检查并成功部署。即使最后一个提交已使页面数达到目标，仍会完成其未完成的部署。

每轮日志目录为 `/var/lib/it-tools-daily/runs/continuous-NNNNNN.随机后缀/`，保留 `run.log`、`prompt.md`、每次尝试的 `events.attempt-N.jsonl`、`codex.attempt-N.stderr.log` 和 `summary.md`。`events.jsonl`、`codex.stderr.log` 指向最近一次 API 尝试。发布恢复轮不会再次运行模型，因此该轮可能没有新的 summary；原开发报告保留在先前日志目录。`continuous-NNNNNN.last-run` 指向最近一次开发运行。

布局评估随代码提交到 `docs/tool-reviews/continuous-NNNNNN.json`，记录是否修改布局、具体理由与验证。新工具必须提供 `e2e/工具ID.spec.ts`。公共导航回归验证首页「全部工具」每页最多 36 个卡片、侧栏一级分类顺序、早期工具预览、收藏、搜索、切换语言保留筛选、移动端、RTL 及主题。侧栏一次展开一个分类，展示最早的 8 个工具，并在需要时额外显示当前工具。

## 暂停、恢复

```bash
# 停止当前执行并取消自动调度；未完成进度保留
sudo systemctl disable --now it-tools-daily.timer
sudo systemctl stop it-tools-daily.service
# 恢复每日调度
sudo systemctl enable --now it-tools-daily.timer
# 手动执行当前批次，同样受每天 3 个额度限制
sudo systemctl start it-tools-daily.service
```

服务停止会结束本服务进程组。重启后使用持久化 active 编号恢复，不要手动删除状态、分支或 worktree 来重做。失败任务的临时目录会保留，成功任务仅清理状态干净的临时目录，不删除主目录或旧工具。

## 验证与部署说明

局域网预览使用容器 `it-tools-home-preview`，地址为 `http://192.168.0.108:4175/zh`，本机也可访问 `http://127.0.0.1:4175/zh`。公网每天发布的生产容器使用宿主机端口 `8080`。定时发布前的独立浏览器预览由 Playwright 在 `127.0.0.1:14280` 临时启动。

Python 本地 Git 集成测试使用替身模型、测试命令和部署命令，验证测试失败不发布、原会话恢复、推送或部署中断恢复、最后一轮部署、串行顺序、完成目标和目录清理。它们不消耗真实模型额度，也不新增线上工具。前端全量 Vitest、生产构建及导航 Playwright 另外验证实际网站。

本机浏览器测试环境已安装 `fonts-noto-cjk` 和 `fonts-noto-core`，覆盖中日韩及印地文等字符；新机器也应安装对应字体，避免截图出现方框。

公网告示牌检查默认访问 `https://www.toolkitpub.com`，其他部署可通过 `DAILY_TOOL_PUBLIC_URL` 指定站点。检查失败时，在本轮 `run.log` 查看工具链接和 Cloudflare 缓存状态，在 `public-browser/` 查看失败截图和跟踪记录。

若源站已显示新工具而公网仍显示旧列表，请在 Cloudflare Cache Rules 让 HTML 和 `/api/*` 遵守源站缓存头或绕过缓存，再清除 `/` 和各语言首页的旧 HTML 缓存。带哈希的 `/assets/*` 可长期缓存。清缓存与调整规则需要 Cloudflare 站点管理权限。

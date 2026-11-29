# continuous-000128：HSTS 响应头分析器

- 路由：`/tools/hsts-analyzer`，中文 `/zh/tools/hsts-analyzer`。
- 分类：API 调试。本轮工具总数由 127 增至 128，菜单可见 127 项，保留隐藏的翻译工具和全部 12 个分类。
- 用途：检查粘贴的 `Strict-Transport-Security` 值，查看精确 max-age 秒数、按每天 24 小时分解的时长、includeSubDomains、扩展指令和三项 preload 头部条件。提供规范化头部值及本地化报告，两者均可复制和下载，含示例、清空和关联到输入的错误。
- 纯前端，无新增依赖、外部 API、账号或后台服务；不请求目标站点。

## 输入与策略边界

仅接收单个 ASCII 头部值，不含头部名称、换行、控制字符或逗号合并的多个头部。上限为 8192 个 UTF-16 单元、50 条非空指令、max-age 100 位数字。允许空格、制表符、大小写不敏感的指令名、分号间空项、引号值及反斜杠转义。任意指令名重复（含未知指令）使策略无效。

必须包含唯一的 max-age，值解码后须为 ASCII 非负整数；includeSubDomains 不能带值。使用 BigInt 保留精确秒数及日时分秒，规范化 max-age 的前导零和已知指令名称，保留未知指令的值及顺序。扩展值中包含分号、逗号、引号和反斜杠时正确保留、转义；未知指令不参与 HSTS 语义。

正 max-age 仅表示请求浏览器在有效 HTTPS 响应后记住域名策略，浏览器可能限制时长。零值请求删除当前主机的动态策略，不移除继承自父域的策略或预加载条目，此时 includeSubDomains 不生效。preload 属于扩展指令；本工具检查 max-age ≥ 31536000、includeSubDomains 和不带值的 preload 三项头部条件，带值的 preload 不算满足该条件。通过不代表完整资格或实际收录；证书、重定向、所有子域及其他提交要求需另查。不验证线上服务器、网络传输、浏览器状态或预加载列表，不生成部署建议。

解析规则参考 RFC 6797 第 6.1、8.1 节及 HTTP token / quoted-string 语法。本工具明确限定 ASCII，未尝试兼容非 ASCII 头部值。

## 体验评估与实际验证

详见 [本轮网站评估](tool-reviews/continuous-000128.json)。沿用首页每页 36 项及 URL 分页、侧栏单分类最多预览 8 项、完整分类入口、当前工具高亮、全局搜索最多预览 15 项及完整结果入口。API 分类由 9 增至 10 项，浏览器验证完整目录能找到侧栏预览外的流式调试工具。增加 HSTS 搜索别名和证书、HTTP 头、Nginx 工作流关联，复用收藏和最多 16 项最近使用。未发现本轮需要修改共享布局的新问题，`layout_changed` 为 false。

- `npm run lint`：通过。
- `npm run test:run`：123 个文件、3070 项全量前端测试通过。新增 50 项核心测试，覆盖标准策略、禁用策略、独立 preload 条件、大小写和重复指令、引号及转义、无效输入、三个输入上限；包含 200 组随机 ASCII 扩展值往返及精确时长重组验证。
- `npm run build`：通过，Vite 阶段 20.73 秒（与单测并行），生成 1560 个 12 语言预渲染页面和目录驱动 sitemap。新工具独立分包 5.38 kB / gzip 2.36 kB，主入口约 1015.32 kB / gzip 299.54 kB。仍有既有大分包、TOML stream 外部化和 eval、英文字典静态及动态导入告警；未降低告警或检查要求。未测公网首屏时间或 10000 工具规模。
- `python3 script/check-tool-seo.py hsts-analyzer`：构建产物的 12 语言标题、描述、关键词、预渲染 h1、canonical、12 个 hreflang、Open Graph、Twitter、索引和 sitemap 检查全部通过。
- `npx playwright test --config=playwright.automation.config.ts e2e/hsts-analyzer.spec.ts e2e/catalog-navigation.spec.ts`：5 组全部通过，耗时 52.7 秒，无跳过。仅启动共享配置的静态生产预览。覆盖真实成功/失败、精确长整数、扩展值、两种复制及下载文件内容、键盘提交/帮助、搜索发现、收藏/最近使用、12 语言全部错误和帮助、手机/桌面、深浅主题、RTL、目录分页和当前工具定位。未出现页面异常或检测到页面横向溢出。
- 生成 48 张浏览器截图和 1 张 12 语言顶部拼图，保存在 `test-results/automation/`。已检查全部语言顶部拼图、英语桌面成功结果、中文手机错误、英语桌面深色长整数/长扩展值、阿语手机深色长整数/长扩展值、阿语手机目录分页。按钮能换行，输入及结果受容器约束，报告文本框限制高度，未见操作遮挡或横向溢出。
- `git diff --check`：通过。

已阅读 `docs/api-network-deployment.md`；保留隐藏的翻译菜单、仅 AliDNS 配置及网络修复。本轮无后端修改，因此未运行 Go 测试。没有创建 Git 提交、推送或部署。无阻塞问题；本工具的静态检查范围与已有构建告警如上。

# continuous-000154：ULID 批量解析器

- 路由：`/tools/ulid-inspector`，中文：`/zh/tools/ulid-inspector`。
- 分类：开发工具。本轮仅新增此工具；登记数为 154，可见数为 153，分类仍为 12 个。
- 用途：分析日志或数据库中的 ULID，提取 UTC 时间、Unix 毫秒时间戳、80 位随机部分及完整 128 位十六进制值。与 UUID 检查器处理的标识符格式不同。

## 输入与导出

每行一个 ULID，最多 100 个物理行（包含空行）、10,000 个 UTF-16 单元。支持 LF、CRLF、CR，跳过空行，只去除行首尾 ASCII 空格和制表符。严格使用 26 位 Crockford Base32 ULID 字符集，允许小写并规范为大写；拒绝 I/L/O/U、别名、连字符、校验符号及首字符超过 7 的 128 位溢出。

所有字段均用 BigInt 解码；48 位时间戳可安全转换为 JavaScript Number 交给 Date。接受零和最大值，最大时间为 `+010889-08-02T05:31:50.655Z`。保留顺序、重复项与原始行号，任何无效行使整批失败。错误定位到输入框，并公布原始行号。

提供本地化文本报告、规范化 ULID 列表与 JSON 三种输出，每种均可复制和下载；包括示例、清空、输入修改时撤销旧结果。JSON 字段为 `line`、`ulid`、`timestampMs`、`utc`、`randomnessHex`、`hex`，时间戳使用十进制字符串，十六进制使用大写。结果框固定 256px 高，可键盘滚动，100 项数据不会生成 100 个页面区块。

不生成 ULID，不验证唯一性、随机性、来源或真实创建时间。输入不持久化、不发请求，不依赖 API、后台或新增依赖。所有 12 语言提供界面、错误、帮助、目录标题及 SEO 文案，通过现有预渲染链路生成 h1、canonical、12 语言 hreflang、sitemap、Open Graph 和 Twitter 元数据。

## 网站体验

详细观察和实际验证记录见 [本轮评估](tool-reviews/continuous-000154.json)。保留首页每页 36 项、侧栏单分类最多预览 8 项及当前工具定位、全局搜索最多预览 15 项并提供完整结果入口、收藏与最多 16 项最近使用。未重新启用隐藏翻译菜单或停用的 DNS 服务商，保留 AliDNS 和既有网络修复。

## 实际验证

- `npm run test:run -- src/lib/__tests__/ulid-inspector.test.ts src/i18n/__tests__/additions.test.ts`：54 项通过，其中核心行为 40 项，含 300 组固定种子随机向量。
- `npm run lint`：通过。
- `npm run test:run`：150 个文件、4268 项测试通过。
- `npm run build`：通过，Vite 打包 19.41 秒，生成 1872 个完整 SEO 页面。保留既有大包、英语字典混合导入、TOML 外部化和 eval 警告。
- `python3 script/check-tool-seo.py ulid-inspector`：构建产物 12 语言 SEO 检查通过。
- `npx playwright test --config=playwright.automation.config.ts e2e/ulid-inspector.spec.ts e2e/catalog-navigation.spec.ts`：16 组通过，64.684 秒，无失败、跳过或重试；只使用静态生产预览，无测试后端。
- 生成 60 张截图，实际抽查 11 张，覆盖手机、桌面、明暗主题、RTL、结果、错误和目录，未发现横向溢出或按钮遮挡。截图位于 `test-results/automation/runs/`，结果 JSON 位于 `test-results/automation/results.json`。
- `git diff --check`：通过。没有后台改动，未运行 Go 测试。未提交、推送或部署。

未发现本轮功能阻塞。未进行人工屏幕阅读器、冷启动首屏性能或 10000 工具负载测试；不据此声称支持未经验证的规模。

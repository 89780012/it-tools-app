# continuous-000122：国际化域名转换器

- 路由：`/tools/idn-converter`；中文：`/zh/tools/idn-converter`。
- 本轮仅新增一个工具。目录由 121 增至 122 项，12 类；未配置的翻译工具保持隐藏，可见 121 项。
- 面向配置 DNS、TLS 和国际化网站时的域名检查：Unicode 与 ASCII/Punycode 输入均显示规范 ASCII、映射后的 Unicode、各标签字节数及末尾根句点。区别于现有 URL 组件分解与 URL 百分号编解码工具。
- 使用浏览器 WHATWG URL 的 UTS #46 非过渡 IDNA 映射；对规范 xn-- 标签按 RFC 3492 解码，并将 Unicode 结果重新编码校验。解码器检查整数溢出、无效数字和 Unicode 标量范围。结果为浏览器映射后的名称，不承诺还原输入大小写、全角形式、分解字符及替代句点。
- 只接受域名；在 URL 解析前拒绝 URL 分隔符、凭据、端口、百分号转义、内部空白、控制字符和孤立代理项，解析后拒绝 IP（包括数字简写）、空标签、下划线、首尾连字符及通配符。遵循浏览器主机解析规则，因此数字末级标签可能被当作 IPv4 而拒绝；不宣称是所有 DNS 名称的通用验证器或严格 IDNA2008 注册策略检查器。
- 输入最多 4096 个 UTF-16 单元；转换后每个 ASCII 标签 1–63 字节，完整 ASCII 名称不含可选末尾根句点时最多 253 字节。支持单标签名称和最多 127 个最短标签。总长度先于解析检查，不请求 DNS、注册信息或后台服务，不增加依赖。
- 完成示例、清空、错误恢复、ASCII/Unicode/完整本地化报告三种复制下载内容。修改输入清除旧结果；错误聚焦输入。清空同时恢复 ASCII 导出设置。结果作为文本展示，不生成可点击的域名链接。
- 新增全部 12 语言的标题、描述、关键词、界面、帮助和错误。复用 SEO 预渲染、canonical、12 个 hreflang、Open Graph、Twitter 及 sitemap。加入 IDN、IDNA、Punycode、中文域名等搜索别名，以及 URL、DNS、TLS 和 Unicode 工具关联。
- 输入与域名结果使用 LTR，阿语界面保持 RTL。手机单栏、桌面双栏；帮助和逐标签列表默认折叠，标签列表与导出框限制高度。
- 已阅读 `docs/api-network-deployment.md`，保留隐藏翻译菜单、仅 AliDNS 和既有网络修复。未修改后端、环境、部署配置或自动任务脚本，未提交、推送或部署。

## 实际验证结果

- 核心 61 项测试通过，包含已知多语言域名、UTF-16 原始输入限制、63 字节标签与 253 字节域名边界、127 标签、根句点、Punycode 扩展、Unicode 正规化、IP 简写及各类非法输入。200 组随机域名与 Node 的独立 IDNA 解码器对照，检验自写 RFC 3492 解码及往返稳定性。
- `npm run lint` 通过；`npm run test:run`：116 个文件、2818 项全部通过，36.47 秒。
- 最终翻译修正后运行核心、目录、字典及 SEO 针对性检查：4 文件 81 项全部通过，3.13 秒。
- `npm run build` 通过类型检查、打包和全部预渲染。最终 Vite 阶段 8.53 秒，生成 1488 页。
- `python3 script/check-tool-seo.py idn-converter` 与 `python3 script/check-tool-seo.py dns-lookup` 均通过 12 语言独立构建产物检查。
- `npx playwright test --config=playwright.automation.config.ts e2e/idn-converter.spec.ts e2e/catalog-navigation.spec.ts` 最终 5 组通过，62.60 秒，0 跳过。只启动静态生产预览，无需测试后台。
- 浏览器覆盖实际复制、两种下载内容及文件字节、示例、清空、错误恢复、全部 12 语言的 8 类错误、完整 SEO、搜索别名和本地名称、收藏/最近使用、键盘提交与帮助、手机/桌面、深浅主题、RTL 和最大标签数。
- 最终 67 张截图保存在 `test-results/automation/runs/`。已检查英文桌面成功、中文手机错误、阿语手机深色与桌面深色最大标签结果原图，以及 `test-results/automation/idn-contact-sheet.png` 的 12 语言首屏拼图。未发现页面横向溢出或按钮遮挡。截图拼图通过已有 Playwright 生成，无新增图片处理依赖。
- 日志保存在 `test-results/automation/continuous-000122/`，结构化浏览器结果为 `test-results/automation/results.json`。未修改后端，未运行 Go 测试。

## 布局与发现评估

共享布局无需调整：保留首页每页 36 项、侧栏一次展开一个分类且预览 8 项、完整分类访问和当前工具补入。全局搜索显示最多 15 项并提供完整结果入口；浏览器目录测试通过。收藏和最近使用仍只保存工具 ID。本工具手机单栏、桌面双栏，帮助与逐标签详情折叠，长列表和导出内容限制高度。

实际截图发现现有 DNS 目录和 SEO 描述仍宣称提供 Cloudflare/Google 对比，与仅 AliDNS 的配置不符；已修正 12 语言的两处描述，并在新工具关联卡片的 12 语言浏览器测试中验证 AliDNS。未更改 DNS 服务商配置，也未重新启用任何服务。布局评估 JSON 为 `docs/tool-reviews/continuous-000122.json`，`layout_changed` 为 false。

最终新工具分包 5945 字节，实测 gzip 2469 字节；主入口 988.73 kB/gzip 292.29 kB。仍有既有大分包、TOML 的 stream 外部化、eval 和英文字典静态/动态导入告警。没有提高告警阈值，没有测量真实网络首屏，也不宣称已经验证 10000 工具规模。浏览器 IDNA 与 Unicode 数据版本差异仍可能影响边缘输入；该工具不作注册或安全性保证。无阻塞问题，未创建 Git 提交、推送或部署。

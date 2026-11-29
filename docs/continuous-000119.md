# continuous-000119：IEEE 754 浮点数转换器

- 路由：`/tools/floating-point-converter`，中文为 `/zh/tools/floating-point-converter`。
- 纯前端，无新增依赖、账户、API 或后端服务。解码 32/64 位大端字的十六进制和二进制表示，或编码十进制。展示符号、指数位、存储指数、无偏指数、小数位、二进制有效数及分类。
- 支持负零、无穷、NaN、规格化和非规格化数。解码保留 NaN 负载及符号；编码使用固定静默 NaN。复制和下载本地化文本报告；每种格式和精度都有可用示例，错误时清除旧结果并聚焦输入。
- 十进制先解析为 JavaScript binary64，选单精度后再缩窄到 binary32，舍入到最近值，中点取偶。不是任意精度十进制直接到 binary32 的舍入器。十进制显示可往返的数值表示，不是精确小数展开。十进制极小值可归零，binary32 溢出显示无穷；超出 binary64 有限范围的十进制字面量拒绝。输入限 200 个 UTF-16 单元，无内部空格或字节分隔符。
- 全部 12 语言维护界面、帮助、错误、标题、描述、关键词；现有共享 SEO 规则生成 canonical、12 个 hreflang、OG、Twitter、预渲染 h1 和 sitemap。新增 IEEE 754、float、mantissa 等发现别名及进制/分数工具工作流。
- 保留隐藏翻译菜单、仅 AliDNS 配置和现有网络修复；未修改部署、自动任务、环境或后端。

验证与布局观察详见 `docs/tool-reviews/continuous-000119.json`。浏览器使用 `playwright.automation.config.ts` 的静态生产预览，测试及截图位于 `test-results/automation/`（不提交构建或截图产物）。

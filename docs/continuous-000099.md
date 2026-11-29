# continuous-000099：HTTP Cache-Control 分析器

- 工具 ID：`cache-control-analyzer`
- 路由：`/tools/cache-control-analyzer`，中文 `/zh/tools/cache-control-analyzer`
- 目录：API 调试。目录总计 99 项，可见 98 项，12 个分类；未配置的翻译器继续隐藏。

## 场景与行为

粘贴响应的 Cache-Control 值，检查浏览器与 CDN/代理共享缓存的声明有效期，识别重复指令、public/private 冲突，以及 no-cache 与 no-store 的不同含义。现有 HTTP 头解析器负责拆分报文字段，本工具进一步解析字段值和说明缓存指令。全程本地处理，不访问输入网址、不增加依赖或后端。

支持可选的 `Cache-Control:` 前缀，指令名大小写不敏感，带引号的值可含逗号与转义。保留顺序、重复项、原始数值字符串与引号形式；忽略 RFC 列表语法允许的空元素。已知秒数参数必须是非负十进制整数，已知标志不能带参数，private/no-cache 的限定字段必须是带引号的非空 HTTP 字段名列表。扩展和请求专用指令保留，但不推断其语义。

显示 max-age 声明的浏览器有效期，以及共享缓存优先使用的 s-maxage（缺失时使用 max-age）。重复的有效期不擅自选择首尾值，而是标记为 `ambiguous`；未指定为 `null`。JSON 中所有秒数保留为字符串，超出 JavaScript 安全整数范围也不丢失精度。重复的 private/no-cache 同时包含限定和非限定形式时，两种说明都会显示。

提供示例、清空、复制及 `cache-control.json` 下载。编辑输入会移除旧结果和错误；出错或清空后聚焦输入。输入最多 20000 个 UTF-16 单元、100 条指令。输入、规范化值和 JSON 输出均有高度上限，长内容在框内滚动；规范化值区域可通过键盘聚焦。

这不是实际缓存命中或可缓存性的模拟器。状态码、Date、Age、Expires、Vary、身份验证、请求指令和缓存实现会影响实际行为。stale 窗口不是新鲜有效期；no-cache 允许存储但要求验证；qualified private/no-cache 的支持因缓存实现而异。12 种语言均说明这些范围。

## 接入与验证

沿用现有 React/Vite 懒加载路由、Workbench 和目录配置。全部 12 种语言具备界面、帮助、错误及 SEO 标题/描述/关键词；预渲染复用共享 SEO，输出 h1、canonical、12 个 hreflang、Open Graph、Twitter 及 sitemap。添加 CDN、s-maxage、缓存控制等任务别名，以及 HTTP 头解析器、cURL、Nginx 相关工具入口。

验证命令：

```bash
npm run test:run
npm run build
python3 script/check-tool-seo.py cache-control-analyzer
npx playwright test --config playwright.automation.config.ts e2e/cache-control-analyzer.spec.ts e2e/catalog-navigation.spec.ts
```

核心测试覆盖有效头值、s-maxage 优先级、缺失/零/超大秒数、重复值歧义、限定字段、引号逗号与转义、原型名称、非法字符/参数、精确输入与指令数量边界，并用 200 组随机 ASCII 字符串验证扩展值规范化往返。

浏览器测试使用共享静态生产预览配置，阻止非必要外部请求，验证真实成功/失败和恢复、键盘提交、复制与下载文件内容、收藏/最近使用、任务别名与全局搜索、当前工具定位、12 语言 SEO 与手机界面、英/阿双语手机和桌面深浅主题。目录测试验证分页刷新、大分类目录、8 项侧栏预览、末尾工具定位、全语言手机抽屉与 RTL。

最终结果：83 个前端测试文件、1784 项通过，其中新增核心测试 49 项；生产构建生成 1212 页，独立 SEO 检查通过。最终浏览器 5 组通过，零失败、跳过和重试，运行约 49.8 秒。最大输入的浏览器处理和完整结果读取约 87 毫秒，输出 40190 字符 JSON；这是含自动化交互的观测值。已检查 12 语言工具/目录联系表、目录分页截图及最终英/阿桌面和手机主题原图，未见横向溢出或功能阻塞。主入口 894.80 kB（gzip 267.85 kB），工具页面分包 6055 字节；保留现有构建分包及 TOML 警告，不宣称已验证 10000 项规模。

本轮保留共享布局：每页 36 项、侧栏单分类最多 8 项、全目录/搜索入口和收藏/最近使用均实测可用。新页面长内容使用有高度上限的滚动区域。没有修改共享布局文件。

构建、单元、SEO 和浏览器日志保存在忽略目录 `test-results/automation/`；截图位于其 `runs/` 子目录。

布局评估及最终结果见 [本轮评估 JSON](tool-reviews/continuous-000099.json)。未改动隐藏翻译菜单、AliDNS 配置、网络修复、部署配置或自动任务脚本；未提交、推送或部署。

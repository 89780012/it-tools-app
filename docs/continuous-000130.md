# continuous-000130 — Data URL 解析器

- 路由：`/tools/data-url-parser`；中文：`/zh/tools/data-url-parser`。
- 本轮只新增此工具。开始时 worktree 干净；上一轮 000129 已成功完成，读取最近 run.log 确认无待修复工具。
- 实现为纯前端 React 页面及独立解析函数，无新增依赖或网络请求。

## 用途及行为

用于排查 CSS、HTML、API 中的内嵌资源。粘贴 Data URL 后，查看媒体类型、声明或默认字符集、显式参数、载荷编码、实际字节数；复制或下载 UTF-8 解读、十六进制、Base64 和本地化诊断报告，也可直接下载原始字节。示例、清空、字段错误和焦点管理完整。

百分号解码按字节进行，`+` 不会变为空格，原始逗号保留在载荷中；Base64 中的百分号转义先解码，再校验标准字母表、必要填充及尾部零位。空载荷合法。省略媒体类型时默认为 `text/plain`，字符集默认为 `US-ASCII`，可由显式 charset 覆盖。显式媒体类型无 charset 时显示未指定。协议、媒体类型、参数名不区分大小写，参数值保持原样，重复参数名拒绝。

## 边界

- 输入最多 200000 个 UTF-16 单元，元数据最多 2048 个字符，显式参数最多 50 个；先限长再解析。
- 使用严格的 RFC 2397 URL 子集，原始空白、换行、片段、非 ASCII 字符及 RFC 2396 URL 字符集之外的字符需要百分号编码。不会静默去空白或删片段。
- 参数值经解码后必须是非空可打印 ASCII；不解释 MIME 引号字符串语法。
- 文本视图始终使用严格 UTF-8，保留 BOM，不根据 charset 进行转码；二进制或无效 UTF-8 可正常查看十六进制/Base64、下载原始字节。
- 下载原始字节使用固定 `data-url-payload.bin` 和 `application/octet-stream`；内容不渲染为 HTML，不加载图片，不执行脚本，不发起远程请求，不验证媒体类型或文件安全性。

## 网站体验

工具总数增至 130（菜单可见 129），12 个分类；前端分类增至 11 项。复用首页每页 36 项、侧栏单分类 8 项预览、完整分类入口、当前工具定位、全局搜索、收藏与最近使用。新增 Data URL、Data URI、RFC 2397、内嵌资源等别名，并关联文件/Base64、十六进制、URL 编解码工具。没有改动共享布局、隐藏的翻译菜单、AliDNS 限制或既有网络修复。

验证结果与截图检查见 `docs/tool-reviews/continuous-000130.json`。

## 实际验证

- `npm run lint`：通过。
- `npm run test:run`：125 个文件、3177 项测试通过；新增核心测试49项，含200组随机字节双编码往返。
- `npm run build`：通过，Vite 打包19.07秒，生成1584个SEO页面。新工具分包5.79kB（gzip 2.60kB）。保留既有大包、TOML stream/eval、英语字典混合导入告警。
- `python3 script/check-tool-seo.py data-url-parser`：12语言的预渲染h1、标题、描述、关键词、canonical、hreflang、Open Graph、Twitter及sitemap通过。
- `npx playwright test --config=playwright.automation.config.ts e2e/data-url-parser.spec.ts e2e/catalog-navigation.spec.ts`：5组全部通过，使用静态生产预览，无需后端服务。
- 浏览器检查真实复制、4种文本下载、二进制逐字节下载、成功与8类错误、空载荷、12语言搜索、收藏与最近使用、键盘操作、390/1440px、深浅主题、RTL及最大输入。生成48张截图并完成代表性截图及12语言顶部拼图检查，无页面横向溢出、遮挡或不可达按钮。
- `git diff --check`：通过。未改后端，未运行Go测试。未提交、推送或部署。

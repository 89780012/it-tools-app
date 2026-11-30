# continuous-000151：ASCII85 编解码器

- 路由：`/tools/ascii85-converter`，中文为 `/zh/tools/ascii85-converter`。
- 本轮开始时工作树干净，上轮 continuous-000150 的完成标记与 Git HEAD 一致，无待修复工具。阅读了 CLAUDE.md、README.md、工具目录、最近 Git 记录及 API 网络部署说明。
- 目录原有 Base64/32/58 和字符串转义，不含 Adobe ASCII85。本工具面向 PDF/PostScript 数据编码，与 Z85、RFC 1924 Base85 不兼容。

## 行为与边界

UTF-8 文本和十六进制字节可双向转换。编码输出带 `<~` / `~>` 的 Adobe ASCII85；完整四零字节组缩写为 `z`，末尾不足四字节的组不缩写。解码接受带框或裸数据，末组 2–4 个字符以 `u` 补齐并只保留有效字节；完整组为 5 个字符。拒绝单字符末组、组内 `z`、超出 32 位的值、非法字符和不成对定界符，不支持 btoa 的 `y`。

最多输入 100,000 个 UTF-16 单元，包括空白；空输入有效。ASCII85 和十六进制输入忽略空格、制表符、CR、LF、换页与纵向制表符；十六进制接受大小写，要求完整字节对且不接受 `0x`。UTF-8 保留文本空白、Unicode 规范形式及开头 BOM，拒绝未配对代理项；文本框换行遵循浏览器的 LF 规则。UTF-8 解码严格拒绝损坏的字节，可切换十六进制检查任意二进制数据。

结果固定高度且可滚动，提供复制及 `.a85`、`.hex` 或 `.txt` 下载。下载保存结果字符串，不生成原始二进制文件。空结果也可复制下载。修改输入或选项会清除旧结果和错误；示例、清空、失败均恢复输入焦点。工具不请求后端、不保存输入；ASCII85 不提供加密。最大解码扩展为 400,000 字节，对应 800,000 个十六进制字符。

## 本地化与网站体验

完整维护 12 种语言的名称、说明、SEO、界面、帮助和 8 类错误。沿用动态工具路由、共享 Workbench 和 Output，以及现有预渲染、canonical、hreflang、sitemap、Open Graph、Twitter 生成机制。无新增依赖。

新增后共 151 个登记工具、150 个可见工具，文本分类 18 项；首页每页 36 项，侧栏最多一个分类、8 项预览，当前工具可替换预览末项。全局搜索最多 15 项并提供完整目录入口，收藏和最近使用保持原实现。本轮不改共享布局，验证证据见 `docs/tool-reviews/continuous-000151.json`。

## 验证

实际检查全部通过：

- 定向 Vitest：69 项通过；全量前端测试：147 个文件、4,131 项通过（43.82 秒）。
- `npm run lint`、`npm run build` 和 `git diff --check` 通过；Vite 打包 19.04 秒，预渲染 1,836 页。
- `python3 script/check-tool-seo.py ascii85-converter`：12 语言标题、描述、关键词、h1、canonical、hreflang、社交元数据和 sitemap 通过。
- `npx playwright test --config=playwright.automation.config.ts e2e/ascii85-converter.spec.ts e2e/catalog-navigation.spec.ts`：16 组、77.996 秒全部通过，无失败、跳过或重试；只使用静态生产预览。
- 59 张截图中查看了10张，覆盖桌面/手机、RTL、明暗主题、错误及最大结果；未见横向溢出、遮挡或重叠。完整评估见任务 JSON。
- 既有主包偏大、英文字典混合导入及 TOML 构建警告未消除；未测试10,000工具规模或人工屏幕阅读器。

独立参考向量由 Python 标准库 `base64.a85encode(adobe=True)` 生成并保存在测试夹具中，覆盖空输入、零组、部分组、最高字节和全部 256 种字节；另有固定种子的 250 组随机往返、UTF-8/BOM、错误输入与最大扩展测试。

未修改后端、部署配置、环境变量或自动任务脚本，保留隐藏翻译菜单、仅 AliDNS 配置和已有网络修复。没有创建提交、推送或部署。

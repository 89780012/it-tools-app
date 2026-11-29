# continuous-000132 — HTTP Content-Type 解析器

- 路由：`/tools/content-type-parser`；中文：`/zh/tools/content-type-parser`。
- 开始时 worktree 干净；阅读 CLAUDE.md、README.md、工具目录、最近提交和评估记录，并只读检查上轮 run.log，确认 000131 已成功验证部署，无待续修工作。
- 本轮仅新增此工具，目录总数 132，菜单可见 131，共 12 个分类；API 分类 11 项。

## 功能与语法范围

在浏览器本地解析 HTTP Content-Type 媒体类型，可输入纯字段值或带 `Content-Type:` 前缀的单行头。展示主类型、子类型、媒体类型、最后一个 `+` 后的结构化后缀，以及按原顺序列出的参数。参数名、类型和子类型转为小写，参数值保持大小写；引号及反斜杠转义会解码。规范化值和本地化报告均支持复制、下载。提供示例、清空、输入关联错误、焦点恢复和可折叠帮助；修改输入时清除旧结果。

- ASCII 输入，最多 8192 个字符（含前缀和空白）、50 个非空参数；不增加依赖、账号、网络请求或后端服务。
- 遵循 RFC 9110 的 HTTP token、quoted-string 与 parameters 语法。允许引号内的分号、逗号、等号、转义、TAB 和空字符串；忽略分号之间的空成员。
- `/` 和 `=` 两侧不能有空格或 TAB；允许参数分隔符周围的 HTTP 可选空白。不支持折行、CR/LF、控制字符或非 ASCII 文本。
- 参数名不区分大小写，不允许重复。拒绝 `*/*`、`text/*` 等通配媒体类型、多个头值和格式不完整的参数。可选头名必须准确，冒号前不允许空白。
- 不验证类型是否注册、字符集是否支持、multipart 边界语义或正文内容；不推断默认字符集，不做内容嗅探、百分号解码或扩展参数解码。结构化后缀仅按文本提取，不证明已注册。
- 参数值在报告中以 JSON 字符串方式显示，便于区分空值、反斜杠、TAB 和普通空格；报告标签及说明均本地化。

## 网站体验与实际调整

共享导航维持首页每页 36 项、侧栏单分类最多 8 项预览、完整分类入口、预览外当前工具高亮、全局搜索最多 15 项结果。浏览器验证分页与重载、12 语言发现、完整分类、手机侧栏、收藏、最近使用和 Ctrl+K 搜索均可用，因此未调整共享导航结构。

增加 MIME、Content-Type、charset、boundary、RFC 9110、媒体类型等搜索别名，并关联通用 HTTP 头解析器、Content-Disposition、Data URL 和 cURL 工具。

首次最大输入截图暴露长媒体类型会过度拉长页面，已实际调整新工具结果区：每个摘要值最大 112px 高，参数列表最大 320px 高，区域独立滚动并可获得键盘焦点。最终浏览器用例检查高度上限、真实 End 键滚动和无横向溢出；复制下载入口不会再被超长类型推到极远位置。此为本轮布局调整，未改首页和侧栏结构。

新增页面按路由懒加载，最终分包 5.43 kB、gzip 2.29 kB。最终 Vite 构建 7.60 秒，生成 1608 个预渲染页面。主入口 1033.36 kB、gzip 303.82 kB；项目已有大包、英语资源混合导入、TOML stream/eval 及 npm 配置告警仍存在。当前 132 项目录交互通过浏览器验证，不据此声称支持一万项规模或已完成完整性能审计。

已阅读 `docs/api-network-deployment.md`，保留隐藏翻译菜单、仅 AliDNS 的服务商及现有网络修复。未改环境变量、部署配置、后端、系统配置或自动执行脚本。

## 验证记录

- `npm run lint`：通过；最终 `npm run build` 再次包含 TypeScript 检查。
- `npx vitest run src/lib/__tests__/content-type.test.ts`：53 项通过。覆盖 RFC 示例、转义及分隔符、值大小写、空值、重复参数、输入/参数边界、原型属性名、非法 ASCII 范围、通配符，以及 200 组随机参数值的无损规范化往返。
- `npm run test:run`：127 个文件、3302 项测试通过，包含页面渲染、目录、翻译键和 SEO 元数据；随后仅调整结果滚动样式和浏览器断言。
- `npm run build`：最终构建通过，1608 页预渲染成功。
- `python3 script/check-tool-seo.py content-type-parser`：最终产物 12 语言标题、描述、关键词、预渲染 h1、canonical、完整 hreflang、Open Graph、Twitter、索引和 sitemap 检查通过。
- `npx playwright test --config=playwright.automation.config.ts e2e/content-type-parser.spec.ts e2e/catalog-navigation.spec.ts`：最终 5 组全部通过，59.9 秒。统一配置只启动静态生产预览，无需后端。验证成功与失败交互、真实复制及两种下载内容、字段焦点、清空和示例、帮助键盘操作、搜索发现、收藏、最近使用、12 语言及完整 SEO、390/1440px、深浅主题与阿拉伯语 RTL。
- 最终浏览器还覆盖最大输入、50 参数、长字段及参数列表的高度上限和实际键盘滚动。未观察到文档横向溢出。
- 最终生成 48 张浏览器截图，另生成 12 语言顶部拼图；人工检查英文桌面结果、12 语言拼图、阿拉伯语手机错误页，以及修正后的阿拉伯语手机暗色最大输入页。文字换行、错误提示、焦点及复制下载入口正常。原始截图在 `test-results/automation/runs/`，拼图在 `test-results/automation/content-type-languages.png`。
- `git diff --check`：通过。布局评估记录：`docs/tool-reviews/continuous-000132.json`。
- 无后端变更，未运行 Go 测试。未创建 Git 提交、推送或部署。

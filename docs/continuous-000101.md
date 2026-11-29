# continuous-000101：Content-Disposition 解析器

- 日期：2026-11-29。
- 路由：`/tools/content-disposition-parser`；中文：`/zh/tools/content-disposition-parser`。
- 目录：API 分类；总计 101 项工具、12 个分类，可见 100 项。未配置的翻译工具保持隐藏。

## 使用场景与实现

检查 HTTP 下载响应头，找出国际化文件名无法正常显示的原因。现有 HTTP 头解析器仅保留字段文本，本工具继续解析字段内部语义，支持单个完整 Content-Disposition 响应头或字段值。

实现位于 `src/lib/content-disposition.ts` 和 `src/components/tools/content-disposition-parser.tsx`。不增加依赖、后台服务或网络请求。保留参数顺序，将类型和参数名转为小写，处理 token、引号及引号内反斜杠转义。无论顺序如何都优先使用 filename*，支持 UTF-8 和 ISO-8859-1 的百分号编码以及可选语言标签，加号不转为空格。UTF-8 使用严格解码并保留 BOM；ISO-8859-1 按字节映射，避免浏览器 TextDecoder 将其视作 Windows-1252。

结果区展示处置类型、优先文件名、来源参数、字符集和语言，明确区分缺省值与空字符串。JSON 保留全部参数；仅解码 filename*，其他扩展参数保持原值，不合并 multipart 续接片段。支持示例、清空、JSON 复制和下载。修改输入即移除旧结果及旧复制状态；错误和清空后聚焦输入，Ctrl/Cmd+Enter 提交。

限制为 16,384 个 UTF-16 单元、64 个唯一参数。拒绝重复参数名（忽略大小写）、不闭合引号、无效 token、换行、控制字符、不支持的文件名字符集和无效 UTF-8。超出 Latin-1 的直接引号文件名应改用 filename*。严格拒绝无效 filename*，不回退到 filename 模拟浏览器容错。文件名保留原始路径内容，不是安全保存路径，也不执行扩展名检查；帮助中明确说明。

## 本地化、发现与 SEO

新增独立分组字典，覆盖全部 12 语言的工具名称、说明、输入、结果、帮助、错误、空值及完整 SEO 文案。共享 SEO 流程生成本地化标题、描述、关键词、h1、canonical、12 个 hreflang、站点地图及 Open Graph/Twitter 标签。

添加 filename*、international filename、下载、文件名等搜索别名，关联 HTTP 头解析器、HTTP 客户端、URL 编解码和 Quoted-Printable。README 更新目录数量，并修正旧的 DNS 服务商文字为当前实际开放的 AliDNS；未修改服务配置或现有网络修复。

## 验证

最终测试、构建、截图检查和布局评估详见 `docs/tool-reviews/continuous-000101.json`。浏览器使用共享 `playwright.automation.config.ts`，仅启动静态生产预览；未提供或依赖后端。

# continuous-000129：电子邮件头解码器

- 路由：`/tools/email-header-decoder`；中文：`/zh/tools/email-header-decoder`。
- 本轮只新增这一个工具，站点共 129 个工具（菜单显示 128 个），12 个分类。工作区初始干净，上一轮 HSTS 已完成，无待续修工具。
- 支持 RFC 2047 的 B/Base64 和 Q 编码词。示例同时演示 UTF-8 中文、表情、折叠续行及 ISO-8859-1。结果包含纯文本及本地化逐词报告，可分别复制或下载；编辑输入即移除旧结果，错误聚焦并关联输入框，示例和清空恢复焦点。
- 严格检查标准 Base64 的填充和填充位、Q 的十六进制转义、非空 ASCII 编码词、每词 75 字符上限、输入 20000 UTF-16 单元及 100 个编码词上限。任何候选失败均不导出部分结果。
- CRLF 或 LF 后接空格/制表符时视为折叠续行，仅删除换行本身；相邻编码词间的空白整体移除。普通 Unicode 文本及其他间距保留。
- 字符集使用浏览器 TextDecoder 严格解码，保留 BOM。ASCII/us-ascii 单独检查高位字节，其他标签遵循 WHATWG 映射，例如 ISO-8859-1 实际解析为 Windows-1252。报告同时展示声明与实际标签；未知字符集及无效字节明确报错。
- 本工具仅解码候选文本，不解析整封邮件、不验证编码词在地址语法中的位置、不认证发件人、不渲染 HTML，也不净化供发信复用的头字段。解码数据可能包含控制字符。正文 quoted-printable 是不同格式，关联入口指向现有工具。
- 界面、帮助、全部错误和 SEO 为 12 语言自然翻译。复用路由、预渲染和 SEO 系统，自动生成 canonical、12 语言 hreflang、站点地图、Open Graph、Twitter 及本地化 h1。
- 共享 Output 增加可选 `dir` 属性，默认仍为 `ltr`；本工具文本和本地化报告使用 `auto`，使阿拉伯语文本按自身方向呈现。站点布局结构保持不变；评估结果见 `docs/tool-reviews/continuous-000129.json`。
- 无新增依赖、外部请求或后端服务；保留隐藏翻译菜单、仅 AliDNS 和现有网络修复。未修改部署配置、环境或自动任务脚本，未提交、推送或部署。

验证结果：

- `npm run lint`：通过。
- `npm run test:run`：124 个文件、3127 项测试通过；新工具核心 56 项，含 200 组随机 Unicode 的 B/Q 双编码往返。
- `npm run build`：通过；Vite 打包 18.76 秒，生成 1572 个完整 HTML 页面。新工具分包 4.73 kB / gzip 2.32 kB；主入口 1020.13 kB / gzip 300.79 kB。仍有既有的大分包、英语字典混合导入、TOML stream/eval 告警。
- `python3 script/check-tool-seo.py email-header-decoder`：12 语言构建产物的预渲染 h1、标题、描述、关键词、canonical、hreflang、社交元数据、索引和 sitemap 全部通过。
- `npx playwright test --config=playwright.automation.config.ts e2e/email-header-decoder.spec.ts e2e/catalog-navigation.spec.ts`：5 组通过，耗时 58.3 秒；仅静态生产预览，无后端服务。
- 测试生成 48 张截图，新工具 22 张、目录 26 张。已检查 12 语言顶部拼图、英语桌面成功及深色长结果、中文手机错误、阿语手机深色长结果和阿语目录分页；未见横向溢出、遮挡或不可达按钮。截图位于 `test-results/automation/runs/`，拼图为 `test-results/automation/email-header-locales.png`，均属忽略的验证产物。
- `git diff --check`：通过。无后端变更，未运行 Go 测试。未验证公网首屏耗时或 10000 工具规模。无剩余阻塞问题。

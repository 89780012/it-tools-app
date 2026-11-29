# continuous-000105：罗马数字转换器

本轮新增一个工具，目录增至 105 项，其中可见 104 项，分属 12 个分类。

- 默认路由：`/tools/roman-numeral-converter`
- 中文路由：`/zh/tools/roman-numeral-converter`
- 分类：开发者工具（现有 13 项）
- 实现：纯前端，不增加依赖、外部账号或后台服务。

## 功能与边界

在 1–3999 的十进制整数与标准减法罗马数字间双向转换。例如 `1984 ↔ MCMLXXXIV`，结果可拆分为千位 `M = 1000`、百位 `CM = 900`、十位 `LXXX = 80` 和个位 `IV = 4`。省略值为零的数位。参考区列出 I、V、X、L、C、D、M 七个符号，以及 IV、IX、XL、XC、CD、CM 六种减法组合。

提供两个方向各自的示例、清空、复制及下载。编码下载 `roman-numeral.txt`，解码下载 `decimal-number.txt`，内容只包含目标数字，不包含表格或说明。按 Enter 或 Ctrl/Cmd+Enter 可提交表单。

十进制输入仅接受 ASCII 数字 0–9，可含前导零；罗马数字仅接受 ASCII 字母，大小写不敏感，结果统一大写。两端空白会被忽略，但输入长度先于去空白进行检查，最多 100 个 UTF-16 单元。拒绝 `IIII`、`IC`、`IIV`、`MMMM` 等不规范表记，严格检查次序、重复及减法组合。Unicode 罗马数字符号（如 `Ⅳ`）、全角字母、非 ASCII 数字、内部空白和带上划线的符号均不接受。不支持零、负数、小数、4000 以上数值或历史变体，不进行静默纠错。

修改输入或转换方向会清除旧结果和错误；错误、示例及清空将焦点返回输入框。错误与帮助通过 ARIA 关联，结果区域有实时提示，位值表具备标题、列标题和行标题。

## 本地化、SEO 与工具发现

补充中、英、西、德、法、意、葡、俄、日、韩、阿、印地语全部资源，包含目录名称、描述、界面、帮助、六类错误及 SEO 标题、描述和关键词。复用现有 canonical、12 语言 hreflang、Open Graph、Twitter、h1 预渲染和 sitemap 机制。

加入 Roman numeral、subtractive notation、罗马数字、章节及年份等搜索别名，关联进制与字节换算器和 ISBN 工具。继续使用现有收藏、最近使用和完整分类入口。

## 实际验证

- `npm run test:run`：94 个文件、2102 项通过。
- `npx vitest run src/lib/__tests__/roman-numerals.test.ts src/app/__tests__/roman-numeral-converter.test.tsx src/i18n/__tests__/additions.test.ts`：99 项通过。核心测试穷举全部 3999 个支持值，对照独立贪心编码算法验证编码、唯一性、大小写解码、位值求和；另有独立已知向量、规范与非规范减法、Unicode 拒绝和精确长度边界。页面测试覆盖错误恢复、焦点、结果失效、剪贴板拒绝和复制反馈重置。
- `npm run build`：TypeScript 检查、Vite 打包、12 语言共 1284 个静态页面预渲染通过。
- `python3 script/check-tool-seo.py roman-numeral-converter`：独立检查 12 语言构建 HTML 的标题、描述、关键词、h1、canonical、hreflang、Open Graph、Twitter、索引及 sitemap，通过。
- `npx playwright test --config=playwright.automation.config.ts e2e/roman-numeral-converter.spec.ts e2e/catalog-navigation.spec.ts`：5 组通过，62.6 秒，零失败、跳过或重试。使用共享静态生产预览，拒绝非预期 API 和外部请求，不需要测试后台。覆盖本地化搜索、双向示例、每种语言 12 组错误及恢复、输入上下限、大小写、最长罗马结果、位值表、复制和两个下载内容、收藏、最近使用、键盘、手机/桌面、深浅主题、RTL，以及目录分页与当前项定位。
- `git diff --check`：通过。

浏览器产物位于 `test-results/automation/`，验证日志、截图清单和联系表位于 `test-results/verification/`。共 48 张截图，已查看全部 8 张联系表，并复查英文桌面浅色、阿语手机深色及俄语手机原图；未见控件遮挡、表格溢出或页面横向溢出。长语言首页分类占用较多纵向空间，但首屏搜索可用，目录与分页正常可达。

Vite 打包耗时 7.11 秒，新增工具分包 5.40 kB（gzip 2.23 kB），主入口 919.22 kB（gzip 274.04 kB）。既有 TOML `stream` 外部化、依赖 `eval`、英文字典静态/动态导入及超过 500 kB 分包告警仍存在。未测真实用户网络首屏时延或 10000 项工具规模。

## 布局评估与交付状态

首页仍每页 36 项、侧栏每次展开一个分类并预览最多 8 项，完整分类与全局搜索可达，当前工具始终可定位。目录回归确认第二页刷新保持位置、分类末项定位、首屏以外工具搜索、手机抽屉、12 语言及 RTL。收藏与最近使用可用于找回工具。本轮无需调整共享布局，完整中文评估见 `docs/tool-reviews/continuous-000105.json`。

已阅读 `docs/api-network-deployment.md`，保留隐藏翻译菜单、仅 AliDNS 的提供商配置及现有网络修复。没有后端改动，因此未运行 Go 测试。未修改环境变量、部署配置或自动任务脚本，未创建提交、推送或部署，后续由外层服务处理。

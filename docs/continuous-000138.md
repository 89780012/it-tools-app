# continuous-000138：HTTP Cookie 请求头解析器

- 路由：`/tools/cookie-parser`，中文 `/zh/tools/cookie-parser`。
- 本轮仅新增一个工具，目录变为 138 项登记、137 项可见，12 个分类；未配置的翻译菜单继续隐藏。
- 适用场景：调试请求 Cookie 的顺序、空值和同名项，导出规范请求头和保留重复项的 JSON 数组。与通用 HTTP 请求头解析器区分：按 Cookie 专用语法解析每个名称和值。

## 行为与边界

纯前端处理，不增加依赖、后台或外部 API，不读取、修改浏览器 Cookie，不保存输入。支持完整 `Cookie:` 请求头和裸值，头名称不区分大小写。名称为 HTTP token、区分大小写；值使用 RFC 6265 cookie-octet，允许空值、一对可选双引号及额外等号。JSON 数组字段为 `name`、`value`、`quoted`，value 去掉外层引号，保留顺序和重复名称；百分号序列与加号不解码，不选择服务器会采用的值。

输入上限 16384 个 UTF-16 单元（有效输入为 ASCII，等于字符数）、100 个分号分隔项。仅接受可打印 ASCII 和边界制表符，规范请求头和各项两端的 ASCII 空格/制表符，拒绝空项、换行、逗号、反斜杠转义及名称/值内部空白。不会把响应 `Set-Cookie:` 当作请求头；无前缀的 `Path=/` 等仍是合法请求 Cookie 名值，不能据此推断属性。Domain、Path、有效期、HttpOnly、Secure、SameSite 无法从请求头推断。输出可能包含会话凭据，帮助文案明确提醒谨慎分享。

界面提供示例、清空、字段关联错误、自动聚焦、状态提示、可滚动明细表，以及两种结果各自的复制/下载。编辑输入清除旧结果。表格上限 288px，输出文本框上限 256px；标签和帮助覆盖 12 种语言，协议输入和输出使用 LTR，阿拉伯语页面使用 RTL。元数据通过共享 SEO 管线生成标题、描述、关键词、预渲染 h1、canonical、12 语言 hreflang、sitemap、Open Graph 和 Twitter。

## 布局评估与验证

详细记录见 `docs/tool-reviews/continuous-000138.json`。保持首页每页 36 项、侧栏一次一个分类最多 8 项预览、全目录入口、全局搜索前 15 项及全部结果入口、相关工具最多 6 项。当前工具始终可在侧栏定位。保留隐藏翻译入口、仅 AliDNS 与现有网络修复，不修改部署配置。

实际完成的检查：

- `npm run test:run`：134 个文件、3525 项全部通过；新工具核心 52 项，含有效输入、错误分类、16384 字符/100 项边界、长空白、所有合法值字符、原型名称及 200 轮随机往返校验。
- `npm run build`：TypeScript、Vite 生产构建和 1680 页预渲染通过。最终 Vite 构建 22.04 秒（与全量测试并发）；新工具独立包 5.02 kB、gzip 2.15 kB；主入口 1059.06 kB、gzip 310.82 kB。
- `python3 script/check-tool-seo.py cookie-parser`：独立检查构建产物的全部 12 语言 SEO、预渲染 h1、canonical、hreflang、社交元数据和 sitemap，通过。
- `npx playwright test --config=playwright.automation.config.ts e2e/cookie-parser.spec.ts e2e/catalog-navigation.spec.ts`：5 组全部通过，最终耗时约 66.9 秒；真实浏览器验证成功/失败、复制与精确文件内容、搜索发现、收藏/最近使用、12 语言、手机/桌面、深浅主题、RTL、长输入及键盘滚动。
- 59 张原始截图，制作并审阅 3 张 12 语言联系图；另查看英语桌面结果、英语桌面暗色长输入、英语手机浅色长输入、阿拉伯语手机暗色长输入及首页、暗色桌面目录。最终复测后再次审阅英语桌面和阿拉伯语手机暗色结果。无溢出或控件重叠；既有相关工具标题 emoji 在截图字体环境出现缺字方框，文本链接正常。
- `git diff --check` 通过；未修改后端，因此未运行 Go 测试。保留既有大包、混合字典导入、TOML stream 外部化和 eval 构建告警，未降低检查要求。

无新增阻塞问题，未创建提交、推送或部署。浏览器截图与检查日志位于 worktree 的 `test-results/automation/`（被 Git 忽略）。

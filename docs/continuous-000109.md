# continuous-000109：IBAN 校验器

- 工具：IBAN 校验器（IBAN Validator）
- 路由：`/tools/iban-validator`；中文：`/zh/tools/iban-validator`
- 工具总数：109（菜单可见 108，未配置的翻译入口保持隐藏），12 个分类。

## 功能与边界

完全在浏览器内执行，无新增依赖、API 或账户。输入单个 IBAN，接受 ASCII 大小写字母，移除普通空格、制表符、CR/LF 和不换行空格。拒绝其他 Unicode 字母、不可见方向控制符和标点。原始输入上限为 200 个 UTF-16 单元，先检查上限再清理空白。

国家代码与长度使用 `src/lib/iban.ts` 中明确列出的 77 项表，页面可以展开查看每项代码和长度；不宣称覆盖所有现有或未来 IBAN 国家。未列出的代码返回“暂不支持”，而非断言账号无效。长度参考 [SWIFT IBAN Registry](https://www.swift.com/standards/data-standards/iban)，最新国家规则须由银行确认。

检查基本的两字母国家代码、两位数字校验位、字母数字账号部分、国家长度，以及 ISO 7064 MOD 97-10 校验和。使用流式取模，避免整个账号转 Number 的精度丢失；同时重算规范校验位，避免仅看余数为 1 时误接受 00、01、99 等同余值。输出紧凑格式、四字符分组格式、国家代码、长度、输入及计算的校验位、余数。校验和失败仍可查看诊断报告；结构或长度错误则清除旧结果并聚焦输入。

提供示例、清空、原生 Enter 提交、报告复制和 `iban-report.txt` 下载。编辑、示例、清空均撤销旧结果。报告中的计算校验位仅供诊断，不能用来推断或更正账号。不会检查国家 BBAN 细则、银行代码、账户存在、收款人或支付资格；校验通过不等于这些条件有效。工具输入不保存到收藏或历史，历史只保存工具 ID。

## 集成与可访问性

更新工具目录、任务别名及相关工具。12 语言均独立本地化界面、帮助、错误、标题、描述和关键词；通过现有预渲染规则生成 h1、canonical、12 语言 hreflang、Open Graph、Twitter 和 sitemap。

复用 Workbench、Panel、Field、Output。输入有显式标签、错误关联和 aria-invalid，错误使用 role=alert 并聚焦输入，结果区域 aria-live。输入及国家表使用 LTR，数值/账号结果用 bdi 隔离；支持国家表的滚动区域可通过 Tab 聚焦。手机为单栏、桌面为双栏，报告默认折叠。

## 布局评估

本轮仅新增工具，没有调整共享布局。首页每页最多 36 项，侧栏只展开一个分类、最多预览 8 项并替换保留当前工具，完整分类目录持续可用。全局搜索预览上限 15 项并可进入完整结果。新工具加入开发者分类（16 项），可通过本地化名称、IBAN、international bank account、MOD97、国际银行账号等任务词找到，并可收藏和从最近使用找回。

工具为固定长度、线性字符扫描，不引入重型计算或后台服务。当前构建及静态生产预览下继续使用已有分页和懒加载；未进行 10000 项模拟或真实用户网络首屏测速，不作相应性能承诺。保留已隐藏的翻译入口、仅 AliDNS 的配置和现有网络修复。

## 验证

实际执行：

- `npm run test:run`：101 个测试文件、2280 项通过；最终页面无障碍小改后又定向复测 2 项通过。
- `npm run lint`：通过。
- `npm run build`：通过，生成 1332 页；Vite 打包 6.88 秒。工具分包 5.17 kB（gzip 2.31 kB），主入口 935.42 kB（gzip 278.41 kB）。保留既有大分包、英文字典混合导入、TOML stream 外部化和 eval 告警。
- `python3 script/check-tool-seo.py iban-validator`：12 语言产物的预渲染 h1、SEO 标签、canonical、hreflang、Open Graph、Twitter 及 sitemap 通过。
- `npx playwright test --config=playwright.automation.config.ts e2e/iban-validator.spec.ts e2e/catalog-navigation.spec.ts`：5 组通过，53.4 秒，仅启动静态生产预览。
- `git diff --check`：通过。

浏览器覆盖 12 语言成功/失败交互、搜索发现、收藏和最近使用、键盘、复制及真实文件下载；390px/1440px、深浅主题、阿语 RTL、国家表及长账号；拦截检查无工具 API/功能性外部请求，也没有把账号写入本地存储。审阅 48 张截图的 6 张联系表，并复核英文手机浅色、阿语手机深色、阿语失败输入和英文桌面报告原图，未发现新工具遮挡或横向溢出。截图与运行结果位于忽略目录 `test-results/automation/`。

完整中文评估记录见 `docs/tool-reviews/continuous-000109.json`。剩余边界是明确列出的 77 项国家支持范围及基本检查范围，不验证国家 BBAN 细则、银行/账户存在或支付资格；另有既有构建告警，未验证 10000 项目录或真实用户网络性能。未提交、推送或部署，由外层服务执行后续流程。

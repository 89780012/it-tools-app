# continuous-000131 — PBKDF2 密钥派生工具

- 英文路由：`/tools/pbkdf2-generator`；中文路由：`/zh/tools/pbkdf2-generator`。
- 开始时 worktree 干净；已阅读项目约定、README、目录、近期记录及上轮 run.log，确认 000130 验证部署成功，无待续修工具。
- 本轮仅新增此工具，工具总数增至 131，菜单可见 130，共 12 个分类，加密分类共 14 项。

## 功能与边界

用密码和盐在浏览器本地派生 PBKDF2 密钥，支持 HMAC-SHA-1/256/384/512、文本或十六进制盐、迭代次数和字节长度。可使用 Web Crypto 生成 16 字节随机盐。显示十六进制、标准带填充的 Base64 和本地化参数报告，三种输出均支持复制与文本下载。提供示例、清空、错误关联及焦点恢复；输入改变时清除旧结果，异步计算期间禁用表单，避免输入和结果不一致。

密码以遮蔽输入框显示，不写入报告、URL、收藏或最近记录；报告保留摘要算法、迭代次数、长度、盐字节与密钥。计算不发起网络请求，不增加依赖、账号或服务。

- 密码和盐各最多 10000 个 UTF-16 单元，十六进制盐的空白也计入长度。
- 迭代次数为 ASCII 十进制整数 1–1000000，最多 7 位；密钥长度为 1–64 字节，最多 2 位。允许长度范围内的前导零，不接受空白、符号、小数、指数或非 ASCII 数字。
- 文本使用 UTF-8，不去除空白、不做 Unicode 规范化，拒绝未配对代理项；盐文本框的换行变为 LF。密码框为单行输入。
- 十六进制盐忽略 ASCII 空格、TAB、CR、LF，剩余内容必须为完整字节对。不接受 0x、冒号、全角数字或其他空白。
- 空密码与空盐是合法的测试输入，输出保持确定性。
- 需要安全上下文（HTTPS 或 localhost）的 Web Crypto；缺失或原生失败有本地化错误。
- 示例、默认参数不构成密码存储方案建议，SHA-1 用于旧系统兼容。本工具不加密数据，不生成数据库密码记录。

## 网站体验评估

保留首页每页 36 项、侧栏单分类最多 8 项预览、完整分类入口及当前工具高亮。新增 PBKDF2、RFC 8018、RFC 6070、key derivation、密钥派生、盐、迭代等搜索别名，并关联 HMAC、密码生成器、AES 和十六进制工具。现有共享布局在当前 131 项目录上可用，本轮没有调整共享布局，也未声称验证了 10000 项规模。

新工具按路由加载，分包 6.40 kB（gzip 2.55 kB），使用原生异步 Web Crypto。Vite 打包耗时 18.68 秒，预渲染 1596 页；现有主入口 1029.27 kB（gzip 302.97 kB），已有大包、TOML stream/eval 与英语资源混合导入告警仍存在。当前测试未观察到目录交互阻塞；入口资源与预渲染成本仍需随增长监测。

已阅读 `docs/api-network-deployment.md`，保留隐藏的翻译菜单、仅 AliDNS 的提供商及既有网络修复。未改后端、环境变量、部署配置或自动任务脚本。

## 实际验证

- `npm run lint`：通过。
- `npx vitest run src/lib/__tests__/pbkdf2.test.ts`：70 项通过。包括公开 SHA-256 向量、5 个 RFC 6070 向量、四种摘要与 Node 独立实现比对、空输入、Unicode、NUL、盐字节解释、参数及输入边界、随机源调用和 Web Crypto 故障。
- `npm run test:run`：126 个文件、3248 项测试通过。
- `npm run build`：通过，1596 页预渲染成功。
- `python3 script/check-tool-seo.py pbkdf2-generator`：12 语言标题、描述、关键词、预渲染 h1、canonical、12 个 hreflang、Open Graph、Twitter、索引及 sitemap 全部通过。
- `npx playwright test --config=playwright.automation.config.ts e2e/pbkdf2-generator.spec.ts e2e/catalog-navigation.spec.ts`：5 组全部通过，约 1 分钟。配置只启动静态生产预览，无需后端。
- 浏览器覆盖实际复制和三种下载内容、四摘要、随机盐、空输入、Unicode、二进制盐、错误与字段焦点、输入变化清旧结果、收藏/最近使用、Ctrl+K 和 Enter、12 语言发现与 SEO、390/1440px、深浅主题、阿拉伯语 RTL。
- 最大长度输入和最重允许组合（SHA-1、1000000 次、64 字节）验证成功；浏览器计算中禁用表单，结果与 Node 独立实现一致。缺失 Web Crypto 显示明确错误且无旧输出。
- 共生成 49 张截图。人工查看英文桌面结果、12 语言手机顶部拼图、阿拉伯语手机暗色最大输入与亮色错误页；布局、换行、焦点框及操作入口正常。自动检查无页面横向溢出。截图位于 `test-results/automation/runs/`，拼图位于 `test-results/automation/pbkdf2-languages.png`。
- `git diff --check`：通过。无后端变更，未运行 Go 测试。未创建提交、推送或部署。

# continuous-000149：反向 DNS 名称转换器

- 工具 ID：`reverse-dns-converter`。
- 路由：`/tools/reverse-dns-converter`；中文：`/zh/tools/reverse-dns-converter`。
- 新增后共 149 项登记、148 项可见，12 个分类；翻译菜单保持隐藏。

## 功能与边界

在浏览器内批量将 IPv4/IPv6 地址与完整反向 DNS 名称互相转换，可混合输入。提供示例、清空、逐行错误、规范化 IP 列表、完整 PTR 查询名称列表以及 JSON，每个结果均可复制和下载。输入变化会清除旧结果和错误；错误关联输入并将焦点移回输入框。结果框固定为 256px，支持键盘滚动。

总输入最多 20,000 个 UTF-16 单元，100 个物理行（含空行），去掉首尾 ASCII 空格和制表符后每项最多 200 字符。空行跳过，顺序和重复项保留。任意无效行拒绝整个批次，不输出部分结果。

IPv4 为无前导零的点分十进制；IPv6 支持压缩及嵌入 IPv4，复用现有 IPv6 子网解析实现。IPv6 输出小写十六进制，压缩首个最长且至少两组的零组，嵌入 IPv4 也转为十六进制。反向名称必须有四个十进制标签加 `in-addr.arpa`，或 32 个单十六进制数字标签加 `ip6.arpa`。ASCII 大小写不敏感，允许末尾一个点，输出总有末尾点。IPv4 按字节倒序，IPv6 按半字节倒序。

不接受 CIDR、区域 ID、方括号、普通主机名、不完整反向区域和 RFC 2317 委派格式。不发起 DNS 请求，不保存输入。生成名称是 PTR 查询名称，不是查询得到的主机名，也不证明 PTR 记录存在。JSON 使用稳定字段 `address`、`reverse` 和 `version`（4 或 6），导出包含全部结果。

## 集成与布局

新增独立核心函数、组件、路由、网络分类登记、12 语言分组字典及完整 SEO 文案。沿用共享路由懒加载、预渲染、复制下载和相关工具组件。同步 README、CLAUDE 的目录总数。

首页每页 36 项，侧栏仅展开一个分类且预览最多 8 项，预览之外的当前工具会被纳入；完整分类目录与全局搜索可达。全局搜索显示最多 15 项并有完整结果入口。本轮保留共享布局，真实验证结果详见 `docs/tool-reviews/continuous-000149.json`。

已阅读 `docs/api-network-deployment.md`，保留隐藏翻译菜单、仅 AliDNS 配置和现有网络修复。无新依赖、后端或部署配置改动，不提交、不推送、不部署。

## 实际验证结果

- `npm run lint`：通过。
- `npm run test:run`：145 个文件、4030 项测试通过；新工具核心测试 58 项，含随机 IPv4/IPv6 往返性质检查。
- `npm run build`：通过，Vite 打包 19.49 秒，预渲染 1812 页。工具路由块 3934 字节，gzip 1792 字节（不含共享依赖）。保留既有主包大小、英文字典混合导入和 TOML stream 外部化警告。
- `python3 script/check-tool-seo.py reverse-dns-converter`：12 语言构建产物的标题、描述、关键词、h1、canonical、12 个 hreflang、Open Graph/Twitter、索引和 sitemap 检查通过。
- `npx playwright test --config=playwright.automation.config.ts e2e/reverse-dns-converter.spec.ts e2e/catalog-navigation.spec.ts`：16 组通过，耗时 62.24 秒，无失败、跳过或重试。仅启动静态生产预览。覆盖有效与无效输入、正反向转换、三种复制下载、清空、示例、字段焦点、全局搜索、收藏/最近使用、12 语言、手机/桌面、深浅主题、RTL、100 项结果及键盘滚动。
- 生成 60 张截图，检查了其中 10 张：英语桌面结果，中/阿/印手机结果、葡语手机错误、阿语桌面暗色批次、英语手机暗色批次及中/阿/英的首页、分页截图。未见重叠、遮挡或横向溢出；帮助展开后手机页面较长，默认保持折叠。具体观察见评估 JSON。
- `git diff --check`：通过。没有后端修改，未运行 Go 测试。

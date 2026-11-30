# continuous-000150：整数 n 次方根计算器

- 工具 ID：`integer-root`
- 路由：`/tools/integer-root`；中文：`/zh/tools/integer-root`
- 分类：开发工具。新增后共 150 个登记工具、149 个可见工具，12 个分类。

## 功能和边界

使用 BigInt 和二分查找计算非负整数 N 的整数 n 次方根。返回唯一满足 `rⁿ ≤ N < (r + 1)ⁿ` 的非负整数 r，余数为 `N − rⁿ`。余数为零即为该次数的完全幂。结果不依赖浮点运算；支持零和一。可用于检查大整数的完全平方、完全立方与其他完全幂，不提供小数近似、负数或复数根。

输入 N 最多 1000 位 ASCII 十进制数字（包含前导零），原始输入最多 1200 个 UTF-16 单元。n 范围为 2–100，原始输入最多 100 个 UTF-16 单元。首尾 ASCII 空格、制表符、CR 和 LF 被移除，前导零规范化。不接受正负号、小数点、分隔符、内部空白、科学计数法或非 ASCII 数字。

根和余数分别支持复制和文本下载；JSON 包含 `value`、`degree`、`root`、`power`、`remainder`、`perfect`，其中 `power = rootⁿ`。除了 degree 为数字、perfect 为布尔值外，所有整数均为十进制字符串。示例使用超出安全整数范围的数，错误与对应字段关联并恢复焦点；修改任一输入会立即移除旧结果。清空恢复空 N 和默认次数 2。结果文本框高 128px，可滚动；数字及 JSON 在 RTL 页面保持 LTR。

工具仅在浏览器本地计算，不发起 API 请求、不保存输入，不增加依赖。复用现有 Workbench、复制下载组件、懒加载路由、本地化字典合并及 SEO 生成流程。保留隐藏翻译菜单、仅 AliDNS 的服务商选择及现有网络修复。

## 布局评估与验证

详见 [本轮评估记录](tool-reviews/continuous-000150.json)。保留首页每页 36 项、侧栏单分类最多 8 项和当前工具定位、全局搜索最多 15 项及完整结果入口。未修改共享布局。

验证命令：

```bash
npm run test:run -- src/lib/__tests__/integer-root.test.ts src/i18n/__tests__/additions.test.ts src/lib/__tests__/tools-config.test.ts
npm run test:run
npm run build
python3 script/check-tool-seo.py integer-root
npx playwright test --config=playwright.automation.config.ts e2e/integer-root.spec.ts e2e/catalog-navigation.spec.ts
```

核心测试包含固定大整数预期值、零和一、每个允许次数的小数值穷举、120 组固定种子随机大整数的上下界与精确重建验证、完全幂及其相邻整数、最大位数、空白和前导零规范化，以及无效语法和超限错误。浏览器用例覆盖 12 语言、成功/失败、复制与下载内容、搜索、收藏/最近使用、键盘、手机/桌面、深浅主题及 RTL。

实际结果：定向 61 项测试通过（其中新工具核心 44 项）；全量 146 个文件、4075 项测试通过；lint、生产构建和独立 12 语言 SEO 检查通过。生成 1824 页。共享静态生产预览下共 16 组浏览器测试全部通过，耗时 62.44 秒，无跳过、失败或重试。60 张截图中抽查 10 张，未见重叠、遮挡或横向溢出。具体截图范围见评估 JSON。

新增路由块 3839 字节，gzip 1643 字节（不含共享依赖）。既有主包较大、英文字典静态/动态混合导入及 TOML stream 外部化/eval 警告仍存在。本轮未测量冷启动首屏耗时或 10000 工具规模，也未进行屏幕阅读器人工测试。没有后端变更，无需 Go 测试；未提交、推送或部署。

import { visibleTools as allTools, type Tool } from './tools-config'
const aliases: Record<string, string> = {
  'idn-converter': 'IDN IDNA Punycode internationalized domain Unicode ASCII UTS46 RFC3492 hostname 域名 国际化域名 编码 解码 中文域名',
  'sql-in-list-builder': 'SQL IN NOT IN list builder WHERE query quote escape batch IDs PostgreSQL MySQL SQLite SQL Server 查询 列表 批量 引号 转义',
  'sri-generator': 'SRI subresource integrity SHA256 SHA384 SHA512 base64 script stylesheet CDN integrity attribute verify checksum 子资源完整性 校验 哈希 资源完整性',
  'floating-point-converter': 'IEEE 754 float float32 float64 double single precision floating point hex binary bits exponent mantissa significand NaN infinity subnormal 浮点数 单精度 双精度 指数 尾数 非规格化',
  'uuid-inspector': 'UUID GUID RFC 9562 RFC 4122 decode decoder inspect inspector validate version variant v1 v6 v7 timestamp node UUID解析 全局唯一标识符 版本 变体 时间戳',
  'dependency-sorter': 'topological sort dependency graph DAG cycle build task execution order prerequisites parallel layers 拓扑排序 依赖关系 有向图 环路 循环依赖 构建顺序 并行层级',
  'truth-table-generator': 'boolean logic truth table proposition tautology contradiction satisfiability AND OR NOT XOR implication equivalence 布尔 逻辑 真值表 命题 永真式 矛盾式',
  'etag-checker': 'HTTP ETag entity tag If-Match If-None-Match strong weak comparison conditional request 304 412 cache 实体标签 条件请求 强比较 弱比较 缓存 乐观锁',
  'chinese-remainder-calculator': 'Chinese remainder theorem CRT simultaneous congruences modular equations noncoprime lcm number theory 中国剩余定理 孙子定理 同余方程 同余式 模运算 最小公倍数',
  'accept-language-analyzer': 'HTTP Accept-Language language range quality weight qvalue RFC 9110 RFC 4647 localization locale preference 语言偏好 语言范围 权重 内容协商 请求头',
  'modular-inverse-calculator': 'modular multiplicative inverse extended Euclidean algorithm Bezout coprime gcd modular division number theory 模逆 模反元素 模逆元 扩展欧几里得 贝祖等式 互质 最大公约数',
  'fraction-calculator': 'fraction rational arithmetic numerator denominator simplify reduce mixed number recurring repeating decimal exact 分数 有理数 四则运算 约分 分子 分母 带分数 循环小数',
  'descriptive-statistics': 'statistics average mean median quartile variance standard deviation IQR outlier sample population 统计 平均值 中位数 四分位数 方差 标准差 异常值',
  'iban-validator': 'IBAN international bank account number MOD97 mod 97 ISO 13616 ISO 7064 check digits checksum banking 国际银行账号 校验位 银行 转账',
  'coordinate-distance-calculator': 'great circle distance haversine GPS latitude longitude coordinates spherical midpoint initial bearing nautical miles 经纬度 坐标 大圆距离 方位角 球面 中点 海里',
  'geohash-converter': 'geohash latitude longitude coordinates GPS GIS spatial grid bounding box bbox GeoJSON 经纬度 地理编码 坐标 网格 边界 地理哈希',
  'mac-address-converter': 'MAC address hardware physical Ethernet EUI48 EUI-48 modified EUI-64 Cisco dotted multicast unicast locally administered 地址 格式 硬件 物理 网卡 组播 单播',
  'roman-numeral-converter': 'Roman numeral decimal integer subtractive notation IV IX XL XC CD CM chapter clock year 罗马数字 阿拉伯数字 十进制 章节 年份 转换',
  'morse-code-translator': 'Morse code international ITU M1677 SOS telegraph radio dots dashes encode decode 摩尔斯 电码 莫尔斯 编码 解码 点划 电报',
  'http-range-parser': 'HTTP Range Content-Range bytes partial content 206 416 resume download suffix byte range 断点续传 字节范围 下载 部分内容',
  'isbn-converter': 'ISBN ISBN10 ISBN13 book number checksum check digit convert 978 979 图书 书号 校验 转换 国际标准书号',
  'content-disposition-parser': 'HTTP Content-Disposition attachment inline filename filename* RFC 6266 RFC 8187 download international filename 下载 文件名 响应头 国际化 解析',
  'iso-duration-converter': 'ISO 8601 duration seconds milliseconds microseconds P1D PT1H PT90M elapsed time 时长 持续时间 秒 毫秒 微秒 转换',
  'cache-control-analyzer': 'HTTP Cache-Control cache caching CDN max-age s-maxage no-cache no-store stale while revalidate 缓存 缓存控制 响应头 有效期 浏览器 共享缓存',
  'luhn-checker': 'Luhn mod 10 checksum check digit identifier validation generation 校验位 校验和 模10 编号 验证 生成',
  'http-header-parser': 'HTTP request response headers curl Set-Cookie JSON 请求头 响应头 报文 解析',
  'ini-json-converter': 'INI JSON config configuration sections properties 配置文件 节 转换',
  'base58-encoder-decoder': 'Base58 Bitcoin Flickr UTF-8 hex bytes encoding decoding leading zeros 编码 解码 字节 前导零',
  'json-flatten': 'JSON flatten unflatten nested object flat map JSON Pointer configuration 扁平化 还原 嵌套对象 路径 配置',
  'quoted-printable': 'MIME email RFC 2045 quoted printable UTF-8 hex soft line break 邮件 正文 编码 解码 软换行 乱码',
  'css-border-radius-generator': 'CSS border radius rounded corners elliptical ellipse blob px percent 圆角 边框 椭圆 有机形状',
  'css-gradient-generator': 'CSS linear gradient background color stops angle opacity 渐变 线性渐变 色标 背景 透明度',
  'json-key-sorter': 'JSON sort keys recursive alphabetical lexicographic ascending descending 排序 键排序 递归 字典序 配置',
  'css-box-shadow-generator': 'CSS box-shadow shadow inset layered blur spread opacity 阴影 盒阴影 内阴影 模糊 扩展',
  'css-cubic-bezier': 'cubic bezier easing curve transition animation timing function ease in out overshoot CSS 贝塞尔 缓动曲线 动画 过渡',
  'json-patch': 'RFC 6902 JSON Patch add remove replace move copy test operation array 补丁 操作数组 配置修改',
  'iso-week-calculator': 'ISO 8601 week date week number calendar week year Monday 周数 周编号 周日期 跨年 周报 排期',
  'css-clamp-generator': 'fluid typography responsive font size CSS clamp rem vw 响应式字号 流体排版 字体大小',
  'json-pointer': 'RFC 6901 JSON Pointer URI fragment reference resolve extract 精确路径 JSON指针 提取 片段',
  'ipv4-cidr-aggregator': 'IPv4 CIDR aggregate collapse summarize firewall allowlist merge networks 网段聚合 白名单 合并子网 防火墙',
  'unicode-normalizer': 'Unicode NFC NFD NFKC NFKD normalization combining accents fullwidth 规范化 标准化 重音 全角 半角 码点',
  'base32-encoder-decoder': 'RFC 4648 Base32 Base32hex UTF-8 hex bytes encoding decoding padding TOTP 编码 解码 填充 字节',
  'totp-generator': 'TOTP OTP 2FA MFA authenticator RFC 6238 Base32 动态验证码 双因素认证 一次性密码',
  'ipv6-subnet-calculator': 'IPv6 CIDR prefix network range subnet mask RFC 5952 IPv6子网 地址范围 前缀 掩码',
  'json-merge-patch': 'RFC 7396 merge patch configuration 合并补丁 配置合并 JSON合并',
  'semver-sorter': 'semantic version release tags prerelease 语义化版本 版本排序 发布标签',
  'time-converter': 'timestamp epoch unix 时间戳 时区 日期毫秒',
  'date-duration-calculator': 'date difference duration business days working days 日期差 日期间隔 工作日 节假日',
  'nginx-certificate-generator': 'ssl https letsencrypt 证书签发 免费证书',
  'tls-checker': 'ssl certificate expiry expiration 证书到期 证书检查 https',
  'dns-lookup': 'domain resolve txt mx cname 域名解析 dns查询',
  'json-formatter': 'json5 repair json修复 格式化',
  'json-lines-converter': 'jsonl ndjson json lines newline delimited 日志 逐行json',
  'text-set-operations':
    'intersection union difference list 交集 并集 差集 名单',
  'text-batch-processor':
    'uppercase lowercase camelcase snakecase 字数 大小写 驼峰 去重',
  'file-hash': 'checksum sha512 sha256 md5 文件校验 文件哈希',
  'curl-converter': 'http api postman request upload 接口调试 上传',
  'cron-expression-parser': 'crontab schedule 定时任务 cron生成',
  'qr-code-reader': 'qrcode scan decode 二维码识别 扫码',
  'image-compressor':
    'resize crop rotate convert webp 图片缩放 图片裁剪 图片转换 批量',
  'aspect-ratio-calculator': 'resolution resize dimensions 16:9 4:3 分辨率 等比缩放 宽高比',
  'csv-table-editor': 'tsv spreadsheet table 表格 去重 合并csv',
  'data-to-sql': 'insert mysql postgres sqlite sqlserver 导入数据',
  'chmod-calculator': 'linux permissions rwx 755 644 权限',
  'stream-debugger': 'websocket sse events streaming 流式 接口调试',
}
export function matchesTool(
  tool: Tool,
  query: string,
  translate: (key: string) => string,
) {
  const text = [
    tool.id,
    translate(tool.nameKey),
    translate(tool.descriptionKey),
    aliases[tool.id] ?? '',
  ]
    .join(' ')
    .toLocaleLowerCase()
  return query
    .trim()
    .toLocaleLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word))
}
const workflows = [
  ['idn-converter', 'url-parser', 'dns-lookup', 'tls-checker', 'unicode-normalizer'],
  ['sql-in-list-builder', 'sql-formatter', 'data-to-sql', 'csv-table-editor', 'text-set-operations'],
  ['sri-generator', 'file-hash', 'sha256-hash', 'base64-encoder-decoder', 'http-header-parser'],
  ['floating-point-converter', 'number-base-converter', 'hex-encoder-decoder', 'fraction-calculator'],
  ['uuid-inspector', 'uuid-generator', 'time-converter', 'mac-address-converter'],
  ['dependency-sorter', 'json-formatter', 'json-schema-validator', 'docker-run-to-compose'],
  ['truth-table-generator', 'number-base-converter', 'binary-encoder-decoder'],
  ['etag-checker', 'http-header-parser', 'cache-control-analyzer', 'curl-converter'],
  ['chinese-remainder-calculator', 'modular-inverse-calculator', 'number-base-converter', 'fraction-calculator'],
  ['accept-language-analyzer', 'http-header-parser', 'curl-converter'],
  ['modular-inverse-calculator', 'number-base-converter', 'fraction-calculator'],
  ['fraction-calculator', 'number-base-converter', 'descriptive-statistics', 'aspect-ratio-calculator'],
  ['iban-validator', 'luhn-checker', 'isbn-converter', 'text-batch-processor'],
  ['coordinate-distance-calculator', 'geohash-converter', 'csv-table-editor'],
  ['geohash-converter', 'json-formatter', 'csv-table-editor', 'number-base-converter'],
  ['mac-address-converter', 'ipv6-subnet-calculator', 'subnet-calculator', 'number-base-converter'],
  ['roman-numeral-converter', 'number-base-converter', 'isbn-converter'],
  ['morse-code-translator', 'binary-encoder-decoder', 'base32-encoder-decoder', 'text-batch-processor'],
  ['http-range-parser', 'http-header-parser', 'content-disposition-parser', 'curl-converter'],
  ['isbn-converter', 'luhn-checker', 'csv-table-editor', 'text-set-operations'],
  ['content-disposition-parser', 'http-header-parser', 'curl-converter', 'url-encoder-decoder', 'quoted-printable'],
  ['iso-duration-converter', 'time-converter', 'date-duration-calculator', 'iso-week-calculator', 'cron-expression-parser'],
  ['cache-control-analyzer', 'http-header-parser', 'curl-converter', 'nginx-cheatsheet'],
  ['descriptive-statistics', 'csv-table-editor', 'text-batch-processor', 'number-base-converter'],
  ['luhn-checker', 'number-base-converter', 'text-batch-processor', 'text-set-operations'],
  ['http-header-parser', 'curl-converter', 'jwt-decoder', 'url-parser', 'json-formatter'],
  ['ini-json-converter', 'json-to-toml', 'json-to-yaml', 'json-formatter', 'json-diff'],
  ['base58-encoder-decoder', 'base32-encoder-decoder', 'base64-encoder-decoder', 'hex-encoder-decoder'],
  ['json-flatten', 'json-pointer', 'json-key-sorter', 'json-diff', 'json-formatter'],
  ['quoted-printable', 'base64-encoder-decoder', 'hex-encoder-decoder', 'unicode-normalizer', 'string-escape'],
  ['css-border-radius-generator', 'css-box-shadow-generator', 'css-gradient-generator', 'css-formatter', 'aspect-ratio-calculator'],
  ['json-key-sorter', 'json-formatter', 'json-diff', 'json-pointer', 'json-patch'],
  ['json-patch', 'json-merge-patch', 'json-pointer', 'json-diff', 'json-formatter'],
  ['css-gradient-generator', 'css-box-shadow-generator', 'css-cubic-bezier', 'css-clamp-generator', 'css-formatter', 'color-contrast-checker', 'aspect-ratio-calculator'],
  ['json-pointer', 'jsonpath-query', 'json-schema-validator', 'json-merge-patch', 'json-formatter'],
  ['ipv4-cidr-aggregator', 'subnet-calculator', 'ipv6-subnet-calculator', 'firewall-cheatsheet'],
  ['unicode-normalizer', 'string-escape', 'text-diff', 'text-batch-processor'],
  ['base32-encoder-decoder', 'base64-encoder-decoder', 'hex-encoder-decoder', 'totp-generator'],
  ['totp-generator', 'hmac-generator', 'jwt-decoder', 'time-converter'],
  ['ipv6-subnet-calculator', 'subnet-calculator', 'ip-lookup', 'dns-lookup'],
  [
    'dns-lookup',
    'nginx-certificate-generator',
    'tls-checker',
    'certificate-parser',
    'nginx-cheatsheet',
    'ip-lookup',
  ],
  [
    'curl-converter',
    'stream-debugger',
    'jwt-decoder',
    'url-parser',
    'json-formatter',
  ],
  [
    'json-formatter',
    'json-diff',
    'json-merge-patch',
    'jsonpath-query',
    'json-schema-validator',
    'json-to-types',
    'data-to-sql',
  ],
  [
    'csv-table-editor',
    'json-lines-converter',
    'csv-to-json',
    'json-to-csv',
    'data-to-sql',
    'text-set-operations',
    'text-batch-processor',
  ],
  [
    'image-compressor',
    'aspect-ratio-calculator',
    'qr-code-reader',
    'qr-code-generator',
    'base64-file-converter',
    'icon-designer',
  ],
  [
    'chmod-calculator',
    'linux-log-helper',
    'firewall-cheatsheet',
    'docker-cheatsheet',
    'nginx-cheatsheet',
  ],
  ['cron-expression-parser', 'time-converter', 'date-duration-calculator', 'iso-week-calculator'],
]
export function relatedToolsFor(id: string, limit = 6) {
  const current = allTools.find((tool) => tool.id === id)
  if (!current) return []
  const ids = [
    ...new Set(workflows.filter((group) => group.includes(id)).flat()),
  ]
  const candidates = [
    ...ids.flatMap((key) => allTools.filter((tool) => tool.id === key)),
    ...allTools.filter((tool) => tool.category === current.category),
  ]
  return [
    ...new Map(
      candidates
        .filter((tool) => tool.id !== id)
        .map((tool) => [tool.id, tool]),
    ).values(),
  ].slice(0, limit)
}

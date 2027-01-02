import { visibleTools as allTools, type Tool } from './tools-config'
const aliases: Record<string, string> = {
  'http-accept-negotiator': 'HTTP Accept header media type negotiation MIME q values quality weights 406 Not Acceptable 媒体类型协商 内容协商 MIME 匹配 Accept 权重',
  'html-heading-outline': 'heading hierarchy heading audit accessibility audit skipped heading levels document outline h1 h2 h3 h4 h5 h6 网页标题层级 标题跳级 标题结构 无障碍检查',
  'png-pixel-diff': 'image diff pixel comparison visual regression compare screenshots diff mask 像素差异 图片对比 截图对比 视觉回归 差异图',
  'source-map-lookup': 'source map sourcemap stack trace symbolication minified JS TypeScript Vite webpack .map 源码映射 堆栈定位 行列号 反查源码',
  'svg-path-length-calculator': 'SVG path length getTotalLength getPointAtLength stroke-dasharray motion path curve sampling SVG 描边动画 路径长度 路径采样 贝塞尔曲线',
  'junit-report-viewer': 'JUnit XML test results CI report Maven Surefire Gradle Pytest test failures 单元测试报告 持续集成 失败用例 测试结果',
  'icalendar-recurrence-preview': 'RRULE viewer recurrence expander RFC 5545 recurring dates all-day events month end DTSTART 日历重复 周期日程 重复日期 全天事件 月末提醒',
  'fiscal-year-calculator': 'fiscal year fiscal quarter financial year budget period fiscal calendar FY Q1 Q2 Q3 Q4 财年 财季 财月 财务季度 会计年度 财年起止日期',
  'json-redactor': 'redact json mask json remove keys remove fields sanitize json hide personal data anonymize logs JSON脱敏 JSON 脱敏 隐藏敏感字段 去除敏感信息',
  'line-ending-converter': 'LF CRLF CR dos2unix unix2dos Windows Unix mixed newlines end of line EOL final newline UTF-8 BOM 换行符转换 行尾转换 统一换行 混合换行 文件末尾换行 回车换行',
  'critical-path-calculator': 'CPM critical path project schedule project planning task dependencies finish-to-start total slack total float 关键路径法 项目排程 工期计算 总时差 浮动时间',
  'feed-inspector': 'RSS Atom feed inspector syndication podcast feed XML news feed duplicate GUID RSS Atom 订阅源检查 播客订阅 重复条目',
  'histogram-generator': 'histogram bin count frequency distribution latency distribution bucket width 直方图 频数分布 分箱统计 延迟分布',
  'polygon-area-calculator': 'shoelace formula planar polygon area perimeter centroid Cartesian vertices CAD coordinates 鞋带公式 多边形面积 坐标求面积 平面多边形 顶点 面积质心 周长',
  'cors-response-checker': 'CORS cross origin cross-origin Fetch OPTIONS preflight ACAO Access-Control-Allow-Origin Access-Control-Allow-Credentials 跨域请求 跨源资源共享 预检响应 跨域错误',
  'token-bucket-simulator': 'token bucket rate limiting simulate API traffic request burst quota refill 令牌桶 限流模拟 接口限流 突发流量 令牌补充',
  'electricity-cost-calculator': 'power bill energy usage kilowatt hours watts to kwh appliance electricity cost 用电成本 家电耗电 电量电费 度电',
  'unified-diff-applier': 'apply git patch text apply unified diff patch file merge changes 补丁应用 应用补丁 合并差异 文本打补丁',
  'xpath-tester': 'XPath 1.0 XML query XML node selector XML namespace SOAP XML 节点查询 XML 路径查询 命名空间 节点提取',
  'bandwidth-delay-product-calculator': 'BDP TCP receive window in-flight data bandwidth latency throughput 时延带宽积 带宽时延积 接收窗口 往返时延 链路吞吐量',
  'html-table-to-csv': 'HTML table to CSV webpage table export rowspan colspan spreadsheet 网页表格导出 HTML表格转CSV 合并单元格',
  'css-selector-tester': 'CSS selector tester querySelectorAll DOM selector matcher HTML snippets 选择器匹配 元素匹配 测试 CSS 选择器',
  'proportion-confidence-interval-calculator': 'binomial proportion Wilson score conversion rate pass rate 二项比例 转化率 合格率 置信区间',
  'markdown-toc-generator': 'markdown toc README toc table of contents heading anchors section navigation Markdown 目录 文档目录 标题锚点 章节导航',
  'proportional-allocation-calculator': 'largest remainder hamilton method integer split budget cents allocate units apportionment quota weighted distribution 最大余数法 预算分摊 分摊金额 分配整数 按比例分配 配额分配',
  'timesheet-calculator': 'time card timecard work hours calculator timesheet shift hours overnight shift unpaid breaks clock in clock out 工时计算 打卡记录 考勤表 夜班工时 班次 时数',
  'resistor-network-calculator': 'series parallel resistors equivalent resistance resistor network ohm circuit 电阻串并联 串联电阻 并联电阻 等效电阻 总阻值',
  'pairwise-test-generator': 'all pairs testing pairwise test case generator combinatorial test matrix 2-way coverage QA regression 两两组合 成对组合 参数组合 测试矩阵',
  'server-timing-analyzer': 'server timing parser backend latency response header database query cache hit performance metrics 服务端计时 后端耗时 响应头性能 数据库查询耗时',
  'http-access-log-analyzer': 'access log parser apache nginx common combined status code response bytes web server 流量统计 访问日志 状态码 响应字节',
  'time-series-aggregator': 'resample time series downsample CSV time buckets aggregate sensor readings 时间序列重采样 监控采样汇总 按时间分组',
  'bounding-box-iou-calculator': 'IoU intersection over union Jaccard index detection box overlap image annotation xyxy 交并比 检测框重叠 标注框重叠 矩形重叠率',
  'vcard-generator': 'contact card digital business card address book import VCF RFC 6350 电子名片 联系人名片 通讯录导入 联系人文件',
  'gpx-track-statistics': 'GPS track distance hiking cycling Garmin total climb elevation gain loss cumulative ascent 徒步里程 GPS 轨迹长度 爬升统计 累计爬升 骑行',
  'robots-txt-tester': 'robots.txt tester robots validator robots exclusion protocol crawler access Googlebot crawl rules URL blocking RFC 9309 爬虫规则 抓取规则 搜索引擎抓取 抓取权限 爬虫协议 规则验证',
  'running-pace-calculator': 'running jogging marathon race finish time average speed even split pace chart minutes per mile split times 跑步 跑速 配速表 马拉松 每公里 分段用时 完赛时间',
  'paper-sheet-layout-calculator': 'paper imposition print yield labels stickers business cards cuts A4 pieces per sheet 纸张拼版 印刷拼版 每张纸排几个 标签排版 名片排版 裁切 张数',
  'graphql-formatter': 'GraphQL pretty print beautifier Schema Definition Language SDL query mutation subscription fragment GraphQL 美化 查询排版 模式定义 语法检查',
  'wkt-to-geojson': 'Well-Known Text EWKT PostGIS ST_AsText ST_AsEWKT geometry GIS GeoJSON WKT 转 GeoJSON 空间数据库 几何文本',
  'hex-file-viewer': 'hexdump hex dump hex viewer binary file byte offset magic bytes ASCII 十六进制查看 二进制文件 文件头 字节偏移 魔数',
  'markdown-link-extractor': 'markdown links extract URL inventory audit image src href GitHub flavored Markdown GFM reference links Markdown 链接提取 批量抽取 图片地址 引用链接 文档链接清单',
  'compound-interest-calculator': 'compound interest savings future value periodic deposits investment projection 复利增长 复利计算 定期追加 储蓄 利息',
  'git-patch-stats': 'git diff diffstat numstat unified patch added deleted lines rename code review Git 补丁统计 代码行数 增删行 文件变更',
  'bloom-filter-calculator': 'Bloom filter sizing probabilistic membership false positive rate hash functions bit array capacity 布隆过滤器 布隆筛选器 误判率 假阳性 位数组 哈希次数 去重',
  'uri-template-expander': 'RFC 6570 URI Template Level 4 URL template expansion expand variables explode prefix hypermedia URL 模板 URI 模板 URL 变量替换 URI 模板展开 RFC6570 百分号编码',
  'exponential-backoff-calculator': 'exponential retry delay schedule retry budget jitter full jitter equal jitter capped backoff 指数退避 重试间隔 重试计划 等待预算 抖动 最大延迟',
  'ab-test-sample-size-calculator': 'A/B test AB testing split test experiment sample size calculator statistical power minimum detectable effect MDE conversion rate A/B 测试 AB 实验 样本量 样本大小 最小可检测效应 转化率',
  'markup-margin-calculator': 'markup margin markup calculator gross margin calculator markup versus margin selling price cost plus pricing gross profit 加价率 毛利率 毛利计算 售价 成本定价 加价率与毛利率 毛利润',
  'confusion-matrix-calculator': 'confusion matrix binary classifier classification metrics precision recall sensitivity specificity true positive false positive TP FP FN TN F1 score balanced accuracy 二分类混淆矩阵 精确率 召回率 灵敏度 特异度 平衡准确率',
  'loan-amortization-calculator': 'loan amortization schedule fixed rate monthly payment repayment installment EMI mortgage principal interest 贷款月供 等额本息 还款计划 房贷 车贷 贷款利息 本金余额',
  'break-even-calculator': 'break even point sales volume fixed costs contribution margin cost volume profit CVP target profit 盈亏平衡 损益平衡 保本销量 边际贡献 目标利润 固定成本',
  'sla-availability-calculator': 'SLA SLO site reliability uptime downtime budget error budget outage monthly availability service level agreement 可用率 在线率 停机预算 服务等级协议 故障时间',
  'unit-price-comparator': 'unit cost grocery price per pound ounce kilogram litre liter item bulk multipack shopping price comparison 比价 多件装 每百克 每公斤 每升 每件 单价',
  'xml-sitemap-inspector': 'sitemap.xml sitemapindex urlset loc search indexing 站点地图 网站地图 网址检查',
  'rc-time-constant-calculator': 'RC time constant capacitor charging discharge transient resistor capacitance tau 电容充电 电容放电 时间常数 电阻 电容 储能',
  'dice-probability-calculator': 'dice odds tabletop RPG dice roll distribution 2d6 probability 骰子 掷骰 骰点 概率分布',
  'wav-file-inspector': 'WAV RIFF WAVE audio metadata sample rate bit depth channels duration PCM audio header inspector 音频 文件 采样率 位深 声道 时长',
  'wav-audio-trimmer': 'WAV audio cutter crop clip extract segment lossless sample accurate PCM WAVE WAV音频 裁剪 截取 剪切 无损',
  'coordinate-format-converter': 'GPS GIS DMS DD decimal degrees sexagesimal degrees minutes seconds latitude longitude coordinate notation 经纬度 坐标格式 度分秒 十进制度',
  'png-chunk-inspector': 'PNG metadata analyzer APNG IHDR IDAT IEND CRC-32 checksum chunk offset PNG 文件结构 块偏移 校验和',
  'png-dpi-editor': 'PNG print resolution PPI pixels per inch pixel density pHYs pixels per meter 300 dpi 600 dpi 打印分辨率 印刷分辨率 每英寸像素',
  'jsonl-schema-generator': 'infer record schema sample payload JSON Lines NDJSON JSONL draft-07 从样本推断模式 日志结构 批量样本',
  'smpte-timecode-converter': 'SMPTE timecode drop frame DF NDF NTSC video frame number index 29.97 59.94 30000/1001 60000/1001 时间码 丢帧 掉帧 帧索引 帧编号 剪辑',
  'css-flexbox-generator': 'CSS flex box layout playground justify-content align-items flex-wrap flex-basis 弹性盒子 弹性布局 对齐 换行',
  'css-unicode-range-generator': 'CSS unicode-range @font-face font subset font subsetting webfont code points wildcard 字体子集 网页字体 码点 通配符',
  'srt-to-webvtt': 'SRT VTT SubRip HTML5 track captions subtitles convert subtitles for web video 字幕格式 网页字幕 字幕转换',
  'css-grid-areas-generator': 'css grid template areas named areas visual layout grid area 网格布局 命名区域 区域模板',
  'spreadsheet-column-converter': 'Excel XFD A1 spreadsheet column letter column number column index range 表格列号 列字母 列标 列序号 列范围',
  'csv-splitter': 'CSV split by rows chunk batch upload CSV ZIP CSV 拆分 分批 分割 按行拆表',
  'csv-unpivot': 'CSV wide to long melt reshape columns to rows normalize denormalized spreadsheet 宽表转长表 逆透视 取消透视 列转行',
  'csv-column-profiler': 'CSV TSV data profiling quality column statistics missing values nulls duplicates frequency cardinality CSV 列分析 数据探查 缺失值 空值 重复值 频次',
  'csv-join': 'CSV TSV lookup VLOOKUP merge by key inner join left join full outer join 两表匹配 按键合并 表格关联',
  'csv-pivot-table': 'CSV TSV pivot crosstab cross tabulation contingency table group by summarize aggregation 数据透视表 交叉表 分组汇总',
  'css-transform-matrix': 'CSS affine transformation 2D transform translate scale rotate skew DOMMatrix transform order 仿射变换 矩阵 CSS 旋转 缩放 平移 倾斜 坐标',
  'html-entity-converter': 'HTML entities escape unescape encode decode amp lt gt quot apos numeric character references HTML 实体 编码 解码 转义 字符引用',
  'levenshtein-calculator': 'Levenshtein edit distance string similarity fuzzy spelling insert delete replace alignment 编辑距离 字符串相似度 拼写 插入 删除 替换 对齐',
  'hkdf-generator': 'HKDF RFC5869 RFC 5869 HMAC extract expand key derivation SHA256 SHA384 SHA512 input key material salt info 密钥派生 提取 扩展 上下文',
  'unicode-inspector': 'Unicode code point UTF8 UTF16 surrogate emoji invisible character inspector zero width ZWJ 码点 字符 检查 不可见 零宽 编码 unidades caracteres caractères Zeichen 文字 문자 символ رموز अक्षर',
  'ipv4-cidr-subtractor': 'IPv4 CIDR subtract exclude difference address range firewall allowlist network prefix set 网段 差集 排除 白名单 防火墙 子网',
  'content-type-parser': 'HTTP Content-Type MIME media type charset boundary structured suffix RFC 9110 application json multipart 媒体类型 内容类型 字符集 参数',
  'pbkdf2-generator': 'PBKDF2 RFC 8018 RFC 6070 password key derivation salt HMAC SHA256 SHA512 密钥派生 密码 盐 迭代',
  'data-url-parser': 'Data URL URI RFC 2397 MIME media type charset embedded resource Base64 percent encoding bytes 数据地址 内嵌资源 媒体类型 字节 百分号编码 解析',
  'email-header-decoder': 'MIME RFC 2047 email mail header subject encoded word Base64 Q charset UTF-8 ISO-8859-1 Windows-1252 Shift_JIS 邮件 邮件头 主题 乱码 字符集 解码 correo courriel E-Mail メール 이메일 بريد ईमेल',
  'hsts-analyzer': 'HTTP HSTS Strict-Transport-Security max-age includeSubDomains preload HTTPS security header 安全 响应头 传输安全 子域 预加载',
  'mailto-link-builder': 'mailto email link builder compose recipient subject body cc bcc HTML 邮件 邮箱 链接 收件人 抄送 密送 correo courriel E-Mail メール 이메일 بريد ईमेल',
  'retry-after-calculator': 'HTTP Retry-After retry delay seconds HTTP date 429 503 rate limit throttling backoff 重试 等待 限流 响应头 重试时间',
  'transfer-time-calculator': 'file transfer time download upload duration bandwidth throughput speed Mbps Gbps MB/s MiB/s efficiency 文件传输 耗时 下载 上传 带宽 速率 利用率',
  'crc-calculator': 'CRC CRC32 CRC-32 CRC32C CRC-32C Castagnoli ISO-HDLC IEEE checksum cyclic redundancy check hex file 校验和 循环冗余校验 文件 字节',
  'bitwise-calculator': 'bitwise AND OR XOR NOT shift left right arithmetic logical two complement bitmask bit mask integer binary hex 位运算 按位 与 或 异或 取反 移位 补码 掩码',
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
  'linear-regression-calculator': 'least squares OLS best fit line scatter plot slope intercept r squared residual trend 线性拟合 最小二乘 散点图 斜率 截距 决定系数 残差',
  'weighted-average-calculator': 'weighted mean average weights grade credits frequency sample group sizes 加权均值 学分 加权 权重 频数',
  'number-sequence-generator': 'integer range arithmetic progression zero padding sequential IDs line numbers 整数范围 等差数列 补零 连续编号',
  'pagination-calculator': 'pagination page count page size SQL limit offset REST API record range skip take 分页计算 总页数 分页偏移量 记录范围',
  'iban-validator': 'IBAN international bank account number MOD97 mod 97 ISO 13616 ISO 7064 check digits checksum banking 国际银行账号 校验位 银行 转账',
  'coordinate-distance-calculator': 'great circle distance haversine GPS latitude longitude coordinates spherical midpoint initial bearing nautical miles 经纬度 坐标 大圆距离 方位角 球面 中点 海里',
  'geohash-converter': 'geohash latitude longitude coordinates GPS GIS spatial grid bounding box bbox GeoJSON 经纬度 地理编码 坐标 网格 边界 地理哈希',
  'geojson-bbox-calculator': 'RFC 7946 GIS map extent map bounds spatial extent longitude latitude antimeridian 地图范围 经纬度范围 地理范围 跨日界线',
  'web-mercator-tile-calculator': 'slippy map EPSG:3857 tile coordinates XYZ TMS z/x/y OpenStreetMap map tiles 纬度 经度 切片 地图瓦片 墨卡托 瓦片行列号',
  'encoded-polyline-converter': 'Google encoded polyline algorithm polyline5 polyline6 route geometry GIS GPS path GeoJSON LineString OSRM 地图路线 轨迹 折线编解码',
  'gpx-to-geojson': 'GPS Exchange Format Garmin GPX XML to GeoJSON QGIS waypoint track segment route altitude GPS 交换格式 轨迹分段 航点 海拔 地图格式转换',
  'webp-animation-inspector': 'RIFF VP8 VP8L VP8X ANIM ANMF frame timing delay duration loop blend disposal 动画检查 帧时长 帧间隔 循环次数 画布 混合 清除',
  'png-to-ico': 'favicon.ico convert PNG Windows desktop icon multiple resolutions alpha transparent 图标转换 网站图标 多尺寸 透明',
  'image-palette-extractor': 'dominant colors design tokens CSS custom properties color picker swatches 配色 主色调 取色器 色卡',
  'time-zone-meeting-planner': 'meeting scheduler working hours overlap availability time zone timezone DST IANA 跨时区 会议 时间 重叠 空闲 夏令时 工作时段',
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
  'screen-pixel-density': 'ppi pixels per inch pixel pitch display density 每英寸像素 像素间距 屏幕ppi',
  'video-bitrate-calculator': 'video bitrate file size encoding export audio kbps mbps storage budget 视频码率 视频比特率 体积 容量 编码 导出',
  'csv-table-editor': 'tsv spreadsheet table 表格 去重 合并csv',
  'fixed-width-to-csv': 'fixed width flat file positional records legacy report text columns csv 定长文本 固定宽度 切列 旧系统 报表',
  'data-to-sql': 'insert mysql postgres sqlite sqlserver 导入数据',
  'chmod-calculator': 'linux permissions rwx 755 644 权限',
  'stream-debugger': 'websocket sse events streaming 流式 接口调试',
}
export function matchesTool(
  tool: Tool,
  query: string,
  translate: (key: string) => string,
) {
  return searchTools([tool], query, translate).length > 0
}

const commonQueries = new Map([
  ['json', ['json-formatter', 'json-schema-validator', 'json-to-yaml']],
  ['dns', ['dns-lookup', 'reverse-dns-converter']],
  ['timestamp', ['time-converter']],
  ['时间戳', ['time-converter']],
  ['image', ['image-compressor', 'aspect-ratio-calculator']],
  ['图片', ['image-compressor', 'aspect-ratio-calculator']],
])

const searchPhrases: Record<string, string[]> = {
  'jsonl-schema-generator': ['NDJSON to JSON Schema', 'JSON Lines 转 Schema'],
  'json-formatter': ['美化 JSON', 'JSON 美化', '格式化 JSON', 'JSON 格式化', 'format JSON', 'pretty print JSON'],
  'json-to-yaml': ['JSON 转 YAML', 'JSON 转成 YAML', 'convert JSON to YAML'],
  'time-converter': ['时间戳转日期', '日期转时间戳', 'timestamp to date', 'date to timestamp'],
  'dns-lookup': ['查域名解析', '域名解析查询', 'look up DNS records'],
}

function normalizeSearch(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/[-_\p{Z}\s]+/gu, ' ').trim()
}

export function searchTools(
  candidates: Tool[],
  query: string,
  translate: (key: string) => string,
  favorites: readonly string[] = [],
  recent: readonly string[] = [],
) {
  const term = normalizeSearch(query)
  if (!term) return candidates
  const slug = query.trim().toLowerCase()
  if (slug.includes('-') && toolsById.has(slug)) {
    return candidates.filter(tool => tool.id === slug)
  }

  const words = term.split(' ')
  const common = commonQueries.get(term) ?? []
  const saved = new Set(favorites)
  const opened = new Set(recent)
  const matches: { tool: Tool; relevance: number; preference: number }[] = []
  for (const tool of candidates) {
    const name = normalizeSearch(translate(tool.nameKey))
    const id = normalizeSearch(tool.id)
    const names = [name, id, ...(searchPhrases[tool.id] ?? []).map(normalizeSearch)]
    const alias = normalizeSearch(aliases[tool.id] ?? '')
    const description = normalizeSearch(translate(tool.descriptionKey))
    const includesWords = (value: string) => words.every(word => value.includes(word))
    const commonPosition = common.indexOf(tool.id)
    let relevance: number
    if (names.includes(term)) relevance = 100
    else if (commonPosition >= 0) relevance = 90 - commonPosition
    else if (names.some(value => value.startsWith(term))) relevance = 80
    else if (names.some(includesWords)) relevance = 70
    else if (includesWords(alias)) relevance = 60
    else if (includesWords(`${names.join(' ')} ${alias} ${description}`)) relevance = 50
    else continue
    const preference = Number(saved.has(tool.id)) * 2 + Number(opened.has(tool.id))
    matches.push({ tool, relevance, preference })
  }
  return matches
    .sort((left, right) => right.relevance - left.relevance || right.preference - left.preference)
    .map(({ tool }) => tool)
}

const toolsById = new Map(allTools.map(tool => [tool.id, tool]))

export function visibleToolsForIds(ids: readonly string[]) {
  return ids.flatMap(id => {
    const tool = toolsById.get(id)
    return tool ? [tool] : []
  })
}

export const recommendedToolIds = [
  'json-formatter', 'time-converter', 'regex-tester',
  'dns-lookup', 'url-encoder-decoder', 'image-compressor',
]
const workflows = [
  ['http-accept-negotiator', 'content-type-parser', 'accept-language-analyzer', 'http-header-parser'],
  ['source-map-lookup', 'json-formatter', 'junit-report-viewer'],
  ['junit-report-viewer', 'xml-formatter', 'xpath-tester', 'pairwise-test-generator'],
  ['fiscal-year-calculator', 'date-duration-calculator', 'iso-week-calculator', 'iso-duration-converter'],
  ['json-redactor', 'json-formatter', 'json-pointer', 'json-patch', 'json-duplicate-keys'],
  ['line-ending-converter', 'text-diff', 'unicode-inspector', 'hex-file-viewer', 'unified-diff-applier'],
  ['feed-inspector', 'xml-formatter', 'xpath-tester', 'xml-sitemap-inspector'],
  ['critical-path-calculator', 'dependency-sorter', 'date-duration-calculator', 'timesheet-calculator'],
  ['histogram-generator', 'descriptive-statistics', 'time-series-aggregator', 'csv-table-editor'],
  ['xpath-tester', 'xml-formatter', 'xml-to-json', 'xml-sitemap-inspector', 'jsonpath-query'],
  ['html-table-to-csv', 'csv-table-editor', 'csv-to-json', 'css-selector-tester'],
  ['html-heading-outline', 'css-selector-tester', 'markdown-toc-generator', 'html-table-to-csv'],
  ['css-selector-tester', 'css-formatter', 'css-grid-areas-generator', 'css-flexbox-generator'],
  ['svg-path-length-calculator', 'svg-viewbox-calculator', 'css-transform-matrix'],
  ['proportion-confidence-interval-calculator', 'ab-test-sample-size-calculator', 'descriptive-statistics', 'confusion-matrix-calculator'],
  ['robots-txt-tester', 'xml-sitemap-inspector', 'url-query-inspector', 'url-parser'],
  ['xml-sitemap-inspector', 'xml-formatter', 'url-parser'],
  ['rc-time-constant-calculator', 'voltage-divider-calculator', 'resistor-color-code-calculator'],
  ['jsonl-schema-generator', 'json-schema-validator', 'json-formatter', 'json-to-types'],
  ['css-unicode-range-generator', 'unicode-inspector', 'unicode-normalizer', 'css-formatter'],
  ['srt-to-webvtt', 'srt-time-shifter', 'video-bitrate-calculator'],
  ['css-grid-areas-generator', 'css-flexbox-generator', 'css-formatter', 'css-transform-matrix', 'css-clamp-generator'],
  ['levenshtein-calculator', 'text-diff', 'unicode-inspector', 'unicode-normalizer', 'text-batch-processor'],
  ['unicode-inspector', 'unicode-normalizer', 'hex-encoder-decoder', 'string-escape', 'text-diff'],
  ['ipv4-cidr-subtractor', 'ipv4-cidr-aggregator', 'subnet-calculator', 'ipv6-subnet-calculator', 'firewall-cheatsheet'],
  ['content-type-parser', 'http-header-parser', 'content-disposition-parser', 'data-url-parser', 'curl-converter'],
  ['hkdf-generator', 'pbkdf2-generator', 'hmac-generator', 'hex-encoder-decoder', 'aes-encrypt-decrypt'],
  ['pbkdf2-generator', 'hmac-generator', 'password-generator', 'aes-encrypt-decrypt', 'hex-encoder-decoder'],
  ['data-url-parser', 'base64-file-converter', 'base64-encoder-decoder', 'hex-encoder-decoder', 'url-encoder-decoder'],
  ['email-header-decoder', 'quoted-printable', 'base64-encoder-decoder', 'hex-encoder-decoder', 'unicode-normalizer'],
  ['hsts-analyzer', 'http-header-parser', 'tls-checker', 'nginx-certificate-generator', 'nginx-cheatsheet'],
  ['mailto-link-builder', 'url-parser', 'url-encoder-decoder', 'idn-converter', 'string-escape'],
  ['exponential-backoff-calculator', 'retry-after-calculator', 'http-header-parser', 'sla-availability-calculator'],
  ['token-bucket-simulator', 'exponential-backoff-calculator', 'retry-after-calculator', 'http-access-log-analyzer'],
  ['cors-response-checker', 'http-header-parser', 'content-type-parser', 'curl-converter'],
  ['retry-after-calculator', 'http-header-parser', 'curl-converter', 'time-converter', 'cache-control-analyzer'],
  ['transfer-time-calculator', 'number-base-converter', 'file-hash', 'image-compressor'],
  ['bandwidth-delay-product-calculator', 'transfer-time-calculator', 'har-analyzer'],
  ['crc-calculator', 'file-hash', 'hex-encoder-decoder', 'sri-generator'],
  ['bitwise-calculator', 'number-base-converter', 'floating-point-converter', 'binary-encoder-decoder'],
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
  ['coordinate-format-converter', 'coordinate-distance-calculator', 'geohash-converter', 'csv-table-editor'],
  ['geohash-converter', 'json-formatter', 'csv-table-editor', 'number-base-converter'],
  ['geojson-bbox-calculator', 'coordinate-format-converter', 'coordinate-distance-calculator', 'geohash-converter', 'json-formatter', 'json-visualizer', 'jsonpath-query'],
  ['web-mercator-tile-calculator', 'geojson-bbox-calculator', 'coordinate-format-converter', 'geohash-converter'],
  ['encoded-polyline-converter', 'geojson-bbox-calculator', 'coordinate-format-converter', 'coordinate-distance-calculator'],
  ['gpx-to-geojson', 'gpx-track-statistics', 'geojson-bbox-calculator', 'encoded-polyline-converter', 'coordinate-format-converter'],
  ['wkt-to-geojson', 'geojson-bbox-calculator', 'coordinate-format-converter', 'gpx-to-geojson'],
  ['webp-animation-inspector', 'image-compressor', 'png-chunk-inspector', 'png-dpi-editor', 'png-sprite-sheet-generator'],
  ['png-pixel-diff', 'png-chunk-inspector', 'bounding-box-iou-calculator', 'image-compressor'],
  ['image-palette-extractor', 'color-converter', 'color-contrast-checker', 'css-gradient-generator'],
  ['mac-address-converter', 'ipv6-subnet-calculator', 'subnet-calculator', 'number-base-converter'],
  ['roman-numeral-converter', 'number-base-converter', 'isbn-converter'],
  ['morse-code-translator', 'binary-encoder-decoder', 'base32-encoder-decoder', 'text-batch-processor'],
  ['http-range-parser', 'http-header-parser', 'content-disposition-parser', 'curl-converter'],
  ['isbn-converter', 'luhn-checker', 'csv-table-editor', 'text-set-operations'],
  ['content-disposition-parser', 'http-header-parser', 'curl-converter', 'url-encoder-decoder', 'quoted-printable'],
  ['iso-duration-converter', 'time-converter', 'date-duration-calculator', 'iso-week-calculator', 'cron-expression-parser'],
  ['dice-probability-calculator', 'combinations-permutations', 'fraction-calculator', 'descriptive-statistics', 'weighted-average-calculator', 'csv-table-editor', 'number-sequence-generator'],
  ['cache-control-analyzer', 'http-header-parser', 'curl-converter', 'nginx-cheatsheet'],
  ['descriptive-statistics', 'csv-table-editor', 'text-batch-processor', 'number-base-converter'],
  ['linear-regression-calculator', 'descriptive-statistics', 'weighted-average-calculator', 'csv-table-editor'],
  ['weighted-average-calculator', 'descriptive-statistics', 'csv-pivot-table', 'fraction-calculator'],
  ['number-sequence-generator', 'spreadsheet-column-converter', 'json-generator', 'sql-in-list-builder'],
  ['pagination-calculator', 'http-link-parser', 'url-query-inspector', 'sql-formatter'],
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
  ['screen-pixel-density', 'aspect-ratio-calculator', 'image-compressor'],
  ['video-bitrate-calculator', 'smpte-timecode-converter', 'transfer-time-calculator', 'aspect-ratio-calculator', 'srt-time-shifter'],
  ['wav-file-inspector', 'wav-audio-trimmer', 'video-bitrate-calculator', 'png-chunk-inspector', 'smpte-timecode-converter', 'file-hash', 'transfer-time-calculator', 'base64-file-converter'],
  [
    'chmod-calculator',
    'linux-log-helper',
    'firewall-cheatsheet',
    'docker-cheatsheet',
    'nginx-cheatsheet',
  ],
  ['cron-expression-parser', 'time-converter', 'date-duration-calculator', 'iso-week-calculator'],
  ['csv-column-profiler', 'csv-table-editor', 'csv-pivot-table', 'descriptive-statistics'],
  ['spreadsheet-column-converter', 'csv-table-editor', 'csv-join', 'csv-pivot-table', 'csv-unpivot', 'csv-splitter', 'csv-to-json', 'json-to-csv', 'data-to-sql'],
  ['unit-price-comparator', 'weighted-average-calculator', 'fraction-calculator', 'descriptive-statistics', 'csv-table-editor', 'csv-column-profiler', 'csv-pivot-table'],
  ['sla-availability-calculator', 'date-duration-calculator', 'iso-duration-converter', 'time-converter', 'linux-log-helper'],
  ['break-even-calculator', 'unit-price-comparator', 'weighted-average-calculator', 'csv-table-editor'],
  ['loan-amortization-calculator', 'break-even-calculator', 'csv-table-editor'],
  ['confusion-matrix-calculator', 'csv-pivot-table', 'csv-join', 'csv-column-profiler', 'csv-table-editor', 'descriptive-statistics', 'linear-regression-calculator'],
  ['ab-test-sample-size-calculator', 'descriptive-statistics', 'csv-pivot-table', 'csv-column-profiler'],
  ['markup-margin-calculator', 'break-even-calculator', 'unit-price-comparator', 'loan-amortization-calculator', 'sla-availability-calculator'],
  ['uri-template-expander', 'url-query-inspector', 'url-parser', 'url-encoder-decoder', 'http-link-parser'],
  ['bloom-filter-calculator', 'descriptive-statistics', 'bitwise-calculator', 'file-hash'],
  ['git-patch-stats', 'unified-diff-applier', 'git-cheatsheet', 'text-diff'],
  ['compound-interest-calculator', 'loan-amortization-calculator', 'markup-margin-calculator'],
  ['markdown-link-extractor', 'markdown-preview', 'xml-sitemap-inspector', 'url-parser'],
  ['time-series-aggregator', 'csv-table-editor', 'csv-column-profiler', 'descriptive-statistics', 'linear-regression-calculator', 'time-converter', 'csv-pivot-table'],
  ['server-timing-analyzer', 'http-header-parser', 'har-analyzer', 'cache-control-analyzer'],
  ['http-access-log-analyzer', 'linux-log-helper', 'nginx-cheatsheet', 'har-analyzer'],
  ['fixed-width-to-csv', 'csv-table-editor', 'csv-column-profiler', 'csv-to-json'],
  ['pairwise-test-generator', 'combinations-permutations', 'json-generator', 'json-to-csv'],
  ['resistor-network-calculator', 'resistor-color-code-calculator', 'voltage-divider-calculator', 'rc-time-constant-calculator'],
  ['electricity-cost-calculator', 'unit-price-comparator', 'date-duration-calculator'],
  ['timesheet-calculator', 'date-duration-calculator', 'csv-table-editor'],
  ['proportional-allocation-calculator', 'weighted-average-calculator', 'fraction-calculator', 'json-to-csv'],
  ['polygon-area-calculator', 'bounding-box-iou-calculator', 'geojson-bbox-calculator', 'coordinate-distance-calculator', 'wkt-to-geojson', 'svg-viewbox-calculator', 'coordinate-format-converter'],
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

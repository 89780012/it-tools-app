# IT Tools Collection

A multilingual online toolbox for developers. The application uses **React 19 + Vite + TypeScript + Tailwind CSS 4 + shadcn/ui** on the frontend and a standalone **Go 1.25+** API server.

The catalog contains **139 registered tools in 12 categories** (138 visible; the unconfigured translation entry remains hidden), with 12 languages throughout. The catalog covers regex testing, JWT inspection, text diff/batch processing, JSON-to-TypeScript/Go, SQL formatting, JSONPath/Schema, URL editing, YAML/XML formatting, IPv4 subnets, integer/byte conversions, PEM certificates, free Nginx certificate setup, Markdown tables, CSS formatting, WCAG contrast and local image compression. Time conversion, HTTP debugging and seeded mock data have expanded controls. Favorites and recent tool history persist locally without retaining tool input.

The [POSIX Path Resolver](docs/continuous-000139.md) at `/tools/posix-path-resolver` (Chinese: `/zh/tools/posix-path-resolver`) resolves one path per line against an absolute base directory locally. It normalizes repeated slashes and dot segments, computes relative paths, preserves order, duplicates, spaces, case and Unicode, and exports absolute/relative text lists and JSON with copy/download. Includes example, clear, field-linked errors and 12 languages. Limits: 4096 UTF-16 units for the base and each path, 20000 total input units and 100 physical lines including blanks. Empty lines are skipped; CRLF separates lines. Leading double slashes collapse to one, trailing slashes are removed except at root, and parent traversal stops at root. Backslashes and shell symbols are literal. No filesystem access, existence checks, symlink resolution, shell expansion or sandbox containment verification. Inputs are not saved.

The [HTTP Cookie Request Header Parser](docs/continuous-000138.md) at `/tools/cookie-parser` (Chinese: `/zh/tools/cookie-parser`) parses request cookies locally, preserving order, case-sensitive duplicate names, empty values and quoting. Inspect a bounded table and copy/download a normalized request header or an ordered JSON array with `name`, `value`, `quoted` fields. Includes example, clear, field-linked errors and 12 languages. Limits: ASCII only, 16,384 input characters and 100 pairs. ASCII spaces/tabs around the header and each pair are normalized; whitespace inside names/values, empty members, line breaks, commas and backslash escapes are rejected. Values follow RFC 6265 cookie-octet; additional equals signs remain literal. Percent sequences and plus signs are not decoded. No Set-Cookie response parsing or attribute inference, browser cookie access, network requests or input persistence. Exports may contain session credentials.

The [HTTP Basic Auth Encoder/Decoder](docs/continuous-000137.md) at `/tools/basic-auth-converter` (Chinese: `/zh/tools/basic-auth-converter`) builds Authorization request headers and decodes UTF-8 credentials locally. Includes both modes, example, clear, field-linked errors, and copy/download for the header and a localized credential report. Empty fields, spaces, case and normalization are preserved. Username colons, C0 controls, DEL and unpaired surrogates are rejected; password colons are preserved. Decoding requires canonical standard Base64 with padding, strict UTF-8 and a colon separator; accepts a Basic value or a full Authorization header. Limits: 4096 UTF-16 units per credential field and 40000 header characters. UTF-8 only, no NFC normalization or legacy encoding option. Basic is reversible and outputs expose credentials; nothing is sent or verified. No challenge generation or server connection.

The [Levenshtein Edit Distance Calculator](docs/continuous-000136.md) at `/tools/levenshtein-calculator` (Chinese: `/zh/tools/levenshtein-calculator`) compares short texts locally using unit-cost insertion, deletion and replacement over Unicode code points. It shows the exact distance, a length-normalized similarity percentage and one optimal character alignment, with example, clear, field-linked errors and a copyable/downloadable localized report. Limits: 256 code points per text; empty texts are valid and two empty texts have 100% similarity. Case, whitespace and Unicode normalization are preserved; textarea line endings become LF. Unpaired UTF-16 surrogates are rejected. Emoji sequences and combining characters can span several code points; transpositions have no special operation. Similarity does not measure meaning. Reports contain both input texts.

The [HKDF Key Derivation tool](docs/continuous-000135.md) at `/tools/hkdf-generator` (Chinese: `/zh/tools/hkdf-generator`) derives keys locally with RFC 5869 extract-and-expand using Web Crypto and HMAC-SHA-256/384/512. Choose UTF-8 or hexadecimal encoding for IKM, salt and context; copy/download hex, Base64 and a localized report. Includes RFC test vector, clear and field-linked errors. Limits: 10000 UTF-16 units per data field, 1024 encoded bytes for context and 1–1024 output bytes. Empty inputs are valid, with empty salt following the RFC default. Text preserves whitespace and normalization; textarea line endings become LF, and lone surrogates are rejected. Hex accepts ASCII spaces, tabs, CR and LF without prefixes. Reports exclude input contents but include derived keys. Requires HTTPS or localhost. HKDF is for existing key material, not password stretching or encryption; it does not accept a precomputed PRK.

The [IPv4 CIDR Subtractor](docs/continuous-000133.md) at `/tools/ipv4-cidr-subtractor` (Chinese: `/zh/tools/ipv4-cidr-subtractor`) subtracts addresses and CIDR blocks from IPv4 network sets locally. It exports a sorted, minimal remaining CIDR list and a localized report with exact base, removed and remaining address counts. Includes example, clear, field-linked errors and copy/download, including an empty file when no addresses remain. Limits: 20,000 UTF-16 units and 256 physical lines per field, including blanks. Host bits normalize to network addresses; bare IPs mean /32. Duplicate and overlapping ranges count once, and exclusions outside the base are ignored. Counts include network and broadcast addresses. No IPv6, hyphen ranges, comments or dotted masks; no firewall rules are changed.

The [HTTP Content-Type Parser](docs/continuous-000132.md) at `/tools/content-type-parser` (Chinese: `/zh/tools/content-type-parser`) parses a media type or a complete Content-Type header line locally. Inspect type/subtype, a syntactic structured suffix and decoded parameters; copy or download a normalized value and localized report. Includes example, clear and field-linked errors. Supports HTTP tokens, quoted strings, escapes and empty semicolon members. Type/subtype and parameter names are lowercased; parameter values and order are preserved. Duplicate names are rejected ignoring case. Limits: ASCII only, 8192 characters and 50 parameters. Spaces around `/` or `=` and wildcards are rejected. Checks syntax only: no registry, charset, multipart boundary or body validation, default charset inference or extended-parameter percent decoding.

The [PBKDF2 Key Derivation tool](docs/continuous-000131.md) at `/tools/pbkdf2-generator` (Chinese: `/zh/tools/pbkdf2-generator`) derives keys locally with Web Crypto using HMAC-SHA-1/256/384/512. Supports UTF-8 passwords, text or hexadecimal salt, a cryptographically random 16-byte salt, configurable iterations and byte length, hex/Base64 outputs and a localized report with copy/download, example, clear and field-linked errors. Passwords are excluded from reports. Limits: 10000 UTF-16 units per password/salt field, 1–1000000 iterations and 1–64 derived bytes. Empty passwords and salts are accepted for test vectors. Text is not trimmed or Unicode-normalized; lone surrogates are rejected, and salt textarea line endings become LF. Requires HTTPS or localhost. Example/default parameters are for interoperability testing, not password storage recommendations; no encryption or password database record format is provided.

The [Data URL Inspector](docs/continuous-000130.md) at `/tools/data-url-parser` (Chinese: `/zh/tools/data-url-parser`) inspects embedded resource URLs locally, with media type, explicit parameters, default charset, payload encoding and byte count. Provides UTF-8 interpretation, hex, Base64, a localized report, copy/download, exact binary export, example, clear and field-linked errors. Limits: 200,000 UTF-16 input units, 2,048 metadata characters and 50 unique parameters. Percent decoding preserves bytes and literal plus signs; Base64 requires canonical standard padding and zero pad bits. Empty payloads are valid. Uses a strict RFC 2397 URL profile, rejecting raw whitespace, fragments and non-URL characters. Parameter values must decode to nonempty printable ASCII; MIME quoted strings are not interpreted. Text always uses UTF-8 independently of declared charset; invalid UTF-8 remains available as bytes. Does not render content, fetch URLs, or verify media type/file safety. Original bytes download as `data-url-payload.bin`.

The [Email Header Decoder](docs/continuous-000129.md) at `/tools/email-header-decoder` (Chinese: `/zh/tools/email-header-decoder`) decodes RFC 2047 Base64 and Q encoded words locally, preserving ordinary text and removing whitespace between adjacent encoded words. Includes folded-line handling, examples, clear, field-linked errors, copy and downloads for decoded text and a localized per-word charset/byte report. Limits: 20,000 UTF-16 input units, 100 encoded words and 75 ASCII characters per word. Browser TextDecoder charset mappings apply, with strict US-ASCII handling; unsupported charsets and malformed data are rejected without partial output. It does not parse full messages or address grammar, authenticate senders, render HTML or sanitize text for outgoing headers. MIME body quoted-printable remains a separate tool.

The [HSTS Header Analyzer](docs/continuous-000128.md) at `/tools/hsts-analyzer` (Chinese: `/zh/tools/hsts-analyzer`) checks a Strict-Transport-Security value locally, showing exact max-age seconds and duration, includeSubDomains, extension names and the three preload header conditions. Includes example, clear, field-linked errors, copy and downloads for a normalized value and localized report. Supports quoted values, escapes and empty semicolon members; duplicate directive names invalidate the policy. Limits: ASCII only, 8192 UTF-16 units, 50 nonempty directives and 100 max-age digits. Preload checks cover the header only; no server, certificate, redirect, browser state or preload-list lookup is performed. Browser duration caps and inherited/preloaded policies still apply.

The [Mailto Link Builder](docs/continuous-000127.md) at `/tools/mailto-link-builder` (Chinese: `/zh/tools/mailto-link-builder`) builds mailto URLs and escaped HTML links locally from To, CC, BCC, subject and body. It preserves recipient order and duplicates, normalizes domain case and body CRLF, and encodes Unicode and reserved characters. Includes example, clear, field-linked errors, copy and downloads for both outputs. Limits: 100 recipients total, 4,000 UTF-16 units per address field, 1,000 for subject and 20,000 for body. Only bare ASCII dot-atom addresses with DNS hostnames are supported; no display names, quoted local parts, domain literals or attachments. All link content, including BCC, is visible to readers. No mail is sent or address existence checked; mail client compatibility and URL length limits vary.

The [HTTP Retry-After Calculator](docs/continuous-000126.md) at `/tools/retry-after-calculator` (Chinese: `/zh/tools/retry-after-calculator`) calculates a retry time from nonnegative whole seconds or an IMF-fixdate and a fixed UTC response receipt time. It shows the header target, effective retry time, exact milliseconds and whole wait seconds rounded up, with example, current UTC time, clear, localized errors, copy and report download. Past dates produce zero wait. Each field accepts up to 200 UTF-16 units. Reference years: 0001–9999; HTTP date years: 1601–9999 with matching English weekday and GMT. Obsolete date forms, leap seconds and multiple values are not supported. No requests or retries are performed, and clock skew is not corrected.

The [File Transfer Time Calculator](docs/continuous-000125.md) at `/tools/transfer-time-calculator` (Chinese: `/zh/tools/transfer-time-calculator`) estimates download or upload duration from data size, link speed and assumed effective utilization. It distinguishes SI/IEC sizes and bit/byte rates, uses exact BigInt rational arithmetic, and shows exact seconds as a reduced fraction, decimal seconds, effective throughput and a duration rounded up to milliseconds. Includes example, clear, localized errors, copy and report download. Each field allows 200 UTF-16 units, 60 digits total and 30 fractional digits. Size may be zero; speed must be positive and utilization must be greater than 0 and at most 100%. This is a constant-speed estimate, with no network test or file transfer.

The [CRC Checksum Calculator](docs/continuous-000124.md) at `/tools/crc-calculator` (Chinese: `/zh/tools/crc-calculator`) calculates CRC-32 (ISO-HDLC) and CRC-32C (Castagnoli) locally from UTF-8 text, hexadecimal bytes or a file. Inspect uppercase padded hex, unsigned decimal and big/little-endian checksum bytes, then copy or download either checksum or a localized report. Includes the standard `123456789` example, clear and field-linked errors. Empty input is valid and returns zero. Limits: 200,000 UTF-16 units for text, 600,000 characters for hex and 10 MiB for files. Textarea line endings become LF; file bytes retain BOMs and original line endings. Hex accepts ASCII whitespace but no prefixes or separators. CRC detects accidental corruption and does not authenticate data.

The [Bitwise Calculator](docs/continuous-000123.md) at `/tools/bitwise-calculator` (Chinese: `/zh/tools/bitwise-calculator`) performs exact fixed-width AND, OR, XOR, NOT, left shift, logical right shift and arithmetic right shift locally with BigInt. Choose 8/16/32/64 bits and enter decimal, 0x hexadecimal or 0b binary integers; inspect signed/unsigned decimal, padded hex and binary results, then copy or download a result or localized report. Includes example, clear and errors linked to the relevant field. Negative input is decimal only and uses two’s complement; input overflow is rejected while results wrap to the chosen width. Shift counts are decimal from 0 through the word size inclusive, without modulo reduction. Limit: 200 UTF-16 units per field.

The [IDN Domain Converter](docs/continuous-000122.md) at `/tools/idn-converter` (Chinese: `/zh/tools/idn-converter`) converts Unicode and Punycode domain names locally using browser UTS #46 nontransitional IDNA mapping and RFC 3492 decoding. Inspect ASCII/Unicode forms, per-label byte lengths and the optional root dot, then copy or download either domain or a full report. Includes example, clear and localized errors. Limits: 4096 UTF-16 input units, 63 ASCII bytes per label and 253 bytes per domain excluding the optional root dot. Accepts domain names only, including single labels; URLs, IPs and wildcards are rejected. Browser URL host rules apply, so numeric final labels may be rejected as IP syntax. No DNS, registration or safety check is performed.

The [SQL IN List Builder](docs/continuous-000121.md) at `/tools/sql-in-list-builder` (Chinese: `/zh/tools/sql-in-list-builder`) turns one value per line into an `IN (...)` query fragment locally. Supports PostgreSQL, MySQL, SQLite and SQL Server text literals, unquoted decimal numbers without JavaScript rounding, optional trimming, empty-value skipping and exact-text deduplication. Includes examples, clear, copy and SQL download. Limits: 10,000 physical lines including blanks and 200,000 UTF-16 units. It does not parse CSV or execute queries; database numeric ranges, collations and query limits still apply. Application queries should use bound parameters.

The [SRI Generator & Checker](docs/continuous-000120.md) at `/tools/sri-generator` (Chinese: `/zh/tools/sri-generator`) generates SHA-256/384/512 subresource integrity metadata from UTF-8 text or exact local file bytes, and verifies optional metadata using its strongest supplied algorithm. Includes example, clear, copy and text download. Files are limited to 10 MiB; text to 1,000,000 UTF-16 units. Verification accepts up to 100 canonical padded standard Base64 tokens and 8192 UTF-16 units; unsupported algorithms, options and HTML are rejected. No remote URLs are fetched. Textarea line endings normalize to LF; use a file for exact bytes. A match does not authenticate the publisher or test live CORS behavior.

The [IEEE 754 Floating Point Converter](docs/continuous-000119.md) at `/tools/floating-point-converter` (Chinese: `/zh/tools/floating-point-converter`) converts decimal values and 32/64-bit hexadecimal or binary words locally, showing the sign, stored/unbiased exponent, fraction, binary significand and normal/subnormal/special classification. Includes examples for each format and precision, clear, a localized report, copy and text download. Words are most significant byte/bit first; decoding preserves NaN payloads and signed zero. Decimal input uses JavaScript binary64 parsing followed by binary32 rounding when selected; the displayed decimal is a round-trip representation rather than an exact decimal expansion. Limit: 200 UTF-16 units.

The [UUID Inspector](docs/continuous-000118.md) at `/tools/uuid-inspector` (Chinese: `/zh/tools/uuid-inspector`) normalizes UUID/GUID text, identifies Nil/Max, variant and version bits, and extracts RFC v1/v6/v7 timestamps locally. V1/v6 retain exact 100 ns UTC precision, clock sequences and node identifiers; Unix milliseconds round down. Supports canonical, compact, braced canonical and UUID URN forms, with example, clear and a localized copyable/downloadable report. Limit: 200 UTF-16 units. Structure does not prove uniqueness, randomness or authenticity; a node need not be a MAC address. No v2 field decoding, Windows GUID binary byte order or v7 submillisecond decoding.

The [Dependency Order Sorter](docs/continuous-000117.md) at `/tools/dependency-sorter` (Chinese: `/zh/tools/dependency-sorter`) sorts a JSON map of tasks to prerequisite-name arrays locally. It shows a deterministic execution order, parallel layers or one concrete prerequisite cycle, with example, clear, JSON copy and download controls. Every referenced task must be declared; repeated prerequisites count once. Limits: 1–200 tasks, 2000 references before deduplication, 100 UTF-16 units per name and 50000 in the input. Duplicate JSON keys are rejected. Layers ignore task duration and resource conflicts; no tasks are executed, and cyclic graphs do not export partial schedules.

The [Boolean Expression Truth Table Generator](docs/continuous-000116.md) at `/tools/truth-table-generator` (Chinese: `/zh/tools/truth-table-generator`) evaluates Boolean expressions locally without executing code. Supports NOT, AND, XOR, OR, implication, equivalence, parentheses and constants; view every assignment, satisfying counts and tautology/contradiction/contingency classification. Includes example, clear, CSV copy and download. Limits: 6 case-sensitive ASCII variables (64 rows), 1000 UTF-16 units, 256 tokens and 32 recursive parsing levels. See the page for operator precedence; implication associates right to left.

The [HTTP ETag Conditional Request Checker](docs/continuous-000115.md) at `/tools/etag-checker` (Chinese: `/zh/tools/etag-checker`) evaluates an isolated If-Match or If-None-Match condition locally. Compare strong/weak entity tags, lists with quoted commas and wildcard resource existence; inspect continue, 304 or 412 outcomes for GET, HEAD and other methods. Includes example, clear, copy and JSON download. Limits: 100 tags, 512 characters per tag and 8192 UTF-16 units per field; empty list members are rejected. Existing-resource mode requires a current ETag. Other preconditions, authorization and the complete server response are outside this tool’s scope.

The [Chinese Remainder Theorem Calculator](docs/continuous-000114.md) at `/tools/chinese-remainder-calculator` (Chinese: `/zh/tools/chinese-remainder-calculator`) solves simultaneous integer congruences locally with exact BigInt arithmetic. It supports compatible noncoprime moduli, shows the least nonnegative solution and LCM period, checks every congruence, and explains conflicts. Includes example, clear, copy and JSON download. Enter one remainder/modulus pair per line, separated by a comma, space or tab. Limits: 20 equations, 100 ASCII decimal digits per integer and 8192 UTF-16 input units. Moduli must be at least 2; negative remainders are accepted. Expressions and other equation formats are not supported.

The [Accept-Language Analyzer](docs/continuous-000113.md) at `/tools/accept-language-analyzer` (Chinese: `/zh/tools/accept-language-analyzer`) validates HTTP language ranges and q weights locally, sorts preferences by descending weight while preserving ties and duplicates, and exports a normalized header with a copyable/downloadable JSON report. Includes example, clear and localized errors. Limits: one line, 8,192 UTF-16 units and 100 non-empty comma-separated entries. It checks RFC 4647 basic range syntax and RFC 9110 q values, not registered BCP 47 tags or server language negotiation.

The [Modular Inverse Calculator](docs/continuous-000112.md) at `/tools/modular-inverse-calculator` (Chinese: `/zh/tools/modular-inverse-calculator`) calculates an exact modular multiplicative inverse with BigInt and the extended Euclidean algorithm. View the normalized residue, gcd, Bézout coefficients and identity, and verify the inverse; load an example, clear, copy or download a report. Noncoprime inputs show why no inverse exists. Each field accepts at most 200 ASCII decimal digits and 500 UTF-16 units including whitespace; a may be negative and the modulus must be at least 2. Decimals, scientific notation, hexadecimal and expressions are rejected.

The [Fraction Calculator](docs/continuous-000111.md) at `/tools/fraction-calculator` (Chinese: `/zh/tools/fraction-calculator`) adds, subtracts, multiplies and divides fractions and finite decimals locally using exact BigInt arithmetic. View reduced fractions, signed mixed numbers and decimal expansions, with recurring digits in parentheses; load an example, clear, copy or download a report. Limits: 500 UTF-16 units per field, 200 digits per numerator/denominator or complete decimal, and 100 decimal expansion digits before truncation without rounding. The fraction remains exact. Input uses ASCII digits and a decimal point; mixed numbers, scientific notation and expressions are not accepted.

The [Descriptive Statistics Calculator](docs/continuous-000110.md) at `/tools/descriptive-statistics` (Chinese: `/zh/tools/descriptive-statistics`) calculates count, sum, mean, median, R7 quartiles, population/sample variance and standard deviation, range, IQR and Tukey outlier counts locally. Paste decimal or scientific-notation numbers separated by whitespace, commas or semicolons; load an example, clear, copy or download the report. Limits: 10,000 values and 200,000 UTF-16 units; values must be zero or have magnitude from 1e-100 to 1e100. Calculations use approximate 64-bit floating point, displayed with up to 12 significant digits. Sample statistics require at least two values.

The [IBAN Validator](docs/continuous-000109.md) at `/tools/iban-validator` (Chinese: `/zh/tools/iban-validator`) checks basic format, the length for 77 supported country codes and the ISO 7064 MOD 97-10 checksum locally. It accepts ASCII lowercase and display whitespace, shows compact/grouped forms and diagnostic check digits, and provides example, clear, copy and report download controls. Maximum input: 200 characters. Unsupported countries are reported explicitly; national BBAN patterns, account existence and payment eligibility are not checked.

The Coordinate Distance Calculator at `/tools/coordinate-distance-calculator` (Chinese: `/zh/tools/coordinate-distance-calculator`) calculates the shortest great-circle distance between two GPS coordinates in kilometers, miles and nautical miles, with initial bearings and a spherical midpoint. It runs locally using a mean Earth radius of 6371.0088 km and provides example, swap, clear, copy and download controls. It does not calculate driving routes or ellipsoidal distances; undefined bearings and antipodal midpoints are explicitly marked. See [the implementation and verification record](docs/continuous-000108.md).

The latest expansion adds local file checksums, list set operations, chmod permissions, QR image reading, CSV/TSV editing, SQL INSERT generation, DNS comparison, live TLS inspection and WebSocket/SSE debugging. Existing pages include JSON repair/JSON5 conversion, visual Cron schedules with IANA time zones, HTTP authentication/form uploads/cURL export, image cropping/rotation/batch ZIP export, Java/Python/C# models and JSON Schema generation, text naming conversion and statistics. Global search supports Ctrl/Cmd+K and task aliases, with related tools selected by workflow.

File hashes run incrementally in the browser. CSV input is limited to 5 MB, 50,000 rows and 200 columns. Batch images accept 30 files totaling 100 MiB. HTTP uploads accept 20 files totaling 8 MiB. DNS currently uses only AliDNS through the Go server, TLS checks public domains on port 443, and SSE connections last up to 60 seconds or 2 MiB. WebSocket connects directly from the browser. Generated Java models use Jackson, Python uses Python 3.11 TypedDict, and C# uses System.Text.Json. Array/primitive roots in Java and C# use a value wrapper, shown in the tool guidance.

JSON / JSON Lines conversion is available at `/tools/json-lines-converter` (Chinese: `/zh/tools/json-lines-converter`). Convert JSON arrays and NDJSON logs locally, import UTF-8 files, copy or download results, and locate invalid records by line number. Large integers and decimals retain their precision. Limits: 5 MiB, 50,000 records and 100 nesting levels; blank-line skipping is optional. See [the implementation and verification record](docs/daily-tool-2026-11-26.md).

The [Aspect Ratio Calculator](docs/daily-tool-2026-11-27.md) at `/tools/aspect-ratio-calculator` simplifies a resolution to a ratio and calculates pixel dimensions from a target width, height, or bounding box. It runs locally in the browser and copies the ratio and dimensions as plain text.

The [Date Duration Calculator](docs/daily-tool-2026-11-28.md) at `/tools/date-duration-calculator` (Chinese: `/zh/tools/date-duration-calculator`) counts calendar days, full weeks and business days. Choose whether to include the end date and enter optional holidays, with duplicate dates removed. It runs locally, supports Gregorian years 0001–9999 and provides a copyable, downloadable summary. Business days use Monday–Friday; public holidays and substitute working weekends are not loaded automatically.

The [Semantic Version Sorter](docs/hourly-tool-2026-11-28-12.md) at `/tools/semver-sorter` (Chinese: `/zh/tools/semver-sorter`) orders release tags using SemVer 2.0 precedence and finds the highest stable version. It handles prereleases, optional lowercase `v` prefixes and arbitrarily large numeric identifiers locally, preserves build metadata and duplicate tags, and supports copy and text download. Limits: 10,000 versions and 500,000 UTF-16 code units; version ranges are not supported.

The [JSON Merge Patch tool](docs/hourly-tool-2026-11-28-14.md) at `/tools/json-merge-patch` (Chinese: `/zh/tools/json-merge-patch`) applies RFC 7396 patches to configurations locally. It merges objects recursively, deletes null-valued members, replaces arrays and preserves large number precision. Enter target JSON and patch JSON, load an example, copy or download `merged.json`, and clear both inputs. Limits: 500,000 UTF-16 code units per input, 64 nesting levels and 5,000,000 code units in the formatted output. Root scalar and array patches replace the whole document; JSON Patch operation arrays (RFC 6902) are not interpreted.

The IPv6 Subnet Calculator at `/tools/ipv6-subnet-calculator` (Chinese: `/zh/tools/ipv6-subnet-calculator`) calculates network ranges and exact address counts for /0–/128 prefixes locally using BigInt. It accepts compressed IPv6 addresses and dotted IPv4 tails, normalizes the output to hexadecimal, and offers a copyable, downloadable summary. Address counts include reserved addresses and do not estimate usable hosts. See [the implementation and verification record](docs/hourly-tool-2026-11-28-15.md).

The [TOTP Generator](docs/hourly-tool-2026-11-28-16.md) at `/tools/totp-generator` (Chinese: `/zh/tools/totp-generator`) generates RFC 6238 one-time codes locally from Base32 secrets. It supports SHA-1/256/512, 6 or 8 digits, periods of 1–300 seconds, live device time and fixed Unix timestamps. Copy or download only the generated code; secrets stay in page memory. The example uses the published RFC test secret.

The [Unicode Normalizer](docs/hourly-tool-2026-11-28-17.md) at `/tools/unicode-normalizer` (Chinese: `/zh/tools/unicode-normalizer`) converts text to NFC, NFD, NFKC or NFKD locally. Compare code points, UTF-16 units and UTF-8 byte counts, inspect the first 64 code points, and copy or download the complete normalized text. Whitespace is preserved; compatibility forms can remove meaningful distinctions. Limits: 100,000 UTF-16 units in the input and 1,000,000 in the output.

The [IPv4 CIDR Aggregator](docs/hourly-tool-2026-11-28-18.md) at `/tools/ipv4-cidr-aggregator` (Chinese: `/zh/tools/ipv4-cidr-aggregator`) reduces firewall allowlists to the smallest exact CIDR list locally. It normalizes host bits, removes duplicate and covered networks, merges adjacent ranges without filling gaps, and reports unique address counts. Paste one IPv4 address or CIDR per line, load an example, copy or download the result, or clear the input. Bare addresses mean /32; leading zeros, comments, ranges and IPv6 are rejected. Limits: 10,000 non-empty entries and 500,000 UTF-16 code units. Counts include network, broadcast and reserved addresses.

The [JSON Pointer Resolver](docs/hourly-tool-2026-11-28-19.md) at `/tools/json-pointer` (Chinese: `/zh/tools/json-pointer`) extracts one exact value using RFC 6901 pointers or URI fragments. It supports escaped keys, arrays, scalar roots, Unicode and precision-preserving numbers locally, with example, clear, copy and JSON download controls. Empty pointers select the document root; `/` selects an empty key. Missing keys, invalid escapes, duplicate object keys and invalid array indices produce explicit errors. Limits: 500,000 UTF-16 units of JSON, 4,096 of pointer text, 64 nesting levels and 5,000,000 units of formatted output.

The [CSS clamp Generator](docs/hourly-tool-2026-11-28-20.md) at `/tools/css-clamp-generator` (Chinese: `/zh/tools/css-clamp-generator`) creates fluid font-size declarations between two viewport widths, with px/rem output, a simulated viewport slider, copy and CSS download. It supports increasing, decreasing and constant sizes locally. Widths are whole pixels from 1 to 100000; sizes are 0–10000 px and root font sizes are 1–1000 px, with up to three decimal places. rem results match the input sizes at the specified root font size; changing the actual root size affects the rem terms.

The [ISO Week Date Converter](docs/hourly-tool-2026-11-28-21.md) at `/tools/iso-week-calculator` (Chinese: `/zh/tools/iso-week-calculator`) converts Gregorian dates and ISO 8601 week dates locally. Find the week year, number, weekday, Monday–Sunday range and number of weeks in the ISO year; load examples, clear, copy or download a summary. Dates use years 0001–9999 and strict `YYYY-MM-DD` / `YYYY-Www-D` formats. Week 1 contains January 4; invalid week 53 values are rejected. Week ends at the upper boundary can display the expanded year `+010000`.

The [JSON Patch Applier](docs/hourly-tool-2026-11-28-22.md) at `/tools/json-patch` (Chinese: `/zh/tools/json-patch`) applies RFC 6902 operation arrays locally: add, remove, replace, move, copy and test. It preserves numeric precision, reports the failed operation, and offers example, clear, copy and `patched.json` download controls. Limits: 500,000 UTF-16 units per input, 64 nesting levels, 200 operations, 4,096 units per path and a 2,000,000-unit result formatting budget, plus a total processing limit. Paths use JSON Pointer strings; URI fragments are not accepted. A root removal must be followed by a root add to produce a JSON result.

The [CSS Cubic Bézier Editor](docs/hourly-tool-2026-11-28-23.md) at `/tools/css-cubic-bezier` (Chinese: `/zh/tools/css-cubic-bezier`) designs easing curves locally with four control-point inputs, six presets, a curve graph and an elapsed-time slider. Copy or download transition and animation timing declarations as `cubic-bezier.css`. The simulator solves the time coordinate and preserves anticipation and overshoot. X coordinates are 0–1; this editor accepts Y from −5 to 5 and plain decimals with up to four fractional digits. Animation properties and duration are configured separately.

The [Base32 Encoder / Decoder](docs/hourly-tool-2026-11-29-00.md) at `/tools/base32-encoder-decoder` (Chinese: `/zh/tools/base32-encoder-decoder`) converts UTF-8 text or hexadecimal bytes using RFC 4648 Base32 and Base32hex locally. It supports optional encoding padding, case-insensitive decoding, example, clear, copy and text download. Padding, unused trailing bits and UTF-8 are validated; hexadecimal output can inspect arbitrary binary data. Limit: 100,000 UTF-16 input units. Crockford Base32 is not supported.

The [CSS Box Shadow Generator](docs/hourly-tool-2026-11-29-01.md) at `/tools/css-box-shadow-generator` (Chinese: `/zh/tools/css-box-shadow-generator`) designs up to eight ordered box shadows locally, with inset, offsets, blur, spread, hex color and opacity controls. Preview the generated CSS, copy or download `box-shadow.css`, load a two-layer example, or clear the form. Numeric values are integers: offsets/spread −500–500 px, blur 0–500 px, opacity 0–100%. Large shadows are clipped only in the preview; the download contains the declaration without card styles.

The [JSON Key Sorter](docs/hourly-tool-2026-11-29-02.md) at `/tools/json-key-sorter` (Chinese: `/zh/tools/json-key-sorter`) recursively orders object keys using case-sensitive UTF-16 comparison, with ascending/descending order and compact or indented JSON output. It preserves array order and exact number spelling, including large integers; numeric keys sort as text. Example, clear, copy and `sorted.json` download are included. Duplicate keys are rejected. Limits: 500,000 UTF-16 input units, 64 nesting levels and 5,000,000 output units. This is not RFC 8785 canonicalization.

The [CSS Linear Gradient Generator](docs/hourly-tool-2026-11-29-03.md) at `/tools/css-gradient-generator` (Chinese: `/zh/tools/css-gradient-generator`) previews linear gradients locally with 2–8 ordered color stops, angle, opacity, native color pickers and editable hex values. Changes update the CSS immediately; copy or download `gradient.css`, load a three-stop example, or clear all fields. Angles are integers from −360 to 360, colors use #RRGGBB, and positions/opacity are integers from 0 to 100. Equal positions create hard transitions. The checkerboard is only a transparency preview; CSS import is not supported.

The [CSS Border Radius Generator](docs/hourly-tool-2026-11-29-04.md) at `/tools/css-border-radius-generator` (Chinese: `/zh/tools/css-border-radius-generator`) designs rounded corners and elliptical shapes locally, with four independent corners, optional separate vertical radii, a live preview and minimal CSS shorthand. Copy or download `border-radius.css`, load an organic-shape example or an ellipse preset, or clear the form. Radii accept 0–1000 px or 0–100%, with up to two decimal places. Percentages use the element’s width and height; browsers scale overlapping radii proportionally. Changing units keeps the numbers without conversion; CSS import is not supported.

The [Quoted-Printable Encoder / Decoder](docs/hourly-tool-2026-11-29-05.md) at `/tools/quoted-printable` (Chinese: `/zh/tools/quoted-printable`) converts MIME email bodies locally using RFC 2045, with UTF-8 text or hexadecimal bytes, example, clear, copy and download. Encoding uses uppercase escapes, encoded spaces/tabs and lines of at most 76 characters. Text newlines become CRLF; hex mode preserves every byte. Decoding accepts CRLF/LF transport lines, removes soft breaks and unencoded trailing whitespace, and canonicalizes hard breaks to CRLF bytes. Malformed escapes, overlong lines and invalid UTF-8 produce errors; hex output supports other charsets. Limit: 100,000 UTF-16 input units per conversion. RFC 2047 headers are not supported; underscores remain literal.

The [JSON Flatten / Unflatten tool](docs/hourly-tool-2026-11-29-06.md) at `/tools/json-flatten` (Chinese: `/zh/tools/json-flatten`) converts nested objects to a JSON Pointer path map and restores them locally, retaining exact numeric spelling. Arrays stay intact, including their nested objects; numeric path segments restore as object keys. Empty containers, scalar roots and escaped keys are preserved. Choose compact or indented output, load examples for either operation, clear, copy or download JSON. Unflatten accepts scalars, arrays and empty objects as values; non-empty object values, duplicate keys and overlapping paths are rejected. Limits: 500,000 UTF-16 input units, 64 container levels in input/output, 4,096 units per path and 5,000,000 output units. Dot paths and URI fragments are not supported.

The [Base58 Encoder / Decoder](docs/hourly-tool-2026-11-29-07.md) at `/tools/base58-encoder-decoder` (Chinese: `/zh/tools/base58-encoder-decoder`) converts UTF-8 text or hexadecimal bytes using Bitcoin or Flickr Base58 alphabets locally. It preserves leading zero bytes, offers examples, clear, copy and text download, and validates input characters and UTF-8. Alphabets are case-sensitive and must be selected explicitly; decoding rejects whitespace. Limits: 10,000 UTF-16 input units and 2,048 payload bytes per conversion. Plain Base58 only: Base58Check checksums and address validation are not performed.

The [INI ↔ JSON Converter](docs/hourly-tool-2026-11-29-08.md) at `/tools/ini-json-converter` (Chinese: `/zh/tools/ini-json-converter`) converts configurations locally with example, clear, copy and download controls. INI supports globals, literal section names and full-line comments; all values remain strings. Double-quoted values use JSON escapes, while unquoted backslashes and inline #/; are literal. Duplicate keys/sections and name collisions are rejected. JSON accepts strings and one level of section objects containing strings; generated INI quotes all values with JSON escapes, so check the target reader's dialect. Comments and formatting are not retained. Limits: 100,000 UTF-16 input units and 5,000 entries including sections.

The [HTTP Header Parser](docs/hourly-tool-2026-11-29-09.md) at `/tools/http-header-parser` (Chinese: `/zh/tools/http-header-parser`) converts pasted request or response header blocks to JSON locally. Preserve field order and casing, or group lowercase names into arrays without merging repeated Set-Cookie fields or splitting comma-containing values. It supports an optional request/status line, example, clear, copy and `headers.json` download. Values remain text; surrounding spaces/tabs are trimmed. Paste one block only: bodies, multiple responses, obsolete folded lines, control characters and HTTP/2/3 pseudo-headers are rejected with line numbers. Limits: 100,000 UTF-16 input units and 2,000 fields. This tool does not send requests or validate field-specific semantics.

The [Luhn Checker & Check Digit Generator](docs/continuous-000098.md) at `/tools/luhn-checker` (Chinese: `/zh/tools/luhn-checker`) validates batches of identifier checksums or appends Luhn mod 10 check digits locally. It preserves leading zeros and duplicates, reports original line numbers, and includes examples, clear, copy and TSV download. ASCII spaces and hyphens are removed; other separators and non-ASCII digits are rejected. Limits: 100,000 UTF-16 input units, 2,000 non-empty lines, 2–64 digits for validation or 1–63 digits for generation. Passing Luhn does not establish issuance, ownership or account validity.

The [HTTP Cache-Control Analyzer](docs/continuous-000099.md) at `/tools/cache-control-analyzer` (Chinese: `/zh/tools/cache-control-analyzer`) parses response caching directives locally, including quoted field lists and extensions. It shows declared browser/shared-cache lifetimes, flags duplicates and conflicting public/private settings, and offers example, clear, copy and JSON download. Seconds remain exact strings; repeated freshness values are marked ambiguous. Limits: 20,000 UTF-16 units and 100 directives. This inspects response directives only, without fetching URLs or determining actual cacheability or remaining freshness.

The [ISO 8601 Duration Converter](docs/continuous-000100.md) at `/tools/iso-duration-converter` (Chinese: `/zh/tools/iso-duration-converter`) converts fixed-length durations to exact seconds and milliseconds, or builds a normalized duration from decimal seconds. It supports standalone weeks, days, hours, minutes, fractional seconds and a leading minus, with examples, clear, copy and JSON download. BigInt preserves six fractional digits without rounding, including large totals. Limits: 200 UTF-16 input units and an absolute total below 10²⁴ seconds. Days are exactly 24 hours; years, calendar months, date arithmetic and daylight saving changes are not supported.

The [Content-Disposition Parser](docs/continuous-000101.md) at `/tools/content-disposition-parser` (Chinese: `/zh/tools/content-disposition-parser`) inspects one download response header locally. It handles quoted parameters, prefers filename* over filename and decodes UTF-8 or ISO-8859-1 extended filenames. Copy or download parsed JSON, load an example, clear the input and recover from localized errors. Limits: 16,384 UTF-16 units and 64 unique parameters. It rejects malformed encoding, duplicate names and control characters; filenames remain untrusted data, and browser recovery or multipart continuations are not interpreted.

The [HTTP Byte Range Analyzer](docs/continuous-000103.md) at `/tools/http-range-parser` (Chinese: `/zh/tools/http-range-parser`) resolves `Range: bytes=...` against a known representation size locally. It handles inclusive, open-ended and suffix intervals, clipped ends, unsatisfiable items and candidate 206/416 results, with per-part `Content-Range`, examples, clear, copy and JSON download. BigInt preserves up to 30 digits. Limits: 2000 header characters and 50 ranges; the size field allows 100 input characters. Order and overlaps are retained, with overlaps counted repeatedly in totals. This does not send requests, predict server policy or generate multipart bodies.

The [Unicode Character Inspector](docs/continuous-000134.md) at `/tools/unicode-inspector` (Chinese: `/zh/tools/unicode-inspector`) inspects actual text locally, showing scalar values, decimal code points, UTF-8 bytes, UTF-16 code units and zero-based offsets. Invisible and combining characters are escaped in the table and TSV report. It includes example, clear, copy and download, with 50 detail rows per page and all rows in the export. Limit: 2000 code points / 4000 UTF-16 units. Unpaired surrogates are rejected; no decoding or normalization is performed. Categories are broad browser-provided Unicode groups, not names, and code point counts are not grapheme counts.

## Requirements

- Node.js 20+
- npm 10+
- Go 1.25+

## Development

```bash
npm install
npm run dev:full
```

- Vite frontend: http://localhost:5173
- Go API: http://localhost:8080/api/health

Run only one side with `npm run dev` or `npm run dev:api`.

## Linux Docker 一键部署

服务器安装并启动 Docker Engine 和 Docker Compose v2 后，在项目根目录执行。无需在宿主机安装 Node.js 或 Go，首次构建需要能够下载基础镜像和 npm 依赖。

```bash
cp .env.example .env
vi .env
bash deploy.sh
```

在 `.env` 中把实际访问地址加入 `ALLOWED_ORIGINS`，否则从服务器 IP 或其他域名发出的 API 请求可能被拒绝。例如服务器通过 `http://203.0.113.10:8080` 访问时：

```dotenv
APP_PORT=8080
ALLOWED_ORIGINS=http://203.0.113.10:8080,https://www.toolkitpub.com
```

启动成功后访问 `http://服务器IP:8080`；健康检查地址为 `/api/health`。如果服务器防火墙启用，需要放行对应宿主机端口。使用 HTTPS 反向代理时，将公开域名加入 `ALLOWED_ORIGINS`；若代理就在宿主机上，可设置 `APP_BIND_ADDRESS=127.0.0.1`。修改端口后应同步调整允许来源中的端口，来源不带末尾 `/`。

```bash
bash deploy.sh          # 构建/更新镜像，后台启动，等待健康检查通过
bash deploy.sh status   # 查看容器状态
bash deploy.sh logs     # 持续查看日志
bash deploy.sh down     # 停止并移除本项目容器和网络
```

也可直接运行 `docker compose up -d --build --wait --wait-timeout 120`。代码更新后重新执行 `bash deploy.sh` 即可；构建失败时脚本返回非零退出码，启动失败时显示容器状态与最近日志。若当前用户没有 Docker 权限，可使用 `sudo bash deploy.sh`。

### Cloudflare Tunnel 与 API 连通性

- 同时使用 `www.toolkitpub.com` 和 `toolkitpub.com` 时，`ALLOWED_ORIGINS` 必须包含两个 HTTPS 来源。页面可打开不代表 API 的 Origin 校验已通过。
- 若 cloudflared 持续出现 `failed to accept QUIC stream: timeout: no recent network activity`，在 **cloudflared 服务**的启动命令中添加 `--protocol http2`（放在 `run` 之前），再通过它自己的 Compose 文件重新创建容器。该选项改用 TCP/7844；修改 IT Tools 的 Compose 不会改变 Tunnel 协议。检查日志中 4 条连接均注册为 `protocol=http2`，并继续观察错误和公网健康检查。
- Tunnel 不代理应用访问第三方服务的出站流量。DNS 工具目前仅开放 AliDNS，暂时移除不可达的 Cloudflare、Google 及对比选项。恢复其他提供商前需要先验证服务器的出站网络。
- IP 查询通过浏览器访问支持 HTTPS/CORS 的 `ipwho.is`，当前 IP 仍来自访问者的浏览器；免费服务没有返回的代理/托管/移动网络标记不会被推测为 `false`。
- 普通请求代理默认超时 30 秒，AI 请求默认 90 秒，分别用 `PROXY_TIMEOUT_SECONDS`、`AI_TIMEOUT_SECONDS` 调整（1–120 秒）。DNS/TLS 检查仍为 10 秒，SSE 仍为 60 秒或 2 MiB。
- API 返回 `X-Request-ID`，可在应用容器日志中按该 ID 查找状态、耗时与错误分类。日志不记录请求正文、完整目标 URL、密钥或 Authorization。
- 翻译和语言检测需要配置全部三个 `I18N_TRANSLATE_API_*` 变量；其中 URL 必须是兼容 OpenAI 的完整 chat-completions 地址。未配置时接口明确返回 503，i18n JSON 翻译菜单入口已暂时隐藏。
- 构建时若无法连接 `proxy.golang.org`，可在 `.env` 中设置 `GOPROXY=https://goproxy.cn`。该值仅传入 Go 构建阶段，模块校验仍然开启；依赖下载层按 `go.mod`/`go.sum` 缓存。

`Dockerfile` 分别构建前端和 Go，前端构建包含 1512 个 SEO 页面预渲染。最终镜像仅包含 Go 程序、静态页面和运行所需文件，以普通用户运行；Compose 配置健康检查、自动重启和日志轮转。SEO 正式域名继续保持 `https://www.toolkitpub.com`。

翻译及语言检测需要在 `.env` 中填写 `I18N_TRANSLATE_API_URL`、`I18N_TRANSLATE_API_KEY`、`I18N_TRANSLATE_API_MODEL`；未配置时其余工具照常使用，这两个 API 返回 503。`.env` 不进入 Git 或镜像，只在容器运行时注入。

## Production build and run

```bash
npm run build
cd backend
go run .
```

The build creates `dist/` with 1572 prerendered pages (129 tools, home and changelog in 12 languages), including complete initial HTML and metadata. robots.txt is retained; the 12 locale sitemaps and sitemap index are generated from the current catalog. The Go service serves `dist/` (or `../dist` when launched from `backend/`), routes `/api/*` to the API handlers, redirects explicit `/en` prefixes and trailing slashes, and returns HTTP 404 for missing routes. Set `WEB_DIST_DIR` to use another static directory.

For a static host, deploy `dist/`, serve each route's `index.html` without adding a trailing slash, return 404 for missing routes, and route `/api/*` to the Go service. SEO URLs use the upstream production origin `https://www.toolkitpub.com`.

### Nginx 公网证书在线签发

打开 `/zh/tools/nginx-certificate-generator` → **在线签发并下载**。输入你控制的域名和管理员签发口令，按页面提示添加所有 DNS TXT 记录，等待生效后点击 **验证 DNS 并下载 ZIP**。支持通配符；如需覆盖根域名，请单独添加。ZIP 包含 `fullchain.pem`、`privkey.pem` 和指向安装目录的 `nginx.conf` 片段。按片段中的路径安装，将私钥权限设为 `600`，把指令合并到现有 HTTPS `server` 块，运行 `nginx -t` 后再重载。下载的证书不会自动续期；需要无人值守续期时可使用页面的 Certbot 部署指南。浏览器内生成的自签名模式也保留，仅用于开发测试。

在线签发默认关闭。部署者先阅读 [Let's Encrypt 订户协议](https://letsencrypt.org/repository/)，在受保护的目录内生成账户密钥和随机签发口令（不要将输出提交到 Git 或共享到聊天）：

```sh
umask 077
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out acme-account.pem
openssl base64 -A -in acme-account.pem
openssl rand -hex 32
```

在 `.env` 中配置 `CERTIFICATE_ISSUANCE_ENABLED=true`、`CERTIFICATE_ORIGIN`（工具站点的 HTTPS 来源，无尾部斜线，同时加入 `ALLOWED_ORIGINS`）、`CERTIFICATE_ACCESS_TOKEN`（随机口令）、`CERTIFICATE_ACME_EMAIL`、`CERTIFICATE_ACME_KEY_BASE64`（账户密钥的单行 Base64）和 `CERTIFICATE_ACME_ACCEPT_TOS=true`。将 `.env` 权限设为 `600`，重新运行 `bash deploy.sh`。先以 `CERTIFICATE_ACME_ENV=staging` 验证部署流程（测试证书不受浏览器信任），验证后切换为 `production` 并重新部署、创建新订单。

请只通过可信的 HTTPS 工具站点签发，反向代理须保留 `Origin` 和 `Authorization` 请求头，不得记录这些凭证或缓存 `/api/certificates/` 的响应。该功能按单 Go 实例部署，订单和域名私钥仅在该实例内存中保留最多 30 分钟；刷新页面、过期或服务重启后需重新创建订单。ACME 账户密钥与下载的域名私钥不是同一个密钥。

The ISBN Validator & Converter at `/tools/isbn-converter` (Chinese: `/zh/tools/isbn-converter`) checks ISBN-10/13 syntax and check digits locally, preserves leading zeroes, and converts ISBN-10 to ISBN-13 or 978 ISBN-13 to ISBN-10. It accepts ASCII spaces/hyphens and a lowercase final x; 979 numbers have no ISBN-10 equivalent. Includes example, clear, copy and summary download. Limit: 100 input characters. Validation does not confirm allocation or the existence of a book, perform title lookup, or add registration-group hyphenation. See [the implementation and verification record](docs/continuous-000102.md).

The [Morse Code Translator](docs/continuous-000104.md) at `/tools/morse-code-translator` (Chinese: `/zh/tools/morse-code-translator`) encodes text and decodes international Morse code locally. It supports A–Z, digits and 13 standard punctuation marks, with a 49-character reference, examples for both directions, clear, copy and text download. Separate code groups with ASCII whitespace and words with a standalone `/`; a literal slash is `-..-.`. Decoding returns uppercase text and normalizes word spacing. Accents, non-Latin alphabets, procedural signals and unlisted punctuation are rejected without transliteration. Limit: 50,000 UTF-16 input units; no audio input or playback.

The [Roman Numeral Converter](docs/continuous-000105.md) at `/tools/roman-numeral-converter` (Chinese: `/zh/tools/roman-numeral-converter`) converts integers from 1 to 3999 to standard Roman numerals and back locally. It accepts lowercase Roman input and decimal leading zeros, displays nonzero place values, and provides examples, a symbol reference, clear, copy and text download. Noncanonical forms such as `IIII` and `IC`, Unicode numeral symbols, zero, negatives and fractions are rejected. Limit: 100 UTF-16 input units; overlines and historical variants are not supported.

The [MAC Address Formatter](docs/continuous-000106.md) at `/tools/mac-address-converter` (Chinese: `/zh/tools/mac-address-converter`) normalizes 48-bit addresses locally to colon, hyphen, Cisco dotted or plain hexadecimal, with upper/lowercase output. Inspect individual/group and universal/local bits, distinguish all-zero and broadcast values, or generate a modified EUI-64 interface identifier by inserting FF:FE and flipping the U/L bit. Includes example, clear, copy and text download. Limit: 100 UTF-16 input units. No vendor lookup, device verification or IPv6 address assignment; address flags do not prove ownership or uniqueness.

The [Geohash Encoder / Decoder](docs/continuous-000107.md) at `/tools/geohash-converter` (Chinese: `/zh/tools/geohash-converter`) converts decimal GPS coordinates to 1–12-character Geohashes and decodes them to cell centers, bounds and angular dimensions locally. Includes examples for both directions, clear, copy and text download, plus a downloadable GeoJSON cell polygon with longitude/latitude order. Latitude accepts −90–90 and longitude −180–180, including world edges; midpoint ties select the upper interval. Uppercase hashes and surrounding whitespace are accepted, while malformed characters, scientific notation and invalid ranges are rejected. Each input is limited to 100 UTF-16 units. Grid centers approximate original points; dimensions are degrees, not meters. No map service or location request.

## Languages and SEO

The existing 12 locale resources remain in `src/i18n/messages/` (`zh`, `en`, `es`, `de`, `fr`, `it`, `pt`, `ru`, `ja`, `ko`, `ar`, `hi`). English remains the default without a URL prefix; the other locales use `/{locale}/...`. Arabic pages set RTL direction.

New translations live in `src/i18n/messages/*-additions/{locale}.json`. `src/i18n/additions.ts` deep-merges them with the original locale files for both browser rendering and SEO. Keep all 12 files in each group synchronized; tests check every new key, interpolation parameter and tool metadata entry.

SEO metadata retains the original title templates, canonical/hreflang exceptions, Open Graph, Twitter, robots directives and site verification for existing tools. New tools have localized metadata and the same client/prerender rules. The build renders React components so crawlers receive content and internal links before JavaScript runs. See [SEO parity audit](docs/seo-parity-audit.md) for the migration baseline and retained upstream exceptions.

## Go API configuration

- `PORT` (default `8080`)
- `ALLOWED_ORIGINS` (comma-separated exact origins; default `http://localhost:5173`)
- `I18N_TRANSLATE_API_URL`
- `I18N_TRANSLATE_API_KEY`
- `I18N_TRANSLATE_API_MODEL`
- `WEB_DIST_DIR` (optional static directory)

The API exposes `GET /api/health`, `POST /api/proxy`, `POST /api/dns`, `POST /api/tls`, `POST /api/stream`, `POST /api/i18n-translate`, and `POST /api/detect-language`. Translation/detection return HTTP 503 until their API settings are provided. The proxy only allows public HTTP(S) targets and applies request, response, and timeout limits. See [backend/README.md](backend/README.md) for endpoint details.

## Verification

```bash
npm run build
npm run test:run
npm run test:api
npx playwright install chromium  # once per development machine
npm run test:browser
```

Browser tests start/reuse Vite on `localhost:5173` and Go on port 8080. They exercise tool controls and outputs, file uploads/downloads, catalog tool routes in all 12 languages, language switching, favorites/history, RTL, mobile layout and themes. Certificate checks independently verify downloaded signatures, SANs, fingerprints and private-key matches; public CA command generation is tested without contacting Let's Encrypt or issuing a certificate. External IP/translation response cases use deterministic fixtures; Go health and proxy rejection checks use the real local API. HTML/JSON reports, screenshots and failure traces go into the session scratch directory when `PI_SCRATCH_DIR` is set, otherwise `test-results/`. Use `npx playwright show-report <report-directory>` to inspect the report. `BROWSER_BASE_URL` can select an already running frontend.

`components.json` is configured for client-side shadcn/ui components; shared components are in `src/components/ui/`.

## 线上仍出现 Application error 时

当前应用部署后应加载 `/assets/` 下的 Vite 资源，并可访问 Go 服务的 `/api/health`。若页面仍加载 `/_next/static/`、包含 `self.__next_f` 或返回 `X-Powered-By: Next.js`，说明域名仍指向旧部署，或代理/CDN 正在提供旧 HTML。

1. 在服务器检出当前版本，运行 `bash deploy.sh`，确认新容器健康。
2. 从服务器直接访问应用端口，确认首页引用 `/assets/`，并检查 `/api/health`。
3. 将域名反向代理上游切到 Compose 的 `APP_PORT`，清除 Cloudflare/CDN 中旧首页和语言页面的 HTML 缓存。
4. 从公开域名重新检查首页、工具深层链接和语言切换。Go 服务对 HTML 设置 `Cache-Control: no-cache, max-age=0, must-revalidate` 和 `CDN-Cache-Control: no-store`；对 Vite `/assets/` 中的哈希资源设置一年 `immutable` 缓存。Cloudflare 缓存规则和反向代理必须尊重这些响应头，移除覆盖 HTML 的固定一天缓存策略。已有旧缓存需单独清除。

仅更新本地代码或通过浏览器强制刷新，无法替换服务器上的旧应用，也无法保证绕过 CDN 缓存。

可临时在 URL 添加唯一查询参数，对比 `CF-Cache-Status: HIT` 的旧 HTML 与 `MISS` 的新 HTML；这是排查方法，正式修复仍需清缓存并更新缓存规则。

## 连续生成工具，目标 10000 个

通过 Codex CLI 与 systemd 持续串行运行，目标为站点总计 10000 个工具。每完成一个工具，先评估并按需调整整站布局，通过构建、前后端测试和浏览器测试，再使用中文提交、推送 main、部署 Docker 并等待健康检查，成功后立即开始下一个。失败继续同一工具，重启保留进度，成功后清理临时目录。首页分页，侧栏按需展开并提供完整分类入口。沿用本机自定义 API 配置，无需额外登录。安装、进度、日志和停用方法见 [工具自动化部署指南](docs/daily-tool-automation.md)。

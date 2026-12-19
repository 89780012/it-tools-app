import {
  Code,
  Table,
  FileText,
  FileCode,
  FileCog,
  FileInput,
  FileJson,
  Eye,
  Database,
  GitCompare,
  GitBranch,
  Binary,
  Link as LinkIcon,
  Hash,
  ShieldCheck,
  KeyRound,
  MapPin,
  QrCode,
  Fingerprint,
  ScanLine,
  Scissors,
  Hexagon,
  Key,
  Lock,
  ShieldEllipsis,
  CodeXml,
  SquareDashed,
  History,
  Clock8,
  Palette,
  Terminal,
  TerminalSquare,
  Grid3x3,
  Box,
  Languages,
  FileDiff,
  TrendingUp,
  Server,
  Shield,
} from "lucide-react"

export const toolIconMap = {
  code: Code,
  table: Table,
  "file-text": FileText,
  "file-code": FileCode,
  "file-cog": FileCog,
  "file-input": FileInput,
  "file-json": FileJson,
  eye: Eye,
  database: Database,
  "git-compare": GitCompare,
  "git-branch": GitBranch,
  binary: Binary,
  link: LinkIcon,
  hash: Hash,
  "shield-check": ShieldCheck,
  "key-round": KeyRound,
  "map-pin": MapPin,
  "qr-code": QrCode,
  // 新添加的唯一图标
  fingerprint: Fingerprint,      // MD5 hash
  "scan-line": ScanLine,         // SHA1 hash
  scissors: Scissors,
  hexagon: Hexagon,              // Hex encoder
  key: Key,                      // Password generator
  lock: Lock,                    // AES encrypt
  "shield-ellipsis": ShieldEllipsis,  // HMAC generator
  "code-xml": CodeXml,           // Base64 encoder
  "square-dashed": SquareDashed, // SVG placeholder
  history: History,
  "clock-8": Clock8,
  palette: Palette,              // Color converter
  terminal: Terminal,            // cURL converter
  "terminal-square": TerminalSquare, // Linux log helper
  "grid-3x3": Grid3x3,           // Image to dot matrix
  box: Box,                      // Docker run to compose
  languages: Languages,          // i18n translator
  "file-diff": FileDiff,         // JSON key fixer
  "trending-up": TrendingUp,
  server: Server,                // Nginx cheatsheet
  shield: Shield,                // Firewall cheatsheet
}

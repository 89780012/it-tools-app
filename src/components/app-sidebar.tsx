"use client"

import { useEffect, useState } from "react"
import {
  Code,
  ChevronRight,
  Wrench,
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
  Server,
  Shield,
} from "lucide-react"
import { useLocale, useTranslations } from '@/i18n/compat'
import { Link, usePathname } from '@/i18n/navigation'
import { visibleToolsConfig as toolsConfig } from "@/lib/tools-config"
import {
  Sidebar,
  SidebarContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar"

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
  server: Server,                // Nginx cheatsheet
  shield: Shield,                // Firewall cheatsheet
}

export function AppSidebar() {
  const t = useTranslations()
  const locale = useLocale()
  const pathname = usePathname()
  const n = useTranslations('catalogNavigation')
  const { setOpenMobile } = useSidebar()
  const activeCategory = toolsConfig.find(category => category.tools.some(tool => tool.path === pathname))?.id ?? null
  const [expandedCategory, setExpandedCategory] = useState<string | null>(activeCategory)
  useEffect(() => setExpandedCategory(activeCategory), [activeCategory])

  return (
    <Sidebar variant="inset" side={locale === 'ar' ? 'right' : 'left'}>
      <SidebarHeader>
        <div className="flex items-center gap-2">
          {/* 左侧：首页链接 */}
          <Link 
            href="/" 
            className={`flex items-center gap-3 flex-1 rounded-lg hover:bg-accent transition-colors ${
              pathname === "/" ? "bg-accent" : ""
            }`}
          >
            <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-blue-500 text-white">
              <Wrench className="size-4" />
            </div>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-semibold">{t("common.home")}</span>
              <span className="truncate text-xs text-muted-foreground">
                {t("header.subtitle")}
              </span>
            </div>
          </Link>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarMenu className="gap-1">
          {toolsConfig.map((category) => {
            const isExpanded = expandedCategory === category.id
            const currentTool = category.tools.find(tool => tool.path === pathname)
            const preview = category.tools.slice(0, 8)
            if (currentTool && !preview.includes(currentTool)) preview[preview.length - 1] = currentTool

            return (
              <div key={category.id}>
                {/* 一级菜单 - 分类 */}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    onClick={() => setExpandedCategory(isExpanded ? null : category.id)}
                    data-testid={`sidebar-category-${category.id}`}
                    aria-expanded={isExpanded}
                    className="h-9 font-medium hover:bg-accent"
                  >
                    <span className="flex-1 text-start">{t(category.nameKey)}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">{category.tools.length}</span>
                    <ChevronRight 
                      className={`size-4 shrink-0 transition-transform duration-200 ${
                        isExpanded ? 'rotate-90' : ''
                      }`} 
                    />
                  </SidebarMenuButton>
                </SidebarMenuItem>

                {/* 二级菜单 - 工具列表 */}
                {isExpanded && (
                  <div className="ms-2 border-s border-sidebar-border ps-2 my-1">
                    {category.tools.length > 0 ? (
                      preview.map((tool) => {
                        const toolPath = `/tools/${tool.id}`
                        const isActive = pathname === toolPath
                        const ToolIcon = toolIconMap[tool.icon as keyof typeof toolIconMap]

                        return (
                          <SidebarMenuItem key={tool.id}>
                            <SidebarMenuButton
                              asChild
                              isActive={isActive}
                              tooltip={t(`tools.${tool.id}.name`)}
                              className="h-8"
                            >
                              <Link href={toolPath} aria-current={isActive ? "page" : undefined} onClick={() => setOpenMobile(false)}>
                                {ToolIcon && <ToolIcon className="size-4" />}
                                <span className="text-sm">{t(`tools.${tool.id}.name`)}</span>
                              </Link>
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                        )
                      })
                    ) : (
                      <div className="px-2 py-1.5 text-xs text-muted-foreground">
                        {t('common.coming_soon')}
                      </div>
                    )}
                    <SidebarMenuItem>
                      <SidebarMenuButton asChild>
                        <Link href={`/?category=${category.id}`} onClick={() => setOpenMobile(false)} data-testid={`sidebar-browse-${category.id}`}>
                          <span className="text-xs text-primary">{n('browseCategory', { count: category.tools.length })}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </div>
                )}
              </div>
            )
          })}
        </SidebarMenu>
      </SidebarContent>
    </Sidebar>
  )
}

import { useEffect, useState } from 'react'
import { ChevronRight, Heart, Wrench } from 'lucide-react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Link, usePathname } from '@/i18n/navigation'
import { visibleToolsConfig, type Tool } from '@/lib/tools-config'
import { useToolPreferences } from '@/lib/tool-preferences'
import { cn } from '@/lib/utils'
import { toolIconMap } from '@/components/tool-icons'
import { Button } from '@/components/ui/button'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  useSidebar,
} from '@/components/ui/sidebar'

// The first eight visible tools in each category, ordered by their first appearance in the catalog.
const earlyToolIds: Record<string, string[]> = {
  'json-tools': [
    'json-formatter', 'json-visualizer', 'json-generator', 'json-diff',
    'json-key-fixer', 'jsonpath-query', 'json-schema-validator', 'json-merge-patch',
  ],
  'json-converters': [
    'json-to-csv', 'json-to-yaml', 'json-to-xml', 'xml-to-json',
    'csv-to-json', 'yaml-to-json', 'json-to-toml', 'toml-to-json',
  ],
  text: [
    'base64-encoder-decoder', 'url-encoder-decoder', 'hex-encoder-decoder', 'binary-encoder-decoder',
    'text-diff', 'text-batch-processor', 'string-escape', 'text-set-operations',
  ],
  crypto: [
    'md5-hash', 'sha256-hash', 'sha1-hash', 'aes-encrypt-decrypt',
    'jwt-decoder', 'rsa-encrypt-decrypt', 'hmac-generator', 'nginx-certificate-generator',
  ],
  generators: ['password-generator', 'uuid-generator', 'json-to-types'],
  image: [
    'qr-code-generator', 'svg-placeholder-generator', 'base64-file-converter', 'icon-designer',
    'image-to-dot-matrix', 'image-compressor', 'qr-code-reader', 'aspect-ratio-calculator',
  ],
  network: [
    'ip-lookup', 'url-parser', 'subnet-calculator', 'dns-lookup',
    'tls-checker', 'ipv6-subnet-calculator', 'ipv4-cidr-aggregator', 'mac-address-converter',
  ],
  time: ['time-converter', 'cron-expression-parser', 'date-duration-calculator', 'iso-week-calculator', 'iso-duration-converter'],
  docker: ['docker-run-to-compose', 'docker-cheatsheet', 'docker-image-reference'],
  frontend: [
    'color-converter', 'markdown-preview', 'css-formatter', 'color-contrast-checker',
    'css-clamp-generator', 'css-cubic-bezier', 'css-box-shadow-generator', 'css-gradient-generator',
  ],
  api: [
    'curl-converter', 'stream-debugger', 'http-header-parser', 'cache-control-analyzer',
    'content-disposition-parser', 'http-range-parser', 'accept-language-analyzer', 'etag-checker',
  ],
  developer: [
    'git-cheatsheet', 'linux-log-helper', 'nginx-cheatsheet', 'firewall-cheatsheet',
    'regex-tester', 'sql-formatter', 'number-base-converter', 'data-to-sql',
  ],
}

// Keep the category order from the 2026-01-01 catalog, followed by categories added later.
const sidebarCategoryIds = [
  'developer',
  'json-converters',
  'json-tools',
  'image',
  'generators',
  'docker',
  'text',
  'crypto',
  'network',
  'time',
  'api',
  'frontend',
]

const categoryOrder = new Map(sidebarCategoryIds.map((id, index) => [id, index]))
const sidebarCategories = visibleToolsConfig.map(category => {
  const toolOrder = new Map((earlyToolIds[category.id] ?? []).map((id, index) => [id, index]))
  const tools = [...category.tools].sort((left, right) =>
    (toolOrder.get(left.id) ?? toolOrder.size) - (toolOrder.get(right.id) ?? toolOrder.size),
  )
  return { ...category, tools }
}).sort((left, right) =>
  (categoryOrder.get(left.id) ?? categoryOrder.size) - (categoryOrder.get(right.id) ?? categoryOrder.size),
)

function SidebarToolLink({ tool, currentPath, onNavigate, saved, toggleFavorite }: {
  tool: Tool
  currentPath: string
  onNavigate: () => void
  saved: boolean
  toggleFavorite: (id: string) => void
}) {
  const t = useTranslations()
  const name = t(tool.nameKey)
  const active = tool.path === currentPath
  const Icon = toolIconMap[tool.icon as keyof typeof toolIconMap] ?? Wrench
  const favoriteLabel = t(saved ? 'homeExtras.removeFavorite' : 'homeExtras.addFavorite', { name })

  return (
    <SidebarMenuItem className="group/sidebar-tool flex items-center gap-1">
      <SidebarMenuButton asChild isActive={active} className="min-w-0 flex-1 text-start">
        <Link href={tool.path} title={name} aria-current={active ? 'page' : undefined} onClick={onNavigate}>
          <Icon aria-hidden="true" />
          <span>{name}</span>
        </Link>
      </SidebarMenuButton>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn(
          'size-8 hover:bg-sidebar-accent',
          saved
            ? 'text-red-500'
            : 'text-muted-foreground [@media(hover:hover)]:opacity-0 group-hover/sidebar-tool:opacity-100 group-has-[:focus-visible]/sidebar-tool:opacity-100',
        )}
        aria-label={favoriteLabel}
        aria-pressed={saved}
        title={favoriteLabel}
        data-testid={`sidebar-favorite-${tool.id}`}
        onClick={() => toggleFavorite(tool.id)}
      >
        <Heart aria-hidden="true" className={saved ? 'fill-current' : undefined} />
      </Button>
    </SidebarMenuItem>
  )
}

export function AppSidebar() {
  const t = useTranslations()
  const locale = useLocale()
  const pathname = usePathname()
  const { isMobile, open, setOpenMobile } = useSidebar()
  const { favorites, toggleFavorite } = useToolPreferences()
  const activeCategory = sidebarCategories.find(category =>
    category.tools.some(tool => tool.path === pathname),
  )?.id ?? 'json-tools'
  const [expandedCategory, setExpandedCategory] = useState<string | null>(activeCategory)
  useEffect(() => setExpandedCategory(activeCategory), [activeCategory, pathname])
  const closeMobile = () => setOpenMobile(false)

  return (
    <Sidebar side={locale === 'ar' ? 'right' : 'left'} inert={!isMobile && !open ? true : undefined}>
      <SidebarHeader className="h-(--app-header-height) shrink-0 justify-center border-b py-1">
        <Link href="/" onClick={closeMobile} className="flex items-center gap-2.5 rounded-lg p-1 hover:bg-sidebar-accent">
          <img src="/favicon.svg?v=wrench-2" alt="" width={32} height={32} className="size-8 shrink-0" />
          <span className="min-w-0 truncate text-sm font-semibold">{t('header.title')}</span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <nav aria-label={t('homeExtras.all')}>
          <SidebarGroup>
            <SidebarMenu>
              {sidebarCategories.map(category => {
                const isExpanded = expandedCategory === category.id
                const currentTool = category.tools.find(tool => tool.path === pathname)
                const preview = category.tools.slice(0, 8)
                if (currentTool && !preview.includes(currentTool)) preview.push(currentTool)

                return (
                  <SidebarMenuItem key={category.id}>
                    <SidebarMenuButton
                      onClick={() => setExpandedCategory(isExpanded ? null : category.id)}
                      data-testid={`sidebar-category-${category.id}`}
                      aria-expanded={isExpanded}
                      className="h-9 font-medium"
                    >
                      <span className="flex-1 truncate">{t(category.nameKey)}</span>
                      <span className="tabular-nums text-muted-foreground">{category.tools.length}</span>
                      <ChevronRight aria-hidden="true" className={isExpanded ? 'rotate-90' : 'rtl:rotate-180'} />
                    </SidebarMenuButton>
                    {isExpanded && (
                      <SidebarMenuSub>
                        {preview.map(tool => (
                          <SidebarToolLink
                            key={tool.id}
                            tool={tool}
                            currentPath={pathname}
                            onNavigate={closeMobile}
                            saved={favorites.includes(tool.id)}
                            toggleFavorite={toggleFavorite}
                          />
                        ))}
                        <SidebarMenuItem>
                          <SidebarMenuButton asChild>
                            <Link href={`/?category=${category.id}`} onClick={closeMobile} data-testid={`sidebar-browse-${category.id}`}>
                              <span className="text-xs text-primary">{t('catalogNavigation.browseCategory', { count: category.tools.length })}</span>
                            </Link>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      </SidebarMenuSub>
                    )}
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroup>
        </nav>
      </SidebarContent>
    </Sidebar>
  )
}

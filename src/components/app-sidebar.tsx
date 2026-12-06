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
  const activeCategory = visibleToolsConfig.find(category =>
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
              {visibleToolsConfig.map(category => {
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

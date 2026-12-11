"use client"

import { ToolSearch } from "./tool-search"
import { ThemeToggle } from "./theme-toggle"
import { LanguageToggle } from "./language-toggle"
import { ChangelogToggle } from "./changelog-toggle"
import { Button } from "@/components/ui/button"
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar"
import { Grid2X2, Heart } from "lucide-react"
import { useTranslations } from "@/i18n/compat"
import { Link } from "@/i18n/navigation"
import { useToolPreferences } from "@/lib/tool-preferences"

function FavoriteTool({ id }: { id: string }) {
  const t = useTranslations()
  const { favorites, toggleFavorite } = useToolPreferences()
  const saved = favorites.includes(id)
  const label = t(saved ? 'homeExtras.removeFavorite' : 'homeExtras.addFavorite', { name: t(`tools.${id}.name`) })
  return (
    <Button variant="ghost" size="icon" className="shrink-0" aria-label={label} aria-pressed={saved}
      title={label} onClick={() => toggleFavorite(id)} data-testid="tool-page-favorite">
      <Heart aria-hidden="true" className={saved ? 'fill-red-500 text-red-500' : undefined} />
    </Button>
  )
}

export function Header({ toolId }: { toolId?: string }) {
  const t = useTranslations()
  const { isMobile, open, openMobile } = useSidebar()
  return (
    <header className="sticky top-0 z-20 h-(--app-header-height) shrink-0 border-b bg-background">
      <div className="mx-auto flex h-full max-w-screen-2xl items-center gap-1 px-2 sm:gap-2 sm:px-6">
        <SidebarTrigger className="shrink-0" aria-expanded={isMobile ? openMobile : open} />
        <nav aria-label={t('homeExtras.all')} className="flex min-w-0 items-center">
          <Button variant="ghost" asChild size="sm" className="min-w-0 shrink px-1.5 sm:px-3">
            <Link href="/" aria-label={t('homeExtras.all')} data-testid="header-catalog">
              <Grid2X2 aria-hidden="true" className="hidden sm:block" />
              <span className="truncate">{t('homeExtras.all')}</span>
            </Link>
          </Button>
        </nav>
        <div className="ms-auto flex shrink-0 items-center gap-0.5 sm:gap-2">
          {toolId && <FavoriteTool id={toolId} />}
          <ToolSearch />
          <LanguageToggle />
          <ThemeToggle />
          <ChangelogToggle />
        </div>
      </div>
    </header>
  )
}

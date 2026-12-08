import { searchTools, visibleToolsForIds } from '@/lib/tool-discovery'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslations } from '@/i18n/compat'
import { visibleTools as allTools, visibleToolsConfig as toolsConfig } from '@/lib/tools-config'
import { useToolPreferences } from '@/lib/tool-preferences'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Search, Heart, Clock, Grid2X2 } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { toolIconMap } from '@/components/tool-icons'
import { MoreSites } from '@/components/more-sites'

const categoryButtonClassName =
  'max-sm:h-auto max-sm:min-h-8 max-sm:min-w-0 max-sm:justify-start max-sm:whitespace-normal max-sm:break-words max-sm:px-2 max-sm:py-1 max-sm:text-start max-sm:text-xs'

export default function Home() {
  const t = useTranslations()
  const x = useTranslations('homeExtras')
  const n = useTranslations('catalogNavigation')
  const [params, setParams] = useSearchParams()
  const searchQuery = params.get('q') ?? ''
  const selectedCategory = params.get('category')
  const requestedView = params.get('view')
  const view = requestedView === 'favorites' || requestedView === 'recent' ? requestedView : 'all'
  const updateFilter = (key: string, value: string | null) => setParams(previous => {
    const next = new URLSearchParams(previous)
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete('page')
    return next
  }, { replace: true })
  const setSearchQuery = (value: string) => updateFilter('q', value)
  const setSelectedCategory = (value: string | null) => updateFilter('category', value)
  const { favorites, recent, storageAvailable, toggleFavorite, clearRecent } = useToolPreferences()
  const filteredTools = useMemo(() => {
    const candidates = view === 'all' ? allTools : visibleToolsForIds(view === 'recent' ? recent : favorites)
    const available = selectedCategory ? candidates.filter(tool => tool.category === selectedCategory) : candidates
    return searchTools(available, searchQuery, t, favorites, recent)
  }, [searchQuery, selectedCategory, t, favorites, recent, view])
  const pageSize = 36
  const pages = Math.max(1, Math.ceil(filteredTools.length / pageSize))
  const requestedPage = Number(params.get('page') ?? 1)
  const page = Math.min(pages, Math.max(1, Number.isSafeInteger(requestedPage) ? requestedPage : 1))
  const pageTools = filteredTools.slice((page - 1) * pageSize, page * pageSize)
  const changePage = (value: number) => setParams(previous => {
    const next = new URLSearchParams(previous)
    next.set('page', String(value))
    return next
  })
  const views = [
    { id: 'all', icon: Grid2X2 },
    { id: 'favorites', icon: Heart },
    { id: 'recent', icon: Clock },
  ] as const

  return (
    <section
      className="container mx-auto w-full space-y-5 p-2 md:space-y-6 md:p-6"
      data-testid="tool-home"
    >
      <header className="flex flex-col gap-4 border-b pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {searchQuery.trim() ? x('results') : x(view)}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
            {t('home.showing_tools', { count: filteredTools.length })}
          </p>
        </div>
        <div className="relative w-full md:max-w-lg">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            data-testid="tool-search"
            aria-label={x('search')}
            placeholder={x('searchExample')}
            // The client replaces the prerendered input after loading its locale.
            disabled={import.meta.env.SSR}
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            className="bg-background ps-10"
          />
        </div>
      </header>
      {!storageAvailable && (
        <p role="status" className="rounded-md border p-3 text-sm text-muted-foreground">{x('storageUnavailable')}</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label={t('home.all_tools')}
        >
          {views.map(({ id, icon: Icon }) => (
            <Button
              key={id}
              data-testid={`view-${id}`}
              variant={view === id ? 'default' : 'outline'}
              aria-pressed={view === id}
              onClick={() => setParams(previous => {
                const next = new URLSearchParams(previous)
                next.set('view', id)
                next.delete('category')
                next.delete('page')
                return next
              })}
            >
              <Icon className="me-2 size-4" />
              {x(id)}
              {id === 'favorites' && ` (${allTools.filter((tool) => favorites.includes(tool.id)).length})`}
            </Button>
          ))}
        </div>
        {view === 'recent' && recent.length > 0 && (
          <Button variant="ghost" onClick={clearRecent}>
            {x('clearRecent')}
          </Button>
        )}
      </div>
      <div
        className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap sm:gap-2"
        role="group"
        aria-label={t('home.all_categories')}
      >
        <Button
          size="sm"
          className={categoryButtonClassName}
          variant={selectedCategory === null ? 'secondary' : 'ghost'}
          aria-pressed={selectedCategory === null}
          onClick={() => setSelectedCategory(null)}
        >
          {t('home.all_categories')}
        </Button>
        {toolsConfig.map((category) => (
          <Button
            size="sm"
            key={category.id}
            className={categoryButtonClassName}
            data-testid={`category-${category.id}`}
            variant={selectedCategory === category.id ? 'secondary' : 'ghost'}
            aria-pressed={selectedCategory === category.id}
            onClick={() => setSelectedCategory(category.id)}
          >
            {t(category.nameKey)}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {pageTools.map((tool) => {
          const Icon = toolIconMap[tool.icon as keyof typeof toolIconMap]
          const saved = favorites.includes(tool.id)
          const name = t(tool.nameKey)
          return (
            <Card
              key={tool.id}
              data-testid={`tool-card-${tool.id}`}
              className="group relative h-full transition-colors hover:border-primary/50"
            >
              <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="rounded-lg bg-primary/10 p-2 text-primary">
                    {Icon && <Icon className="size-5" />}
                  </div>
                  <Link
                    href={tool.path}
                    className="font-semibold leading-snug after:absolute after:inset-0 after:rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                  >
                    {name}
                  </Link>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="relative z-10 size-8 shrink-0"
                  data-testid={`favorite-${tool.id}`}
                  aria-pressed={saved}
                  aria-label={x(saved ? 'removeFavorite' : 'addFavorite', {
                    name,
                  })}
                  onClick={() => toggleFavorite(tool.id)}
                >
                  <Heart
                    className={`size-4 ${saved ? 'fill-red-500 text-red-500' : 'text-muted-foreground'}`}
                  />
                </Button>
              </CardHeader>
              <CardContent>
                <CardDescription className="line-clamp-3 text-sm">
                  {t(tool.descriptionKey)}
                </CardDescription>
              </CardContent>
            </Card>
          )
        })}
      </div>
      {pages > 1 && (
        <nav aria-label={n('pagination')} className="flex flex-wrap items-center justify-center gap-4">
          <Button variant="outline" disabled={page === 1} onClick={() => changePage(page - 1)}>{n('previous')}</Button>
          <span role="status" className="text-sm tabular-nums text-muted-foreground">{n('page', { page, pages })}</span>
          <Button variant="outline" disabled={page === pages} onClick={() => changePage(page + 1)}>{n('next')}</Button>
        </nav>
      )}
      {filteredTools.length === 0 && (
        <p className="py-12 text-center text-muted-foreground" role="status">
          {searchQuery || selectedCategory
            ? t('home.no_tools_found')
            : view === 'favorites'
              ? x('emptyFavorites')
              : view === 'recent'
                ? x('emptyRecent')
                : t('home.no_tools_found')}
        </p>
      )}
      <MoreSites />
    </section>
  )
}

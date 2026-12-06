import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Search } from 'lucide-react'
import { useTranslations } from '@/i18n/compat'
import { Link } from '@/i18n/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { visibleTools as allTools } from '@/lib/tools-config'
import { recommendedToolIds, searchTools, visibleToolsForIds } from '@/lib/tool-discovery'
import { useToolPreferences } from '@/lib/tool-preferences'
export function ToolSearch() {
  const t = useTranslations(),
    x = useTranslations('expansion')
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState('')
  const { favorites, recent } = useToolPreferences()
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((value) => !value)
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [])
  const matches = useMemo(() => {
    if (!open) return []
    if (!query.trim()) return visibleToolsForIds([...new Set([...favorites, ...recent, ...recommendedToolIds])])
    return searchTools(allTools, query, t, favorites, recent)
  }, [open, query, t, favorites, recent])

  const hasQuery = Boolean(query.trim())
  const results = matches.slice(0, 6)
  function handleResultsKeys(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.nativeEvent.isComposing || !['ArrowUp', 'ArrowDown', 'Enter'].includes(event.key)) return
    const links = Array.from(listRef.current?.querySelectorAll('a') ?? [])
    if (!links.length) return
    if (event.key === 'Enter') {
      if (event.target === inputRef.current) {
        event.preventDefault()
        links[0].click()
      }
      return
    }
    const current = links.findIndex(link => link === event.target)
    if (current < 0 && event.target !== inputRef.current) return
    event.preventDefault()
    if (event.key === 'ArrowUp' && current === 0) inputRef.current?.focus()
    else {
      const next = event.key === 'ArrowDown'
        ? Math.min(current + 1, links.length - 1)
        : current < 0 ? links.length - 1 : current - 1
      links[next].focus()
    }
  }
  return (
    <>
      <Button
        variant="outline"
        className="px-2.5 sm:px-4"
        aria-label={x('searchTools')}
        onClick={() => setOpen(true)}
      >
        <Search className="size-4" />
        <span className="hidden sm:inline">{x('searchTools')}</span>
        <kbd className="hidden text-xs text-muted-foreground lg:inline">
          Ctrl / ⌘ K
        </kbd>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent onKeyDown={handleResultsKeys}>
          <DialogTitle>{x('searchTools')}</DialogTitle>
          <DialogDescription>{x('searchHint')}</DialogDescription>
          <Input
            ref={inputRef}
            autoFocus
            aria-label={x('searchTools')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div ref={listRef} className="max-h-[60vh] overflow-auto">
            {results.map((tool) => (
              <Link
                key={tool.id}
                href={tool.path}
                onClick={() => setOpen(false)}
                className="block rounded p-3 hover:bg-muted focus-visible:bg-muted"
              >
                <span className="font-medium">{t(tool.nameKey)}</span>
                <p className="text-sm text-muted-foreground">
                  {t(tool.descriptionKey)}
                </p>
              </Link>
            ))}
            {!results.length && <p role="status">{t('home.no_tools_found')}</p>}
          </div>
          {(!hasQuery || matches.length > results.length) && <Link href={hasQuery ? `/?q=${encodeURIComponent(query)}` : '/?view=all'} onClick={() => setOpen(false)} className="text-sm text-primary underline">
            {hasQuery ? t('catalogNavigation.allResults', { count: matches.length }) : t('homeExtras.all')}
          </Link>}
        </DialogContent>
      </Dialog>
    </>
  )
}

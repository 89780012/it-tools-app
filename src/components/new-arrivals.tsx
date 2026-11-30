import { ArrowUpRight, Sparkles } from 'lucide-react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Link } from '@/i18n/navigation'
import { visibleTools } from '@/lib/tools-config'
import releases from '@/lib/tool-releases.json'

const latestTools = releases.flatMap(release => {
  const tool = visibleTools.find(tool => tool.id === release.id)
  return tool ? [{ ...tool, releasedAt: release.releasedAt }] : []
}).slice(0, 3)

export function NewArrivals() {
  const t = useTranslations()
  const n = useTranslations('newArrivals')
  const locale = useLocale()
  if (!latestTools.length) return null

  return (
    <aside
      aria-labelledby="new-arrivals-title"
      data-testid="new-arrivals"
      className="order-last overflow-hidden rounded-2xl border border-amber-300/60 bg-amber-50/70 shadow-sm lg:absolute lg:right-0 lg:top-0 lg:w-80 dark:border-amber-700/60 dark:bg-amber-950/25"
    >
      <div className="border-b border-amber-200/70 px-4 py-3 dark:border-amber-800/60">
        <h2 id="new-arrivals-title" className="flex items-center gap-2 text-sm font-semibold text-amber-950 dark:text-amber-100">
          <Sparkles aria-hidden="true" className="size-4 text-amber-600 dark:text-amber-400" />
          {n('title')}
          <span className="ms-auto rounded-full bg-amber-200/60 px-2 py-0.5 text-[10px] tracking-wide dark:bg-amber-800/60">{n('badge')}</span>
        </h2>
        <p className="mt-1 text-xs text-amber-900/70 dark:text-amber-200/70">{n('subtitle')}</p>
      </div>
      <ul className="divide-y divide-amber-200/50 dark:divide-amber-800/40">
        {latestTools.map(tool => (
          <li key={tool.id}>
            <Link
              href={tool.path}
              className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-amber-100/80 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring dark:hover:bg-amber-900/30"
            >
              <div className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium" title={t(tool.nameKey)}>{t(tool.nameKey)}</span>
                <time dateTime={tool.releasedAt} className="mt-0.5 block text-xs text-muted-foreground">
                  {new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'Asia/Shanghai' }).format(new Date(tool.releasedAt))}
                </time>
              </div>
              <ArrowUpRight aria-label={n('open')} className="size-4 shrink-0 text-amber-700 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 dark:text-amber-400" />
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  )
}

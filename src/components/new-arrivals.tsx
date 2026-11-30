import { useEffect, useState } from 'react'
import { ArrowUpRight, ChevronDown, ChevronUp, Sparkles } from 'lucide-react'
import { useTranslations } from '@/i18n/compat'
import { Link } from '@/i18n/navigation'
import { visibleTools } from '@/lib/tools-config'
import releases from '@/lib/tool-releases.json'

const latestTools = releases.flatMap(release => {
  const tool = visibleTools.find(tool => tool.id === release.id)
  return tool ? [tool] : []
}).slice(0, 3)

function NoticeCat() {
  return (
    <svg viewBox="0 0 120 104" fill="none" aria-hidden="true" className="size-full drop-shadow-sm">
      {/* A little ginger cat peeks over the sign and holds its top edge. */}
      <path d="M88 88c29 3 29-24 17-28-8-3-14 4-10 11" stroke="#C87C39" strokeWidth="11" strokeLinecap="round" />
      <path d="M35 96V76c0-16 50-16 50 0v20" fill="#ECAA61" stroke="#754A31" strokeWidth="2.5" />
      <ellipse cx="60" cy="85" rx="16" ry="17" fill="#FFF1D5" />
      <path d="M29 38 24 9c-1-5 3-6 7-3l21 14c6-2 13-2 19 0L91 6c4-3 7-1 6 4l-4 28c7 9 7 22 0 31-12 15-53 16-66 0-7-9-6-23 2-31Z" fill="#F2B66D" stroke="#754A31" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="m31 16 3 20 13-11Z M90 16l-3 20-12-11Z" fill="#E88D85" />
      <path d="m55 22 2 10m8-10-2 10" stroke="#D78D43" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="60" cy="59" rx="23" ry="16" fill="#FFF1D5" />
      <path d="M38 48c3-4 7-4 10 0m24 0c3-4 7-4 10 0" stroke="#573B2B" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="34" cy="57" rx="6" ry="3.5" fill="#EF9B85" />
      <ellipse cx="86" cy="57" rx="6" ry="3.5" fill="#EF9B85" />
      <path d="M56 56h8l-4 4-4-4Z" fill="#A65E50" stroke="#A65E50" strokeLinejoin="round" />
      <path d="M60 60v3m0 0c-4 5-8 1-8 0m8 0c4 5 8 1 8 0" stroke="#754A31" strokeWidth="2" strokeLinecap="round" />
      <path d="m23 52-9-2m10 9-10 2m82-9 9-2m-9 9 10 2" stroke="#754A31" strokeWidth="2" strokeLinecap="round" />
      <rect x="27" y="85" width="21" height="16" rx="8" fill="#F8C789" stroke="#754A31" strokeWidth="2.5" />
      <rect x="72" y="85" width="21" height="16" rx="8" fill="#F8C789" stroke="#754A31" strokeWidth="2.5" />
      <path d="M34 94v5m7-5v5m38-5v5m7-5v5" stroke="#C58C55" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

export function NewArrivals() {
  const t = useTranslations()
  const n = useTranslations('newArrivals')
  const [open, setOpen] = useState(true)
  useEffect(() => {
    if (window.matchMedia('(max-width: 639px)').matches) setOpen(false)
  }, [])
  if (!latestTools.length) return null

  return (
    <aside
      aria-label={n('title')}
      data-testid="new-arrivals"
      className={`pointer-events-none fixed right-3 top-20 z-30 sm:right-6 ${open ? 'w-60' : 'w-20'}`}
    >
      <button
        type="button"
        aria-label={n(open ? 'collapse' : 'expand')}
        aria-expanded={open}
        aria-controls="new-arrivals-board"
        title={n(open ? 'collapse' : 'expand')}
        onClick={() => setOpen(value => !value)}
        className={`pointer-events-auto relative z-10 mx-auto block rounded-2xl transition-transform hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none ${open ? '-mb-3 h-24 w-28' : 'h-18 w-20'}`}
      >
        <NoticeCat />
        <span className="absolute -right-1 top-8 rounded-full border border-amber-300 bg-amber-50 p-1 text-amber-900 shadow-sm">
          {open ? <ChevronUp aria-hidden="true" className="size-3" /> : <ChevronDown aria-hidden="true" className="size-3" />}
        </span>
      </button>
      <div
        id="new-arrivals-board"
        hidden={!open}
        className="pointer-events-auto overflow-hidden rounded-xl border-2 border-[#d5ac70] bg-[#fff9eb] shadow-[0_8px_24px_-8px_rgba(105,65,25,0.3)] dark:border-amber-800 dark:bg-[#30271c]"
      >
        <h2 className="flex items-center justify-center gap-1.5 border-b border-amber-200/70 px-3 pb-2 pt-4 text-xs font-semibold text-amber-950 dark:border-amber-800/60 dark:text-amber-100">
          <Sparkles aria-hidden="true" className="size-3.5 text-amber-600 dark:text-amber-400" />
          {n('title')}
        </h2>
        <ul className="px-2 py-1">
          {latestTools.map(tool => (
            <li key={tool.id}>
              <Link
                href={tool.path}
                className="group flex min-h-10 items-center gap-2 rounded-md px-2 py-2 text-amber-950 transition-colors hover:bg-amber-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring dark:text-amber-100 dark:hover:bg-amber-900/50"
              >
                <span className="size-1 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-xs font-medium" title={t(tool.nameKey)}>{t(tool.nameKey)}</span>
                <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  )
}

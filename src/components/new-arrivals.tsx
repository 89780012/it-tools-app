import { useEffect, useRef, useState, type AnimationEvent, type CSSProperties } from 'react'
import { ArrowUpRight, Check, Sparkles } from 'lucide-react'
import { useTranslations } from '@/i18n/compat'
import { Link } from '@/i18n/navigation'
import { visibleTools } from '@/lib/tools-config'
import releases from '@/lib/tool-releases.json'
import './new-arrivals.css'

const latestTools = releases.flatMap(release => {
  const tool = visibleTools.find(tool => tool.id === release.id)
  return tool ? [tool] : []
}).slice(0, 3)

const acknowledgmentKey = 'it-tools:acknowledged-arrivals'
const releaseIds = latestTools.map(tool => tool.id).join(',')
type Phase = 'walking' | 'showing' | 'running' | 'resting' | 'opened'

function isAcknowledged() {
  try {
    return window.sessionStorage.getItem(acknowledgmentKey) === releaseIds
  } catch {
    return false
  }
}

function NoticeCat() {
  return (
    <svg viewBox="0 0 120 118" fill="none" aria-hidden="true" className="notice-cat-drawing">
      <g className="notice-cat-pose">
        <path className="notice-cat-tail" d="M81 89c24 9 35-9 29-20-4-8-14-3-12 3" stroke="#C87C39" strokeWidth="10" strokeLinecap="round" />
        <g stroke="#754A31" strokeWidth="2.5" fill="#F8C789">
          <ellipse className="notice-cat-step" cx="43" cy="104" rx="11" ry="8" />
          <ellipse className="notice-cat-step" cx="76" cy="104" rx="11" ry="8" />
        </g>
        <path d="M35 87c0-24 50-24 50 0v9c0 15-50 15-50 0Z" fill="#ECAA61" stroke="#754A31" strokeWidth="2.5" />
        <ellipse cx="60" cy="91" rx="14" ry="13" fill="#FFF1D5" />
        <g className="notice-cat-head">
          <path d="M29 38 24 9c-1-5 3-6 7-3l21 14c6-2 13-2 19 0L91 6c4-3 7-1 6 4l-4 28c7 9 7 22 0 31-12 15-53 16-66 0-7-9-6-23 2-31Z" fill="#F2B66D" stroke="#754A31" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="m31 16 3 20 13-11Z M90 16l-3 20-12-11Z" fill="#E88D85" />
          <path d="m55 22 2 10m8-10-2 10" stroke="#D78D43" strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="60" cy="59" rx="23" ry="16" fill="#FFF1D5" />
          <g className="notice-cat-eyes" fill="#573B2B">
            <ellipse cx="43" cy="47" rx="3.2" ry="4.4" />
            <ellipse cx="77" cy="47" rx="3.2" ry="4.4" />
          </g>
          <path className="notice-cat-sleepy-eyes" d="M38 48c3 3 7 3 10 0m24 0c3 3 7 3 10 0" stroke="#573B2B" strokeWidth="2.6" strokeLinecap="round" />
          <ellipse cx="34" cy="57" rx="6" ry="3.5" fill="#EF9B85" />
          <ellipse cx="86" cy="57" rx="6" ry="3.5" fill="#EF9B85" />
          <path d="M56 56h8l-4 4-4-4Z" fill="#A65E50" stroke="#A65E50" strokeLinejoin="round" />
          <path d="M60 60v3m0 0c-4 5-8 1-8 0m8 0c4 5 8 1 8 0" stroke="#754A31" strokeWidth="2" strokeLinecap="round" />
          <path d="m23 52-9-2m10 9-10 2m82-9 9-2m-9 9 10 2" stroke="#754A31" strokeWidth="2" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  )
}

const confettiColors = ['#fbb54d', '#ed7794', '#5bbeb5', '#aa90e8', '#f0d359']
const confettiPieces = Array.from({ length: 20 }, (_, index) => {
  const angle = (index / 19) * Math.PI
  const distance = 4.5 + (index % 5) * 1.25
  return {
    '--confetti-x': `${Math.cos(angle) * distance}rem`,
    '--confetti-y': `${-Math.sin(angle) * distance}rem`,
    '--confetti-spin': `${(index % 2 ? -1 : 1) * (160 + index * 21)}deg`,
    '--confetti-delay': `${(index % 5) * 25}ms`,
    backgroundColor: confettiColors[index % confettiColors.length],
  } as CSSProperties
})

export function NewArrivals({ autoAnnounce }: { autoAnnounce: boolean }) {
  const t = useTranslations()
  const n = useTranslations('newArrivals')
  const [phase, setPhase] = useState<Phase>('resting')
  const catButton = useRef<HTMLButtonElement>(null)
  const hasOfferedAnnouncement = useRef(false)

  useEffect(() => {
    if (!autoAnnounce || hasOfferedAnnouncement.current) return
    hasOfferedAnnouncement.current = true
    if (!isAcknowledged()) setPhase('walking')
  }, [autoAnnounce])

  if (!latestTools.length) return null

  const showing = phase === 'showing' || phase === 'opened'
  const moving = phase === 'walking' || phase === 'running'
  const catLabel = n(showing ? 'collapse' : 'expand')

  function openBoard() {
    hasOfferedAnnouncement.current = true
    setPhase('opened')
  }

  function acknowledge() {
    try {
      window.sessionStorage.setItem(acknowledgmentKey, releaseIds)
    } catch {
      // The pet still stays tucked away during navigation when storage is unavailable.
    }
    catButton.current?.focus({ preventScroll: true })
    setPhase(phase === 'showing' ? 'running' : 'resting')
  }

  function finishMovement(event: AnimationEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    if (phase === 'walking') setPhase('showing')
    if (phase === 'running') setPhase('resting')
  }

  return (
    <aside aria-label={n('title')} data-testid="new-arrivals" data-phase={phase} className="new-arrivals">
      <div className="new-arrivals-scene" onAnimationEnd={finishMovement}>
        {phase === 'running' && <div aria-hidden="true" className="notice-cat-dust" />}
        <div className="notice-cat-actor">
          {phase === 'walking' && (
            <div aria-hidden="true" className="notice-cat-carried-board">
              <Sparkles className="size-5" />
            </div>
          )}
          <button
            ref={catButton}
            type="button"
            aria-label={catLabel}
            aria-controls="new-arrivals-board"
            aria-expanded={showing}
            aria-disabled={moving || undefined}
            tabIndex={moving ? -1 : undefined}
            title={moving ? undefined : catLabel}
            onClick={showing ? acknowledge : phase === 'resting' ? openBoard : undefined}
            className="notice-cat-button focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <NoticeCat />
          </button>
          {(phase === 'walking' || phase === 'showing') && <div aria-hidden="true" className="notice-cat-paws" />}
        </div>
        {phase === 'showing' && (
          <div aria-hidden="true" className="new-arrivals-confetti" data-testid="new-arrivals-confetti">
            {confettiPieces.map((style, index) => <span key={index} style={style} />)}
          </div>
        )}
        <div
          id="new-arrivals-board"
          hidden={!showing}
          className="new-arrivals-board rounded-2xl border-2 border-[#d5ac70] bg-[#fff9eb] shadow-[0_16px_40px_-12px_rgba(83,49,21,0.45)] dark:border-amber-800 dark:bg-[#30271c]"
        >
          <h2 className="flex items-center justify-center gap-2 border-b border-amber-200/70 px-4 pb-3 pt-5 text-center text-base font-semibold text-amber-950 dark:border-amber-800/60 dark:text-amber-100">
            <Sparkles aria-hidden="true" className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            {n('title')}
          </h2>
          <ul className="px-3 py-2">
            {latestTools.map(tool => (
              <li key={tool.id}>
                <Link
                  href={tool.path}
                  className="flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 py-2 text-amber-950 transition-colors hover:bg-amber-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring dark:text-amber-100 dark:hover:bg-amber-900/50"
                >
                  <span className="size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                  <span className="min-w-0 flex-1 wrap-break-word text-sm font-medium" title={t(tool.nameKey)}>{t(tool.nameKey)}</span>
                  <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-amber-700 dark:text-amber-400" />
                </Link>
              </li>
            ))}
          </ul>
          <div className="border-t border-amber-200/70 p-3 dark:border-amber-800/60">
            <button
              type="button"
              onClick={acknowledge}
              className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#80451f] px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#693818] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:bg-amber-300 dark:text-amber-950 dark:hover:bg-amber-200"
            >
              <Check aria-hidden="true" className="size-4 shrink-0" />
              {n('confirm')}
            </button>
          </div>
        </div>
      </div>
    </aside>
  )
}

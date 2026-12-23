import React, { Suspense, lazy, useEffect, useMemo } from 'react'
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom'
import { LocaleProvider, isLocale, useTranslations } from '@/i18n/compat'
import { defaultLocale } from '@/i18n/config'
import { applySeoHead, getSeoHead } from '@/seo/metadata'
import { Header } from '@/components/header'
import { AppSidebar } from '@/components/app-sidebar'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/toaster'
import { TooltipProvider } from '@/components/ui/tooltip'
import { LoadingBar } from '@/components/loading-bar'
import { NavigationEvents } from '@/components/navigation-events'
import { NewArrivals } from '@/components/new-arrivals'
import Home from '@/app/[locale]/page'
import { toolsConfig } from '@/lib/tools-config'
import { recordRecentTool } from '@/lib/tool-preferences'

const Changelog = lazy(() => import('@/app/[locale]/changelog/page'))
const toolPageModules = import.meta.glob('./app/[locale]/tools/*/page.tsx')
const toolPages = Object.fromEntries(Object.entries(toolPageModules).map(([modulePath, loader]) => {
  const toolId = modulePath.split('/').at(-2)!
  return [toolId, lazy(loader as () => Promise<{ default: React.ComponentType }>)]
})) as Record<string, React.LazyExoticComponent<React.ComponentType>>
const toolIds = new Set(toolsConfig.flatMap(category => category.tools.map(tool => tool.id)))

function routeContext(pathname: string) {
  const segments = pathname.split('/').filter(Boolean)
  const locale = isLocale(segments[0]) ? segments.shift()! : defaultLocale
  const isLocalized = pathname.split('/').filter(Boolean).some(segment => isLocale(segment))
  const page = segments[0] === 'tools' ? 'tools' : segments[0] === 'changelog' ? 'changelog' : 'home'
  return { locale: locale as typeof defaultLocale, page, toolId: page === 'tools' ? segments[1] : undefined, isLocalized }
}

function SeoMetadata({ page, toolId, locale }: { page: string; toolId?: string; locale: string }) {
  const t = useTranslations()
  useEffect(() => {
    applySeoHead(getSeoHead(locale, page, toolId, t), locale)
  }, [locale, page, t, toolId])
  return null
}

function ToolLoading() {
  const t = useTranslations('workbench')
  return <p role="status" className="p-8 text-muted-foreground">{t('loadingTool')}</p>
}

function ChangelogHeading() {
  const t = useTranslations('changelog')
  return <h1 className="p-8 text-center text-4xl font-bold">{t('title')}</h1>
}

export function LocalizedApp({ initialMessages, pageComponent }: { initialMessages?: Record<string, unknown>; pageComponent?: React.ComponentType } = {}) {
  const location = useLocation()
  const navigate = useNavigate()
  const route = useMemo(() => routeContext(location.pathname), [location.pathname])
  const ToolPage = pageComponent ?? (route.toolId ? toolPages[route.toolId] : undefined)
  const ChangelogPage = pageComponent ?? Changelog
  const validTool = !!route.toolId && toolIds.has(route.toolId) && !!ToolPage
  const showArrivalsOnEntry = route.page === 'changelog' ||
    (route.page === 'home' && new URLSearchParams(location.search).get('view') === 'all')
  useEffect(() => {
    if (validTool && route.toolId) recordRecentTool(route.toolId)
  }, [validTool, route.toolId])
  const content = route.page === 'home'
    ? <Home />
    : route.page === 'changelog'
      ? <Suspense fallback={<ChangelogHeading />}><ChangelogPage /></Suspense>
      : validTool
        ? <Suspense fallback={<ToolLoading />}><ToolPage /></Suspense>
        : <NotFound onHome={() => navigate('/')} />

  useEffect(() => {
    if (!route.isLocalized && route.locale !== defaultLocale) {
      navigate(`/${route.locale}${location.pathname}`, { replace: true })
    }
  }, [location.pathname, navigate, route.isLocalized, route.locale])

  return (
    <LocaleProvider locale={route.locale} initialMessages={initialMessages}>
      <TooltipProvider key={route.locale}>
        <SidebarProvider>
          <SeoMetadata page={route.page} toolId={route.toolId} locale={route.locale} />
          <LoadingBar />
          <NavigationEvents />
          <AppSidebar />
          <SidebarInset>
            <Header toolId={validTool ? route.toolId : undefined} />
            <main className="min-h-[calc(100vh-var(--app-header-height))] overflow-auto p-4">{content}</main>
          </SidebarInset>
          <Toaster />
        </SidebarProvider>
      </TooltipProvider>
      <NewArrivals showOnEntry={showArrivalsOnEntry} />
    </LocaleProvider>
  )
}

function NotFound({ onHome }: { onHome: () => void }) {
  const t = useTranslations()
  return <section className="mx-auto max-w-xl py-20 text-center"><h1 className="text-3xl font-bold">404</h1><p className="mt-2 text-muted-foreground">{t('home.no_tools_found')}</p><button className="mt-6 underline" onClick={onHome}>{t('common.back_to_home')}</button></section>
}

export default function App() {
  return <BrowserRouter><LocalizedApp /></BrowserRouter>
}

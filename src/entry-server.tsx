import React from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { LocalizedApp } from './App'
import Changelog from '@/app/[locale]/changelog/page'
import { ThemeProvider } from '@/components/theme-provider'
import { getSeoHead } from '@/seo/metadata'
import { locales } from '@/i18n/config'
import { toolsConfig } from '@/lib/tools-config'
import { extendMessages } from '@/i18n/additions'

const pages = import.meta.glob('./app/[locale]/tools/*/page.tsx', { eager: true }) as Record<string, { default: React.ComponentType }>
const dictionaries = import.meta.glob('./i18n/messages/*.json', { eager: true, import: 'default' }) as Record<string, Record<string, unknown>>
export { locales, toolsConfig, getSeoHead }

function getBaseMessages(locale: string) {
  const base = dictionaries[`./i18n/messages/${locale}.json`]
  if (!base) throw new Error(`Missing locale: ${locale}`)
  return base
}

export function getMessages(locale: string) {
  return extendMessages(locale, getBaseMessages(locale))
}

export function render(url: string, locale: string, toolId?: string) {
  const toolComponent = toolId ? pages[`./app/[locale]/tools/${toolId}/page.tsx`]?.default : undefined
  if (toolId && !toolComponent) throw new Error(`Missing tool page: ${toolId}`)
  const pageComponent = url.endsWith('/changelog') ? Changelog : toolComponent
  return renderToString(
    <MemoryRouter initialEntries={[url]}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <LocalizedApp initialMessages={getBaseMessages(locale)} pageComponent={pageComponent} />
      </ThemeProvider>
    </MemoryRouter>,
  )
}

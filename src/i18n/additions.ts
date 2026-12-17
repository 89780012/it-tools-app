import { defaultLocale, type Locale } from './config'

type Messages = Record<string, unknown>
// Production resolves one additions module per locale. Keep the individual
// loaders in development, where editing a dictionary should stay granular.
const bundles = !import.meta.env.DEV && !import.meta.env.SSR
  ? import.meta.glob<Record<string, Messages>>('./locale-bundles/*.ts', { import: 'default' })
  : {}
const loaders = import.meta.env.DEV
  ? import.meta.glob<Messages>('./messages/*-additions/*.json', { import: 'default' })
  : {}
// Prerendering needs all locales synchronously. Production browsers load only
// the requested language, including on a cold visit to an English page.
const bundled = import.meta.env.SSR
  ? (import.meta.glob('./messages/*-additions/*.json', {
      eager: true,
      import: 'default',
    }) as Record<string, Messages>)
  : import.meta.env.DEV ? (import.meta.glob('./messages/*-additions/en.json', {
      eager: true,
      import: 'default',
    }) as Record<string, Messages>) : {}
const cache = new Map<string, Messages>()
const pending = new Map<string, Promise<void>>()
const prerenderMessages = import.meta.env.SSR ? new WeakMap<Messages, Map<string, Messages>>() : undefined

export function mergeMessages(base: Messages, extra: Messages): Messages {
  const result = { ...base }
  for (const [key, value] of Object.entries(extra)) {
    if (key === '__proto__' || key === 'prototype' || key === 'constructor')
      continue
    const previous = result[key]
    result[key] =
      value && typeof value === 'object' && !Array.isArray(value)
        ? mergeMessages(
            previous && typeof previous === 'object' && !Array.isArray(previous)
              ? (previous as Messages)
              : {},
            value as Messages,
          )
        : value
  }
  return result
}

function bundledFor(locale: string): Messages {
  const saved = cache.get(locale)
  if (saved) return saved
  const entries = Object.entries(bundled).filter(([path]) => path.endsWith(`/${locale}.json`))
  const messages = mergeGroups(entries)
  if (entries.length) cache.set(locale, messages)
  return messages
}

function mergeGroups(groups: ReadonlyArray<readonly [string, Messages]>): Messages {
  return [...groups].sort(([left], [right]) => left.localeCompare(right)).reduce(
    (combined, [, extra]) => mergeMessages(combined, extra),
    {} as Messages,
  )
}

export async function loadAdditionalMessages(
  locale: string | Locale,
): Promise<void> {
  if (cache.has(locale)) return
  if (import.meta.env.SSR || (import.meta.env.DEV && locale === defaultLocale)) {
    bundledFor(locale)
    return
  }
  const loading = pending.get(locale)
  if (loading) return loading
  const bundle = bundles[`./locale-bundles/${locale}.ts`]
  const groups = bundle
    ? bundle().then(messages => Object.entries(messages))
    : Promise.all(Object.entries(loaders)
      .filter(([path]) => path.endsWith(`/${locale}.json`))
      .map(async ([path, loader]) => [path, await loader()] as const))
  const operation = groups
    .then(entries => {
      cache.set(locale, mergeGroups(entries))
    })
    .finally(() => {
      pending.delete(locale)
    })
  pending.set(locale, operation)
  return operation
}

export function extendMessages(
  locale: string | Locale,
  base: Messages,
): Messages {
  if (!prerenderMessages) return mergeMessages(base, bundledFor(locale))

  // Pre-rendered routes share the same imported base dictionaries.
  let translations = prerenderMessages.get(base)
  if (!translations) {
    translations = new Map()
    prerenderMessages.set(base, translations)
  }
  const saved = translations.get(locale)
  if (saved) return saved
  const messages = mergeMessages(base, bundledFor(locale))
  translations.set(locale, messages)
  return messages
}

export function messageAtPath(messages: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (value, key) =>
        value && typeof value === 'object'
          ? (value as Messages)[key]
          : undefined,
      messages,
    )
}

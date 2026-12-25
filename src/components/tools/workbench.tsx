import { ToolSEOSection } from '@/components/seo/tool-seo-section'
import { useState, type ReactNode } from 'react'
import { Copy, Download } from 'lucide-react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

export function Workbench({
  toolId,
  children,
  local = true,
}: {
  toolId: string
  children: ReactNode
  local?: boolean
}) {
  const t = useTranslations()
  return (
    <div className="container mx-auto max-w-7xl space-y-6 p-2 md:p-6">
      <section data-tool={toolId} aria-labelledby={`${toolId}-title`} className="space-y-6">
        <header className="space-y-2 border-b pb-5">
          <h1 id={`${toolId}-title`} className="hyphens-auto wrap-anywhere text-2xl font-semibold tracking-tight md:text-3xl">
            {t(`tools.${toolId}.name`)}
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            {t(`tools.${toolId}.description`)}
          </p>
          {local && (
            <p className="text-xs text-muted-foreground">
              {t('workbench.local')}
            </p>
          )}
        </header>
        {children}
      </section>
      <ToolSEOSection toolId={toolId} className="mt-0 space-y-6" />
    </div>
  )
}

export function Field({
  label,
  htmlFor,
  children,
  hint,
}: {
  label: string
  htmlFor?: string
  children: ReactNode
  hint?: string
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function Panel({
  title,
  children,
  className,
}: {
  title: string
  children: ReactNode
  className?: string
}) {
  return (
    <Card className={cn('min-w-0', className)}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  )
}

export function ErrorMessage({ children }: { children: ReactNode }) {
  return children ? (
    <p
      role="alert"
      className="break-words rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
    >
      {children}
    </p>
  ) : null
}

export function downloadText(
  text: string,
  filename: string,
  type = 'text/plain;charset=utf-8',
) {
  downloadBlob(new Blob([text], { type }), filename)
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function Output({
  value,
  filename = 'result.txt',
  mimeType,
  label,
  allowEmpty = false,
  dir = 'ltr',
  fixedHeight = false,
  showPreview = true,
  actionsClassName,
  textareaClassName,
  copyError,
}: {
  value: string
  filename?: string
  mimeType?: string
  label?: string
  allowEmpty?: boolean
  dir?: 'ltr' | 'rtl' | 'auto'
  fixedHeight?: boolean
  showPreview?: boolean
  actionsClassName?: string
  textareaClassName?: string
  copyError?: string
}) {
  const t = useTranslations('workbench')
  const [notice, setNotice] = useState('')
  const outputLabel = label ?? t('output')
  return (
    <div className="space-y-3">
      {showPreview ? <label className="block space-y-2">
        <span className="text-sm font-medium">{outputLabel}</span>
        <Textarea
          aria-label={outputLabel}
          data-testid="tool-output"
          readOnly
          value={value}
          onKeyDown={event => {
            // Chromium can move a readonly textarea's caret without revealing
            // it. Keep document-boundary shortcuts reliable; Shift combinations
            // retain native selection behavior.
            if (!event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || !['Home', 'End'].includes(event.key)) return
            event.preventDefault()
            const target = event.currentTarget
            const start = event.key === 'Home'
            const caret = start ? 0 : target.value.length
            target.setSelectionRange(caret, caret)
            target.scrollTo({ top: start ? 0 : target.scrollHeight, behavior: 'instant' })
          }}
          className={cn('min-h-64 font-mono text-sm', fixedHeight && 'h-64 field-sizing-fixed', textareaClassName)}
          dir={dir}
        />
      </label> : <p className="text-sm font-medium">{outputLabel}</p>}
      <div role={showPreview ? undefined : 'group'} aria-label={showPreview ? undefined : outputLabel}
        className={cn('flex flex-wrap gap-2', actionsClassName)}>
        <Button
          type="button"
          variant="outline"
          disabled={!allowEmpty && !value}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value)
              setNotice(t('copied'))
            } catch {
              setNotice(copyError ?? t('copyError'))
            }
          }}
        >
          <Copy className="me-2 size-4" />
          {t('copy')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!allowEmpty && !value}
          onClick={() => downloadText(value, filename, mimeType)}
        >
          <Download className="me-2 size-4" />
          {t('download')}
        </Button>
        <span
          role="status"
          className="self-center text-xs text-muted-foreground"
        >
          {notice}
        </span>
      </div>
    </div>
  )
}

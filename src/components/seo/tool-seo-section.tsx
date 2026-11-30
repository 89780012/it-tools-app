"use client"

import { cn } from "@/lib/utils"
import { ToolIntroduction } from "./tool-introduction"
import { ToolFAQ } from "./tool-faq"
import { RelatedTools } from "./related-tools"
import { useTranslations } from "@/i18n/compat"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { ListOrdered } from "lucide-react"

interface ToolSEOSectionProps {
  toolId: string
  className?: string
  showIntroduction?: boolean
  showFAQ?: boolean
  showRelatedTools?: boolean
}

export function ToolSEOSection({
  toolId,
  className,
  showIntroduction = true,
  showFAQ = true,
  showRelatedTools = true,
}: ToolSEOSectionProps) {
  return (
    <section className={cn("space-y-8 mt-12", className)}>
      {/* 工具介绍和功能特性 */}
      {showIntroduction && (
        <ToolIntroduction toolId={toolId} />
      )}

      <ToolUsage toolId={toolId} />

      {/* 常见问题 */}
      {showFAQ && (
        <ToolFAQ toolId={toolId} />
      )}

      {/* 相关工具 */}
      {showRelatedTools && (
        <RelatedTools toolId={toolId} />
      )}
    </section>
  )
}

function ToolUsage({ toolId }: { toolId: string }) {
  const t = useTranslations()
  const steps = t.raw(`tools.${toolId}.usage`)
  if (!Array.isArray(steps) || steps.length === 0) return null

  return (
    <Card>
      <CardHeader>
        <h2 data-tool-help="usage-heading" className="text-2xl font-semibold tracking-tight flex items-center gap-2">
          <ListOrdered aria-hidden="true" className="size-5 shrink-0" />
          {t('seo.tool_usage')}
        </h2>
      </CardHeader>
      <CardContent>
        <ol className="list-decimal space-y-2 ps-5 text-muted-foreground leading-relaxed">
          {steps.map((step, index) => <li data-tool-help="step" key={index}>{step}</li>)}
        </ol>
      </CardContent>
    </Card>
  )
}

// 导出所有子组件以支持独立使用
export { ToolIntroduction, ToolFAQ, RelatedTools }

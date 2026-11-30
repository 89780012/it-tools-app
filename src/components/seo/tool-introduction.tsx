"use client"

import { useTranslations } from '@/i18n/compat'
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { BookOpen } from "lucide-react"

interface ToolIntroductionProps {
  toolId: string
  className?: string
}

export function ToolIntroduction({ toolId, className }: ToolIntroductionProps) {
  const t = useTranslations()

  // 获取工具的介绍和功能特性
  const introduction = t.raw(`tools.${toolId}.introduction`)
  const features = t.raw(`tools.${toolId}.features`)

  // 如果没有介绍内容，不渲染组件
  if (typeof introduction !== 'string' || !introduction.trim()) {
    return null
  }

  return (
    <Card className={className}>
      <CardHeader>
        <h2 data-tool-help="introduction-heading" className="text-2xl font-semibold tracking-tight flex items-center gap-2">
          <BookOpen aria-hidden="true" className="size-5 shrink-0" />
          {t('seo.tool_introduction')}
        </h2>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* 工具介绍 */}
        <p data-tool-help="introduction" className="text-muted-foreground leading-relaxed">
          {introduction}
        </p>

        {/* 功能特性 */}
        {Array.isArray(features) && features.length > 0 && (
          <div>
            <h3 className="text-lg font-semibold mb-3">
              {t('seo.tool_features')}
            </h3>
            <div className="grid gap-2">
              {features.map((feature, index) => (
                <div key={index} className="flex items-start gap-2">
                  <Badge variant="secondary" className="mt-0.5 px-2 py-1 text-xs">
                    {index + 1}
                  </Badge>
                  <span className="text-sm text-muted-foreground leading-relaxed">
                    {feature}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

"use client"

import { useTranslations } from '@/i18n/compat'
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { relatedToolsFor } from '@/lib/tool-discovery'
import { visibleTools, visibleToolsConfig as toolsConfig } from "@/lib/tools-config"
import { Link } from "@/i18n/navigation"
import { ExternalLink, Link as LinkIcon } from "lucide-react"

interface RelatedToolsProps {
  toolId: string
  className?: string
  maxItems?: number
}


export function RelatedTools({ toolId, className, maxItems = 6 }: RelatedToolsProps) {
  const t = useTranslations()

  const relatedTools = relatedToolsFor(toolId, maxItems)

  if (relatedTools.length === 0) {
    return null
  }


  return (
    <Card className={className}>
      <CardHeader>
        <h2 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
          <LinkIcon className="size-6 shrink-0" aria-hidden="true" />
          {t('seo.related_tools')}
        </h2>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {relatedTools.map((tool) => (
            <Link
              key={tool.id}
              href={tool.path}
              className="group min-w-0"
            >
              <div className="p-4 border rounded-lg hover:border-primary transition-colors h-full flex flex-col">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h3 className="font-medium text-sm group-hover:text-primary transition-colors line-clamp-2">
                    {t(tool.nameKey)}
                  </h3>
                  <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mt-0.5" />
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed mb-3 flex-1 line-clamp-2">
                  {t(tool.descriptionKey)}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <Badge variant="outline" className="min-w-0 max-w-full wrap-anywhere">
                    {t(toolsConfig.find(category => category.id === tool.category)!.nameKey)}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-auto min-h-6 max-w-full whitespace-normal wrap-anywhere px-2 py-1 text-start text-xs"
                    asChild
                  >
                    <span>{t('seo.try_now')}</span>
                  </Button>
                </div>
              </div>
            </Link>
          ))}
        </div>

        {/* 显示可用工具统计 */}
        <div className="mt-4 text-center text-xs text-muted-foreground">
          {t('seo.showing_tools', {
            current: relatedTools.length,
            total: visibleTools.length
          })}
        </div>
      </CardContent>
    </Card>
  )
}

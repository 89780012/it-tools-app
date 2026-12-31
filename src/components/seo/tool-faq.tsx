"use client"

import { useState, memo } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { ChevronDown, ChevronRight, CircleHelp } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { FAQItem } from "@/types/seo"

interface ToolFAQProps {
  toolId: string
  className?: string
}

function ToolFAQComponent({ toolId, className }: ToolFAQProps) {
  const t = useTranslations()
  const [openItems, setOpenItems] = useState<Set<number>>(new Set())

  // 获取FAQ数据
  const faq = t.raw(`tools.${toolId}.faq`)

  // 如果没有FAQ内容，不渲染组件
  if (!Array.isArray(faq) || faq.length === 0) {
    return null
  }
  const faqItems: FAQItem[] = faq

  const toggleItem = (index: number) => {
    const newOpenItems = new Set(openItems)
    if (openItems.has(index)) {
      newOpenItems.delete(index)
    } else {
      newOpenItems.add(index)
    }
    setOpenItems(newOpenItems)
  }

  const toggleAll = () => {
    if (openItems.size === faqItems.length) {
      // 全部收起
      setOpenItems(new Set())
    } else {
      // 全部展开
      setOpenItems(new Set(Array.from({ length: faqItems.length }, (_, i) => i)))
    }
  }

  return (
    <Card className={className}>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 data-tool-help="faq-heading" className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <CircleHelp aria-hidden="true" className="size-5 shrink-0" />
            {t('seo.frequently_asked_questions')}
          </h2>
          <Button
            variant="outline"
            size="sm"
            onClick={toggleAll}
            className="text-xs"
          >
            {openItems.size === faqItems.length ? t('seo.collapse') : t('seo.expand')}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {faqItems.map((item, index) => (
          <Collapsible
            key={index}
            open={openItems.has(index)}
            onOpenChange={() => toggleItem(index)}
          >
            <h3>
              <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 p-4 bg-muted/50 rounded-lg hover:bg-muted transition-colors text-start text-sm font-medium">
                <span data-tool-help="question">{item.question}</span>
                {openItems.has(index) ? (
                  <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
                ) : (
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />
                )}
              </CollapsibleTrigger>
            </h3>
            <CollapsibleContent forceMount className="pt-4 pb-2 px-4 data-[state=closed]:hidden">
              <p data-tool-help="answer" className="wrap-anywhere text-sm text-muted-foreground leading-relaxed">
                {item.answer}
              </p>
            </CollapsibleContent>
          </Collapsible>
        ))}
      </CardContent>
    </Card>
  )
}

// 使用React.memo优化渲染性能
export const ToolFAQ = memo(ToolFAQComponent)

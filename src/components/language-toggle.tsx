"use client"

import { Languages } from "lucide-react"
import { useLocation, useNavigate } from 'react-router-dom'
import { loadLocaleMessages, localePath, useLocale } from '@/i18n/compat';
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { usePathname } from '@/i18n/navigation';
import { setLocale } from '@/i18n/index';
import { Locale } from '@/i18n/config';
import { useTranslations } from '@/i18n/compat';

export function LanguageToggle() {
  const navigate = useNavigate()
  const pathname = usePathname()
  const { search, hash } = useLocation()
  const locale = useLocale()
  const t = useTranslations('common.languages');

  const switchLocale = async (newLocale: Locale) => {
    if (newLocale === locale) return;

    // 保存浏览器语言偏好
    await setLocale(newLocale);
    await loadLocaleMessages(newLocale);

    // 本地化 React Router 导航自动处理语言前缀
    navigate({ pathname: localePath(pathname, newLocale), search, hash });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon">
          <Languages className="h-[1.2rem] w-[1.2rem]" />
          <span className="sr-only">Toggle language</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
        <DropdownMenuItem
          onClick={() => switchLocale("zh")}
          className={locale === "zh" ? "bg-accent" : ""}
        >
          {t('zh')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => switchLocale("en")}
          className={locale === "en" ? "bg-accent" : ""}
        >
          {t('en')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => switchLocale("es")}
          className={locale === "es" ? "bg-accent" : ""}
        >
          {t('es')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => switchLocale("de")}
          className={locale === "de" ? "bg-accent" : ""}
        >
          {t('de')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => switchLocale("fr")}
          className={locale === "fr" ? "bg-accent" : ""}
        >
          {t('fr')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => switchLocale("it")}
          className={locale === "it" ? "bg-accent" : ""}
        >
          {t('it')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => switchLocale("pt")}
          className={locale === "pt" ? "bg-accent" : ""}
        >
          {t('pt')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => switchLocale("ru")}
          className={locale === "ru" ? "bg-accent" : ""}
        >
          {t('ru')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => switchLocale("ja")}
          className={locale === "ja" ? "bg-accent" : ""}
        >
          {t('ja')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => switchLocale("ko")}
          className={locale === "ko" ? "bg-accent" : ""}
        >
          {t('ko')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => switchLocale("ar")}
          className={locale === "ar" ? "bg-accent" : ""}
        >
          {t('ar')}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => switchLocale("hi")}
          className={locale === "hi" ? "bg-accent" : ""}
        >
          {t('hi')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

import { ArrowUpRight, Gamepad2, Images } from 'lucide-react'
import { useLocale } from '@/i18n/compat'
import type { Locale } from '@/i18n/config'

const copy = {
  zh: ['更多站点', '找聊天用的 GIF', '玩一局浏览器小游戏'],
  en: ['More sites', 'Find a GIF for your next chat', 'Play a quick browser game'],
  es: ['Más sitios', 'Encuentra un GIF para tu próximo chat', 'Juega una partida en el navegador'],
  de: ['Weitere Websites', 'Finde ein GIF für deinen nächsten Chat', 'Spiel eine Runde im Browser'],
  fr: ['Autres sites', 'Trouvez un GIF pour vos conversations', 'Lancez une partie dans votre navigateur'],
  it: ['Altri siti', 'Trova una GIF per la tua prossima chat', 'Fai una partita nel browser'],
  pt: ['Mais sites', 'Encontre um GIF para a próxima conversa', 'Jogue uma partida no navegador'],
  ru: ['Другие сайты', 'Найдите GIF для переписки', 'Сыграйте в браузере'],
  ja: ['関連サイト', 'チャットで使える GIF を探す', 'ブラウザーでミニゲームを遊ぶ'],
  ko: ['다른 사이트', '채팅에 쓸 GIF 찾기', '브라우저에서 미니 게임 즐기기'],
  ar: ['مواقع أخرى', 'اعثر على صورة GIF لمحادثتك القادمة', 'العب جولة سريعة في المتصفح'],
  hi: ['अन्य साइटें', 'अपनी अगली चैट के लिए GIF खोजें', 'ब्राउज़र में एक छोटा गेम खेलें'],
} satisfies Record<Locale, [string, string, string]>

const arcadeLocales: ReadonlySet<Locale> = new Set(['zh', 'en', 'es', 'de', 'fr', 'pt', 'ja', 'ko'])

export function MoreSites() {
  const locale = useLocale()
  const arcadeLocale = arcadeLocales.has(locale) ? locale : 'en'
  const [heading, memeDescription, arcadeDescription] = copy[locale]
  const sites = [
    { name: 'Meme Club', description: memeDescription, href: `https://memegallery.org/${locale}/`, icon: Images },
    { name: 'PlayArcade', description: arcadeDescription, href: `https://aiplayarcade.com/${arcadeLocale}/`, icon: Gamepad2 },
  ]

  return (
    <section aria-labelledby="more-sites-title" className="space-y-3 border-t pt-5">
      <h2 id="more-sites-title" className="text-lg font-semibold">{heading}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {sites.map(({ name, description, href, icon: Icon }) => (
          <a key={name} href={href} className="flex items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
            <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            <span className="flex-1">
              <span className="block font-semibold">{name}</span>
              <span className="block text-sm text-muted-foreground">{description}</span>
            </span>
            <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </a>
        ))}
      </div>
    </section>
  )
}

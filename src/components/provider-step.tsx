import { Check, ChevronDown, CreditCard, ExternalLink, Gift, Globe, KeyRound, ShieldAlert, Sparkles, Wallet } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { LangMeter } from '@/components/lang-meter'
import { ButtonLink } from '@/components/ui/button'
import { Badge, Tabs } from '@/components/ui/misc'
import { store } from '@/lib/storage'
import { cn } from '@/lib/utils'
import { providers } from '@/providers'
import type { Provider } from '@/providers/types'
import { t, type Text, tf, tx } from '@/lib/i18n'
import { CARD_TEXT } from '@/providers/langs'

type Filter = 'all' | 'ru-en' | 'kk' | 'nocard'

const FILTERS: { value: Filter; label: Text }[] = [
  { value: 'all', label: t('Все', 'All') },
  { value: 'ru-en', label: 'RU + EN' },
  { value: 'kk', label: 'Қазақша' },
  { value: 'nocard', label: t('Без карты', 'No card') },
]

const RECOMMENDED = 'groq'
const NARROW = '(max-width: 480px)'
const watchNarrow = (change: () => void) => {
  const q = matchMedia(NARROW)
  q.addEventListener('change', change)
  return () => q.removeEventListener('change', change)
}
const SHORT_LIST = 4

function matches(p: Provider, f: Filter) {
  if (f === 'ru-en') return p.tags.includes('ru-en')
  if (f === 'kk') return p.tags.includes('kk')
  if (f === 'nocard') return p.card === 'no'
  return true
}

export function ProviderPicker({
  value,
  onChange,
  disabled,
}: {
  value: string
  onChange: (id: string) => void
  disabled?: boolean
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const [expanded, setExpanded] = useState(false)
  const narrow = useSyncExternalStore(watchNarrow, () => matchMedia(NARROW).matches, () => false)
  const all = providers.filter((p) => matches(p, filter))
  const collapsed = filter === 'all' && !expanded
  const shortList = all.slice(0, SHORT_LIST)
  // The chosen service always stays visible, even when the list is folded.
  const list = collapsed ? (shortList.some((p) => p.id === value) ? shortList : [...shortList, ...all.filter((p) => p.id === value)]) : all
  const hidden = all.length - list.length

  return (
    <div className="space-y-4">
      <div className="no-scrollbar -mx-1 overflow-x-auto px-1 py-1">
        <Tabs
          label={tx(t('Фильтр сервисов', 'Filter services'))}
          size={narrow ? 'sm' : 'md'}
          value={filter}
          onValueChange={setFilter}
          items={FILTERS.map((f) => ({ value: f.value, label: tx(f.label) }))}
        />
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {list.map((p) => {
          const active = p.id === value
          const hasKey = !!store.getKey(p.id)
          return (
            <button
              key={p.id}
              type="button"
              disabled={disabled}
              onClick={() => onChange(p.id)}
              aria-pressed={active}
              className={cn(
                'group relative flex flex-col gap-2.5 rounded-3xl border p-4 text-left transition-all outline-none focus-visible:ring-4 focus-visible:ring-brand/20 disabled:opacity-60',
                active
                  ? 'border-brand/50 bg-white shadow-[0_10px_30px_-14px_rgb(107_75_255/0.55)] ring-1 ring-brand/40 dark:bg-white/[0.08]'
                  : 'border-foreground/[0.07] bg-white/55 hover:-translate-y-0.5 hover:border-brand/25 hover:bg-white/90 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                    {p.name}
                    {p.id === RECOMMENDED && (
                      <Badge variant="brand" className="py-0 text-[11px]">
                        <Sparkles /> {tx(t('советуем', 'top pick'))}
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">{tx(p.vendor)}</div>
                </div>
                <span
                  className={cn(
                    'flex size-6 shrink-0 items-center justify-center rounded-full border transition-all',
                    active ? 'border-transparent bg-brand text-white' : 'border-foreground/15 text-transparent',
                  )}
                >
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
              </div>
              <div className="line-clamp-2 text-sm leading-snug text-muted-foreground">{tx(p.tagline)}</div>
              <LangMeter provider={p} />
              <div className="flex flex-wrap gap-1">
                <Badge variant="success">
                  <Gift /> {tx(p.free)}
                </Badge>
                {p.card === 'no' && <Badge variant="secondary">{tx(t('без карты', 'no card'))}</Badge>}
                {hasKey && (
                  <Badge variant="brand">
                    <KeyRound /> {tx(t('ключ есть', 'key saved'))}
                  </Badge>
                )}
                {p.cors === 'no' && <Badge variant="warning">{tx(t('нужен прокси', 'needs proxy'))}</Badge>}
              </div>
            </button>
          )
        })}
      </div>
      {collapsed && hidden > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="mx-auto flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium text-brand transition-colors hover:bg-brand/[0.08]"
        >
          {tf(t('Показать ещё {n}', 'Show {n} more'), { n: hidden })} <ChevronDown className="size-4" />
        </button>
      )}
      {list.length === 0 && <p className="text-sm text-muted-foreground">{tx(t('Нет сервисов под этот фильтр.', 'No services match this filter.'))}</p>}
    </div>
  )
}

export function ProviderDetails({ provider }: { provider: Provider }) {
  return (
    <div className="space-y-4 text-sm">
      <p className="leading-relaxed text-muted-foreground">{tx(provider.description)}</p>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="rounded-2xl bg-success/[0.08] p-3.5">
          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-success">
            <Gift className="size-3.5" /> {tx(t('Бесплатно', 'Free'))}
          </div>
          <div className="font-medium">{tx(provider.free)}</div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <CreditCard className="size-3.5" /> {tx(t('Карта', 'Card'))}: {tx(CARD_TEXT[provider.card])}
          </div>
        </div>
        <div className="rounded-2xl bg-foreground/[0.04] p-3.5">
          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Wallet className="size-3.5" /> {tx(t('Если закончится', 'When it runs out'))}
          </div>
          <div className="leading-snug">{tx(provider.pricing)}</div>
        </div>
      </div>

      <details className="group rounded-2xl bg-foreground/[0.03] px-3.5 py-3">
        <summary className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
          {tx(t('Ограничения', 'Limits'))}
          <ChevronDown className="chev size-4 transition-transform" />
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
          {provider.limits.map((l) => (
            <li key={tx(l)}>{tx(l)}</li>
          ))}
        </ul>
      </details>

      <KeyGuide provider={provider} />

      {provider.cors !== 'yes' && <CorsNote provider={provider} />}
    </div>
  )
}

/** Step-by-step: how to get a key for this service. */
export function KeyGuide({ provider, defaultOpen = true }: { provider: Provider; defaultOpen?: boolean }) {
  return (
    <div className="rounded-3xl border border-brand/15 bg-gradient-to-b from-brand/[0.06] to-transparent p-4">
      <div className="mb-3 flex items-center gap-2 font-semibold">
        <span className="flex size-7 items-center justify-center rounded-full bg-brand/12 text-brand">
          <KeyRound className="size-3.5" />
        </span>
        {tx(t('Как получить ключ', 'How to get a key'))}
        <span className="ml-auto text-xs font-normal text-muted-foreground">{tx(t('~1 минута', '~1 minute'))}</span>
      </div>
      {defaultOpen && (
        <ol className="space-y-2.5">
          {provider.keySteps.map((s, i) => (
            <li key={tx(s)} className="flex gap-3 leading-relaxed">
              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground/[0.07] text-[11px] font-semibold">
                {i + 1}
              </span>
              <span className="min-w-0">
                <Linkify text={tx(s)} />
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <ButtonLink href={provider.keyUrl} size="sm">
          <KeyRound /> {tx(t('Открыть страницу ключей', 'Open the keys page'))}
        </ButtonLink>
        <ButtonLink href={provider.signupUrl} size="sm" variant="outline">
          <ExternalLink /> {tx(t('Регистрация', 'Sign up'))}
        </ButtonLink>
        <ButtonLink href={provider.docsUrl} size="sm" variant="ghost">
          <Globe /> {tx(t('Документация', 'Docs'))}
        </ButtonLink>
      </div>
    </div>
  )
}

export function CorsNote({ provider }: { provider: Provider }) {
  return (
    <div className="flex gap-2.5 rounded-2xl border border-warning/30 bg-warning/[0.07] p-3.5 text-xs leading-relaxed">
      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" />
      <div>
        {provider.cors === 'no'
          ? tx(
              t(
                'Этот сервис не пускает запросы прямо из браузера. Нужен свой маленький прокси — бесплатный, инструкция в «Настройках».',
                'This service does not accept requests straight from a browser. You need your own tiny proxy — free, see Settings.',
              ),
            )
          : tx(
              t(
                'Если увидите ошибку сети — включите прокси в «Настройках».',
                'If you see a network error, turn on the proxy in Settings.',
              ),
            )}
      </div>
    </div>
  )
}

/** Превращает URL в тексте шагов в ссылки. */
export function Linkify({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s)»,]+)/g)
  return (
    <>
      {parts.map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="font-medium text-brand underline underline-offset-4 break-all">
            {part.replace(/^https?:\/\//, '')}
          </a>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  )
}

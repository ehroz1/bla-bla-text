import { Check, ChevronDown, ExternalLink, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { ButtonLink } from '@/components/ui/button'
import { store } from '@/lib/storage'
import { cn } from '@/lib/utils'
import { providers } from '@/providers'
import type { Provider } from '@/providers/types'
import { t, tf, tx } from '@/lib/i18n'
import { CARD_SIMPLE, simpleFree, simpleHint } from '@/providers/simple'

const RECOMMENDED = 'groq'
const SHORT_LIST = 4

/** An iOS-style grouped list: one row per service, plain words, a check on the chosen one. */
export function ProviderPicker({
  value,
  onChange,
  disabled,
}: {
  value: string
  onChange: (id: string) => void
  disabled?: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const short = providers.slice(0, SHORT_LIST)
  const list = expanded ? providers : short.some((p) => p.id === value) ? short : [...short, ...providers.filter((p) => p.id === value)]
  const hidden = providers.length - list.length

  return (
    <div className="overflow-hidden rounded-2xl bg-foreground/[0.035] dark:bg-white/[0.05]">
      {list.map((p, i) => {
        const active = p.id === value
        const hasKey = !!store.getKey(p.id)
        return (
          <button
            key={p.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(p.id)}
            aria-pressed={active}
            className="relative flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors outline-none hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.05] active:bg-foreground/[0.06] disabled:opacity-60"
          >
            {i > 0 && <span aria-hidden className="absolute top-0 right-0 left-4 h-px bg-border" />}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold">{p.name}</span>
                {p.id === RECOMMENDED && <span className="text-xs font-medium text-brand">{tx(t('Рекомендуем', 'Recommended'))}</span>}
              </div>
              <div className="mt-0.5 text-sm leading-snug text-muted-foreground">{tx(simpleHint(p.id, p.tagline))}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                {tx(simpleFree(p.id, p.free))} · {tx(CARD_SIMPLE[p.card])}
                {hasKey && <span className="text-success"> · {tx(t('ключ сохранён', 'key saved'))}</span>}
              </div>
            </div>
            <Check className={cn('size-5 shrink-0 text-brand transition-opacity', active ? 'opacity-100' : 'opacity-0')} strokeWidth={2.6} />
          </button>
        )
      })}
      {hidden > 0 && (
        <div className="relative flex justify-center px-4 py-3">
          <span aria-hidden className="absolute top-0 right-0 left-4 h-px bg-border" />
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand/10 px-4 text-sm font-semibold text-brand transition-colors hover:bg-brand/15"
          >
            {tf(t('Показать ещё {n}', 'Show {n} more'), { n: hidden })} <ChevronDown className="size-4" />
          </button>
        </div>
      )}
    </div>
  )
}

/** The chosen service as one row, with a way to change it: most people keep the recommended one. */
export function ProviderSummary({ provider, onEdit, disabled }: { provider: Provider; onEdit: () => void; disabled?: boolean }) {
  const hasKey = !!store.getKey(provider.id)
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-foreground/[0.035] px-4 py-3.5 dark:bg-white/[0.05]">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-semibold">{provider.name}</span>
          {provider.id === RECOMMENDED && <span className="text-xs font-medium text-brand">{tx(t('Рекомендуем', 'Recommended'))}</span>}
        </div>
        <div className="mt-0.5 text-sm leading-snug text-muted-foreground">
          {tx(simpleFree(provider.id, provider.free))} · {tx(CARD_SIMPLE[provider.card])}
          {hasKey && <span className="text-success"> · {tx(t('ключ сохранён', 'key saved'))}</span>}
        </div>
      </div>
      <button
        type="button"
        onClick={onEdit}
        disabled={disabled}
        className="h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold text-brand transition-colors hover:bg-brand/10 disabled:opacity-50"
      >
        {tx(t('Изменить', 'Change'))}
      </button>
    </div>
  )
}

/** Step-by-step: how to get a key for this service. */
export function KeyGuide({ provider, defaultOpen = true }: { provider: Provider; defaultOpen?: boolean }) {
  return (
    <div className="rounded-2xl bg-foreground/[0.035] p-4 dark:bg-white/[0.05]">
      <div className="mb-3 flex items-center gap-2 font-semibold">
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
          {tx(t('Получить ключ', 'Get a key'))} <ExternalLink />
        </ButtonLink>
      </div>
    </div>
  )
}

export function CorsNote({ provider }: { provider: Provider }) {
  return (
    <div className="flex gap-2.5 rounded-2xl bg-warning/[0.1] p-3.5 text-xs leading-relaxed">
      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" />
      <div>
        {provider.cors === 'no'
          ? tx(
              t(
                'Этому сервису нужна дополнительная настройка. Если вы не уверены — выберите другой сервис.',
                'This service needs an extra setup step. If you are not sure, pick another service.',
              ),
            )
          : tx(
              t(
                'Если появится ошибка соединения — попробуйте другой сервис.',
                'If you see a connection error, try another service.',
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
          <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="font-medium text-brand break-all">
            {part.replace(/^https?:\/\//, '')}
          </a>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  )
}

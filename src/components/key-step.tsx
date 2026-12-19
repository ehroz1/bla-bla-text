import { Check, ChevronDown, Eye, EyeOff, Gauge, KeyRound, Loader2, Lock, Trash2 } from 'lucide-react'
import { KeyGuide } from '@/components/provider-step'
import { cn } from '@/lib/utils'
import { useState } from 'react'
import { Button, ButtonLink } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { Progress } from '@/components/ui/misc'
import { store, usageThisMonth, usageToday } from '@/lib/storage'
import { formatDuration } from '@/lib/utils'
import type { LimitInfo, Provider } from '@/providers/types'
import { t, tf, tx } from '@/lib/i18n'
import { L_THIS_MONTH } from '@/providers/langs'

export function KeyStep({
  provider,
  apiKey,
  onKey,
  fetchFn,
  disabled,
}: {
  provider: Provider
  apiKey: string
  onKey: (k: string) => void
  fetchFn: typeof fetch
  disabled?: boolean
}) {
  const [show, setShow] = useState(false)
  const [guide, setGuide] = useState(false)
  // A saved key folds into one line; "Change" opens the field again.
  const [editing, setEditing] = useState(!apiKey)
  const limits = apiKey && (
    <details className="group">
      <summary className="flex w-fit cursor-pointer items-center gap-1.5 rounded-full px-1 text-sm font-medium text-brand">
        <Gauge className="size-4" /> {tx(t('Сколько ещё осталось?', 'How much is left?'))}
        <ChevronDown className="chev size-4 transition-transform" />
      </summary>
      <div className="mt-3">
        <LimitsPanel provider={provider} apiKey={apiKey} fetchFn={fetchFn} compact />
      </div>
    </details>
  )

  if (apiKey && !editing) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3 rounded-2xl bg-foreground/[0.035] px-4 py-3 dark:bg-white/[0.05]">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
            <Check className="size-4" strokeWidth={3} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{tx(t('Ключ сохранён', 'Key saved'))}</div>
            <div className="truncate font-mono text-xs text-muted-foreground">
              {apiKey.slice(0, 4)}••••••••{apiKey.slice(-4)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditing(true)}
            disabled={disabled}
            className="h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold text-brand transition-colors hover:bg-brand/10 disabled:opacity-50"
          >
            {tx(t('Изменить', 'Change'))}
          </button>
        </div>
        {limits}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {!apiKey && (
        <div className="flex flex-col gap-3 rounded-2xl bg-foreground/[0.035] p-4 sm:flex-row sm:items-center dark:bg-white/[0.05]">
          <div className="flex-1 text-sm leading-relaxed">
            <div className="font-semibold">{tx(t('Ещё нет ключа? Это бесплатно', 'No key yet? It is free'))}</div>
            <div className="text-muted-foreground">
              {provider.card === 'no'
                ? tx(t('Регистрация без банковской карты, около минуты.', 'Sign up without a bank card, about a minute.'))
                : tx(t('Регистрация около минуты.', 'Sign up takes about a minute.'))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={provider.keyUrl} size="sm">
              <KeyRound /> {tx(t('Получить ключ', 'Get a key'))}
            </ButtonLink>
            <Button size="sm" variant="outline" onClick={() => setGuide((g) => !g)}>
              {guide ? tx(t('Скрыть шаги', 'Hide steps')) : tx(t('Пошагово', 'Step by step'))}
            </Button>
          </div>
        </div>
      )}
      {!apiKey && guide && <KeyGuide provider={provider} />}

      <div className="grid gap-2">
        <Label htmlFor="api-key" className="sr-only">
          {tx(t('Ключ', 'Key'))} {provider.name}
        </Label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Input
              id="api-key"
              type={show ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              placeholder={tx(t('Вставьте ключ сюда', 'Paste your key here'))}
              value={apiKey}
              disabled={disabled}
              onChange={(e) => {
                const k = e.target.value.trim()
                onKey(k)
                store.setKey(provider.id, k)
              }}
              className={cn('pr-11 font-mono placeholder:font-sans', apiKey && 'border-success/40')}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
              aria-label={show ? tx(t('Скрыть ключ', 'Hide key')) : tx(t('Показать ключ', 'Show key'))}
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {apiKey && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={tx(t('Удалить ключ', 'Delete key'))}
              title={tx(t('Удалить ключ из браузера', 'Delete the key from this browser'))}
              onClick={() => {
                onKey('')
                store.setKey(provider.id, '')
              }}
            >
              <Trash2 />
            </Button>
          )}
          {apiKey && (
            <Button onClick={() => setEditing(false)} disabled={disabled}>
              {tx(t('Готово', 'Done'))}
            </Button>
          )}
        </div>
        <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {apiKey
              ? tf(t('Ключ сохранён в этом браузере. Он уходит только в {v}.', 'Key saved in this browser. It is sent only to {v}.'), { v: tx(provider.vendor) })
              : tf(t('Хранится только в этом браузере и уходит только в {v}.', 'Kept only in this browser and sent only to {v}.'), { v: tx(provider.vendor) })}
          </span>
        </p>
      </div>
      {limits}
    </div>
  )
}

export function LimitsPanel({
  provider,
  apiKey,
  fetchFn,
  compact,
}: {
  provider: Provider
  apiKey: string
  fetchFn: typeof fetch
  compact?: boolean
}) {
  const [state, setState] = useState<{ loading?: boolean; info?: LimitInfo; error?: string }>({})
  const month = usageThisMonth(provider.id)
  const today = usageToday(provider.id)

  async function check() {
    setState({ loading: true })
    const ctl = new AbortController()
    try {
      const info = await provider.checkLimits!({ apiKey, fetch: fetchFn, signal: ctl.signal })
      setState({ info })
    } catch (e) {
      setState({ error: (e as Error).message })
    }
  }

  return (
    <div className="space-y-3 rounded-2xl bg-foreground/[0.035] p-4 text-sm dark:bg-white/[0.05]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          <Gauge className="size-4" /> {tx(t('Остаток', 'Balance'))}
        </div>
        {provider.checkLimits ? (
          <Button size="sm" variant="outline" disabled={!apiKey || state.loading} onClick={check}>
            {state.loading ? <Loader2 className="animate-spin" /> : <KeyRound />}
            {tx(t('Проверить', 'Check'))}
          </Button>
        ) : (
          <ButtonLink size="sm" variant="outline" href={provider.keyUrl}>
            {tx(t('Посмотреть на сайте сервиса', 'See on the service site'))}
          </ButtonLink>
        )}
      </div>

      {!compact && (
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-card p-2.5">
            <div className="text-muted-foreground">{tx(t('Сегодня', 'Today'))}</div>
            <div className="mt-0.5 font-medium">
              {formatDuration(today.seconds)} · {tf(t('{n} файл(ов)', '{n} file(s)'), { n: today.requests })}
            </div>
          </div>
          <div className="rounded-xl bg-card p-2.5">
            <div className="text-muted-foreground">{tx(L_THIS_MONTH)}</div>
            <div className="mt-0.5 font-medium">
              {formatDuration(month.seconds)} · {tf(t('{n} файл(ов)', '{n} file(s)'), { n: month.requests })}
            </div>
          </div>
        </div>
      )}

      {state.error && <div className="text-xs text-destructive">{state.error}</div>}
      {state.info && (
        <div className="space-y-2">
          {state.info.items.map((it) => (
            <div key={it.label} className="space-y-1">
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-muted-foreground">{it.label}</span>
                <span className="font-medium tabular-nums">{it.value}</span>
              </div>
              {it.progress != null && <Progress value={it.progress * 100} className="h-1.5" />}
            </div>
          ))}
          {state.info.note && <p className="text-xs text-muted-foreground">{state.info.note}</p>}
        </div>
      )}

      {!compact && (
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
          {provider.limits.map((l) => (
            <li key={tx(l)}>{tx(l)}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

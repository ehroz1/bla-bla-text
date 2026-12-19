import { Check, Copy, Download, Eye, EyeOff, Loader2, RefreshCw, Sparkles, Square, Trash2, Wand2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button, ButtonLink } from '@/components/ui/button'
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input'
import { Alert, AlertDescription, Badge, Progress, Switch } from '@/components/ui/misc'
import { download } from '@/lib/export'
import { t, tf, tx } from '@/lib/i18n'
import { CHUNKABLE, FREE_ROUTER, PRESETS, checkKey, completeWithFallback, listModels, splitText, type EditPrefs, type LlmModel } from '@/lib/openrouter'
import { store } from '@/lib/storage'

const KEY_ID = 'openrouter'

// Список моделей общий для всех панелей на странице и живёт до перезагрузки.
let modelsCache: Promise<LlmModel[]> | null = null
function loadModels(force = false) {
  if (!modelsCache || force) modelsCache = listModels().catch((e) => ((modelsCache = null), Promise.reject(e)))
  return modelsCache
}

/** Панель AI-правки текста через OpenRouter. Результат показывается отдельно и применяется по кнопке. */
export function AiEditPanel({ text, baseName, onApply }: { text: string; baseName: string; onApply: (text: string) => void }) {
  const [key, setKey] = useState(() => store.getKey(KEY_ID))
  const [showKey, setShowKey] = useState(false)
  const [prefs, setPrefsState] = useState<EditPrefs>(() => store.getEditPrefs())
  const [models, setModels] = useState<LlmModel[]>([])
  const [modelsError, setModelsError] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number; model: string } | null>(null)
  const [error, setError] = useState('')
  const [output, setOutput] = useState('')
  const [usedModels, setUsedModels] = useState<string[]>([])
  const [copied, setCopied] = useState(false)
  const [keyInfo, setKeyInfo] = useState('')
  const abortRef = useRef<AbortController | null>(null)

  const setPrefs = (p: Partial<EditPrefs>) =>
    setPrefsState((prev) => {
      const next = { ...prev, ...p }
      store.setEditPrefs(next)
      return next
    })

  const refreshModels = (force = false) => {
    setModelsError('')
    loadModels(force).then(setModels, (e) => setModelsError((e as Error).message))
  }
  useEffect(() => {
    loadModels().then(setModels, (e) => setModelsError((e as Error).message))
    return () => abortRef.current?.abort()
  }, [])

  const free = models.filter((m) => m.free)
  const shown = prefs.freeOnly ? free : models
  // Выбранная модель может пропасть из списка (бесплатные модели приходят и уходят).
  const modelKnown = !models.length || models.some((m) => m.id === prefs.model)
  const preset = PRESETS.find((p) => p.id === prefs.preset) ?? PRESETS[0]
  const system = preset.id === 'custom' ? prefs.custom.trim() : preset.prompt
  const canRun = !!key && !!text.trim() && !!system && !busy

  async function run() {
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setBusy(true)
    setError('')
    setOutput('')
    setUsedModels([])
    // Порядок попыток: выбранная модель, затем роутер бесплатных и ещё пара бесплатных моделей.
    const fallbacks = [prefs.model, ...(models.find((m) => m.id === prefs.model)?.free === false ? [] : [FREE_ROUTER, ...free.slice(0, 4).map((m) => m.id)])]
    const chunks = CHUNKABLE.has(preset.id) ? splitText(text) : [text]
    const used = new Set<string>()
    const parts: string[] = []
    try {
      for (let i = 0; i < chunks.length; i++) {
        setProgress({ done: i, total: chunks.length, model: prefs.model })
        const r = await completeWithFallback({
          key,
          models: fallbacks,
          system,
          text: chunks[i],
          signal: ctrl.signal,
          onModel: (m) => setProgress({ done: i, total: chunks.length, model: m }),
        })
        used.add(r.model)
        parts.push(r.text)
        setOutput(joinParts(chunks, parts))
      }
      setUsedModels([...used])
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setError((e as Error).message)
      if (parts.length) setUsedModels([...used])
    } finally {
      setBusy(false)
      setProgress(null)
      abortRef.current = null
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(output)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <details className="group rounded-lg border p-3">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium select-none">
        <Sparkles className="size-4 text-primary" />
        {tx(t('AI-правка текста', 'AI text editing'))}
        <span className="font-normal text-muted-foreground">· OpenRouter</span>
        <Badge variant="success" className="ml-auto">
          {tx(t('есть бесплатные модели', 'free models available'))}
        </Badge>
      </summary>

      <div className="mt-3 space-y-4">
        <div className="grid gap-2">
          <Label htmlFor="openrouter-key">{tx(t('API-ключ OpenRouter', 'OpenRouter API key'))}</Label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input
                id="openrouter-key"
                type={showKey ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                placeholder="sk-or-v1-…"
                value={key}
                disabled={busy}
                onChange={(e) => {
                  const k = e.target.value.trim()
                  setKey(k)
                  setKeyInfo('')
                  store.setKey(KEY_ID, k)
                }}
                className="pr-9 font-mono"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showKey ? tx(t('Скрыть ключ', 'Hide key')) : tx(t('Показать ключ', 'Show key'))}
              >
                {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {key && (
              <>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={async () => {
                    setKeyInfo(tx(t('Проверяю…', 'Checking…')))
                    try {
                      const d = await checkKey(key)
                      const rest = d.limit_remaining != null ? ` · ${tx(t('остаток', 'remaining'))} $${d.limit_remaining.toFixed(2)}` : ''
                      setKeyInfo(
                        tx(t('Ключ работает ✓', 'Key works ✓')) +
                          (d.is_free_tier ? tx(t(' · бесплатный аккаунт (лимиты на :free-модели ниже)', ' · free account (lower limits on :free models)')) : '') +
                          rest,
                      )
                    } catch (e) {
                      setKeyInfo((e as Error).message)
                    }
                  }}
                >
                  {tx(t('Проверить', 'Check'))}
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  disabled={busy}
                  aria-label={tx(t('Удалить ключ', 'Delete key'))}
                  onClick={() => {
                    setKey('')
                    setKeyInfo('')
                    store.setKey(KEY_ID, '')
                  }}
                >
                  <Trash2 />
                </Button>
              </>
            )}
          </div>
          {keyInfo && <p className="text-xs text-muted-foreground">{keyInfo}</p>}
          <p className="text-xs text-muted-foreground">
            {tx(
              t(
                'Ключ бесплатный: зарегистрируйтесь на openrouter.ai → Keys → Create key. Модели с пометкой «бесплатно» не тратят кредиты, но у них дневной лимит запросов. Ключ хранится только в этом браузере, текст уходит в OpenRouter и выбранной модели.',
                'The key is free: sign up at openrouter.ai → Keys → Create key. Models marked “free” cost no credits but have a daily request limit. The key stays in this browser; the text is sent to OpenRouter and the chosen model.',
              ),
            )}{' '}
            <a className="underline underline-offset-4" href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">
              {tx(t('Получить ключ', 'Get a key'))}
            </a>
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="openrouter-model">{tx(t('Модель', 'Model'))}</Label>
              <div className="flex items-center gap-2">
                <Label htmlFor="free-only" className="text-xs font-normal text-muted-foreground">
                  {tx(t('только бесплатные', 'free only'))}
                </Label>
                <Switch id="free-only" checked={prefs.freeOnly} onCheckedChange={(v) => setPrefs({ freeOnly: v })} />
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground"
                  aria-label={tx(t('Обновить список моделей', 'Refresh the model list'))}
                  title={tx(t('Обновить список моделей', 'Refresh the model list'))}
                  onClick={() => refreshModels(true)}
                >
                  <RefreshCw className="size-3.5" />
                </button>
              </div>
            </div>
            <NativeSelect id="openrouter-model" value={prefs.model} disabled={busy} onChange={(e) => setPrefs({ model: e.target.value })}>
              {!modelKnown && <option value={prefs.model}>{prefs.model}</option>}
              {!models.length && <option value={FREE_ROUTER}>{tx(t('Авто: любая бесплатная модель', 'Auto: any free model'))}</option>}
              {shown.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id === FREE_ROUTER ? tx(t('Авто: любая бесплатная модель', 'Auto: any free model')) : m.name.replace(/\s*\(free\)$/i, '')}
                  {m.free ? ` · ${tx(t('бесплатно', 'free'))}` : ''}
                </option>
              ))}
            </NativeSelect>
            <p className="text-xs text-muted-foreground">
              {modelsError
                ? tx(t('Не удалось загрузить список моделей: ', 'Could not load the model list: ')) + modelsError
                : models.length
                  ? tf(t('Бесплатных моделей: {f} из {n}. Если модель перегружена, попробуем другую бесплатную.', '{f} of {n} models are free. If a model is busy, another free one is tried.'), {
                      f: free.length,
                      n: models.length,
                    })
                  : tx(t('Загружаю список моделей…', 'Loading the model list…'))}
            </p>
          </div>

          <div className="grid content-start gap-2">
            <Label htmlFor="openrouter-preset">{tx(t('Что сделать', 'What to do'))}</Label>
            <NativeSelect id="openrouter-preset" value={preset.id} disabled={busy} onChange={(e) => setPrefs({ preset: e.target.value })}>
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {tx(p.label)}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>

        {preset.id === 'custom' && (
          <Textarea
            value={prefs.custom}
            disabled={busy}
            onChange={(e) => setPrefs({ custom: e.target.value })}
            placeholder={tx(t('Например: оформи как протокол встречи со списком задач', 'For example: format it as meeting minutes with a task list'))}
            aria-label={tx(t('Своя инструкция для модели', 'Custom instruction for the model'))}
          />
        )}

        <div className="flex flex-wrap items-center gap-2">
          {busy ? (
            <Button variant="outline" onClick={() => abortRef.current?.abort()}>
              <Square /> {tx(t('Остановить', 'Stop'))}
            </Button>
          ) : (
            <Button disabled={!canRun} onClick={run}>
              <Wand2 /> {tx(t('Править текст', 'Edit text'))}
            </Button>
          )}
          {!key && <span className="text-xs text-muted-foreground">{tx(t('Нужен ключ OpenRouter', 'An OpenRouter key is needed'))}</span>}
          {busy && progress && (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              {progress.total > 1 && tf(t('часть {i} из {n} · ', 'part {i} of {n} · '), { i: progress.done + 1, n: progress.total })}
              {progress.model}
            </span>
          )}
        </div>
        {busy && progress && progress.total > 1 && <Progress value={(progress.done / progress.total) * 100} />}

        {error && (
          <Alert variant="destructive">
            <AlertDescription>
              <p>{error}</p>
              {/429|лимит|limit/i.test(error) && (
                <p>
                  {tx(
                    t(
                      'У бесплатных моделей OpenRouter дневной лимит запросов (больше после разовой покупки кредитов на $10). Подождите или выберите другую модель.',
                      'Free OpenRouter models have a daily request limit (higher once you have bought $10 of credits). Wait or pick another model.',
                    ),
                  )}
                </p>
              )}
            </AlertDescription>
          </Alert>
        )}

        {output && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                {tx(t('Результат', 'Result'))}
                {usedModels.map((m) => (
                  <Badge key={m} variant="outline">
                    {m}
                  </Badge>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" disabled={busy} onClick={() => onApply(output)}>
                  <Check /> {tx(t('Заменить текст транскрипта', 'Replace the transcript text'))}
                </Button>
                <Button size="sm" variant="outline" onClick={copy}>
                  {copied ? <Check /> : <Copy />} {copied ? tx(t('Скопировано', 'Copied')) : tx(t('Копировать', 'Copy'))}
                </Button>
                <Button size="sm" variant="outline" onClick={() => download(output, `${baseName}.${preset.id}.txt`)}>
                  <Download /> TXT
                </Button>
              </div>
            </div>
            <Textarea
              value={output}
              onChange={(e) => setOutput(e.target.value)}
              className="max-h-[60vh] min-h-48 text-[15px] leading-relaxed"
              aria-label={tx(t('Текст после AI-правки', 'Text after AI editing'))}
            />
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          {tx(
            t(
              'Длинный текст отправляется частями. Таймкоды и субтитры (SRT/VTT) не меняются — правится только текст.',
              'Long text is sent in parts. Timestamps and subtitles (SRT/VTT) are not changed — only the text is edited.',
            ),
          )}{' '}
          <ButtonLink variant="link" size="sm" className="h-auto p-0 text-xs" href="https://openrouter.ai/models?max_price=0">
            {tx(t('Бесплатные модели на OpenRouter', 'Free models on OpenRouter'))}
          </ButtonLink>
        </p>
      </div>
    </details>
  )
}

/** Склейка обработанных кусков с тем же разделителем, что был между исходными. */
function joinParts(chunks: string[], parts: string[]) {
  return parts.map((p, i) => (i === 0 ? p : (chunks[i - 1].match(/\s+$/)?.[0] ?? ' ') + p)).join('')
}

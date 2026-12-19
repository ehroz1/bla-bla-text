import { Eye, EyeOff, RefreshCw, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input, Label, NativeSelect } from '@/components/ui/input'
import { Switch } from '@/components/ui/misc'
import { t, tf, tx } from '@/lib/i18n'
import { FREE_ROUTER, checkKey, loadModels, type EditPrefs, type LlmModel } from '@/lib/openrouter'
import { proofreader } from '@/lib/proofread'
import { store } from '@/lib/storage'

const KEY_ID = 'openrouter'

/** Настройки AI-правки: ключ OpenRouter и модель (по умолчанию — любая бесплатная). */
export function AiSettings({ onClose, onChange }: { onClose: () => void; onChange: () => void }) {
  const [key, setKey] = useState(() => store.getKey(KEY_ID))
  const [showKey, setShowKey] = useState(false)
  const [prefs, setPrefsState] = useState<EditPrefs>(() => store.getEditPrefs())
  const [models, setModels] = useState<LlmModel[]>([])
  const [modelsError, setModelsError] = useState('')
  const [keyInfo, setKeyInfo] = useState('')

  const setPrefs = (p: Partial<EditPrefs>) => {
    const next = { ...prefs, ...p }
    setPrefsState(next)
    store.setEditPrefs(next)
  }
  const saveKey = (k: string) => {
    setKey(k)
    setKeyInfo('')
    store.setKey(KEY_ID, k)
    onChange()
  }
  const refresh = (force = false) => loadModels(force).then(setModels, (e) => setModelsError((e as Error).message))
  useEffect(() => {
    refresh()
  }, [])

  const free = models.filter((m) => m.free)
  const shown = prefs.freeOnly ? free : models
  const modelKnown = !models.length || models.some((m) => m.id === prefs.model)
  const other = proofreader()
  const autoLabel = tx(t('Авто: любая бесплатная модель', 'Auto: any free model'))

  return (
    <div className="space-y-4 rounded-2xl bg-[rgb(120_120_128/0.08)] p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-semibold">{tx(t('AI-правка через OpenRouter', 'AI editing via OpenRouter'))}</div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {tx(
              t(
                'Один бесплатный ключ — много моделей, среди них бесплатные. Без ключа OpenRouter правка идёт через ключ Gemini, Groq, OpenAI или Mistral, если он сохранён.',
                'One free key — many models, some of them free. Without an OpenRouter key, editing uses a saved Gemini, Groq, OpenAI or Mistral key.',
              ),
            )}
            {!key && other && ' ' + tf(t('Сейчас используется {name}.', 'Currently using {name}.'), { name: other.name })}
          </p>
        </div>
        <Button size="icon-sm" variant="ghost" aria-label={tx(t('Закрыть настройки', 'Close settings'))} onClick={onClose}>
          <X />
        </Button>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="openrouter-key">{tx(t('Ключ OpenRouter', 'OpenRouter key'))}</Label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Input
              id="openrouter-key"
              type={showKey ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              placeholder="sk-or-v1-…"
              value={key}
              onChange={(e) => saveKey(e.target.value.trim())}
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
                onClick={async () => {
                  setKeyInfo(tx(t('Проверяю…', 'Checking…')))
                  try {
                    const d = await checkKey(key)
                    const rest = d.limit_remaining != null ? ` · ${tx(t('остаток', 'remaining'))} $${d.limit_remaining.toFixed(2)}` : ''
                    setKeyInfo(tx(t('Ключ работает ✓', 'Key works ✓')) + (d.is_free_tier ? tx(t(' · бесплатный аккаунт', ' · free account')) : '') + rest)
                  } catch (e) {
                    setKeyInfo((e as Error).message)
                  }
                }}
              >
                {tx(t('Проверить', 'Check'))}
              </Button>
              <Button variant="outline" size="icon" aria-label={tx(t('Удалить ключ', 'Delete key'))} onClick={() => saveKey('')}>
                <Trash2 />
              </Button>
            </>
          )}
        </div>
        {keyInfo && <p className="text-xs text-muted-foreground">{keyInfo}</p>}
        <p className="text-xs text-muted-foreground">
          {tx(
            t(
              'Ключ бесплатный: openrouter.ai → Keys → Create key. Бесплатные модели не тратят кредиты, но у них дневной лимит запросов. Ключ хранится только в этом браузере.',
              'The key is free: openrouter.ai → Keys → Create key. Free models cost no credits but have a daily request limit. The key stays in this browser.',
            ),
          )}{' '}
          <a className="underline underline-offset-4" href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">
            {tx(t('Получить ключ', 'Get a key'))}
          </a>
        </p>
      </div>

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
              onClick={() => {
                setModelsError('')
                refresh(true)
              }}
            >
              <RefreshCw className="size-3.5" />
            </button>
          </div>
        </div>
        <NativeSelect id="openrouter-model" value={prefs.model} onChange={(e) => setPrefs({ model: e.target.value })}>
          {!modelKnown && <option value={prefs.model}>{prefs.model}</option>}
          {!models.length && <option value={FREE_ROUTER}>{autoLabel}</option>}
          {shown.map((m) => (
            <option key={m.id} value={m.id}>
              {m.id === FREE_ROUTER ? autoLabel : m.name.replace(/\s*\(free\)$/i, '')}
              {m.free ? ` · ${tx(t('бесплатно', 'free'))}` : ''}
            </option>
          ))}
        </NativeSelect>
        <p className="text-xs text-muted-foreground">
          {modelsError
            ? tx(t('Не удалось загрузить список моделей: ', 'Could not load the model list: ')) + modelsError
            : models.length
              ? tf(t('Бесплатных моделей: {f} из {n}. Если бесплатная модель занята, попробуем другую бесплатную.', '{f} of {n} models are free. If a free model is busy, another free one is tried.'), {
                  f: free.length,
                  n: models.length,
                })
              : tx(t('Загружаю список моделей…', 'Loading the model list…'))}
        </p>
      </div>
    </div>
  )
}

import {
  AudioLines,
  Check,
  ChevronDown,
  Gauge,
  Gift,
  History,
  Info,
  Languages,
  Loader2,
  Monitor,
  Moon,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Sun,
  Wand2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AboutPage } from '@/components/about-page'
import { FileStep, PrepareSelect } from '@/components/file-step'
import { KeyStep } from '@/components/key-step'
import { GlassActionButton, GlassButton, GlassTabs } from '@/components/liquid-glass'
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'
import { Logo } from '@/components/logo'
import { HistoryPage, LimitsPage, SettingsPage } from '@/components/pages'
import { CorsNote, ProviderDetails, ProviderPicker } from '@/components/provider-step'
import { ResultView } from '@/components/result-view'
import { defaultSettings, SettingsStep } from '@/components/settings-step'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle, Badge, Progress, Switch } from '@/components/ui/misc'
import { type MediaInfo, type PrepareMode, probeMedia } from '@/lib/audio'
import { runTranscription } from '@/lib/run'
import { type Prefs, store } from '@/lib/storage'
import { cn } from '@/lib/utils'
import { providerById, providers } from '@/providers'
import { makeFetch } from '@/providers/http'
import type { SettingValues, TranscriptResult } from '@/providers/types'
import { detectLang, type L, type Lang, setLang, t, tf, tx } from '@/lib/i18n'

type Page = 'transcribe' | 'limits' | 'history' | 'settings' | 'about'

const NAV: { id: Page; label: L; icon: React.ReactNode }[] = [
  { id: 'transcribe', label: t('Распознать', 'Transcribe'), icon: <AudioLines /> },
  { id: 'limits', label: t('Сервисы', 'Services'), icon: <Gauge /> },
  { id: 'history', label: t('История', 'History'), icon: <History /> },
  { id: 'settings', label: t('Настройки', 'Settings'), icon: <Settings /> },
  { id: 'about', label: t('О проекте', 'About'), icon: <Info /> },
]

const PAGES = new Set<Page>(NAV.map((n) => n.id))
const pageFromHash = (): Page => {
  const h = location.hash.slice(1) as Page
  return PAGES.has(h) ? h : 'transcribe'
}

function useTheme(theme: Prefs['theme']) {
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      if (dark) document.documentElement.setAttribute('data-theme', 'dark')
      else document.documentElement.removeAttribute('data-theme')
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0c0b14' : '#f7f5fb')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

function Step({
  n,
  title,
  description,
  done,
  active,
  children,
  aside,
}: {
  n: number
  title: string
  description?: React.ReactNode
  done?: boolean
  active?: boolean
  children: React.ReactNode
  aside?: React.ReactNode
}) {
  return (
    <section className={cn('panel rise-in p-5 sm:p-6', active && 'ring-2 ring-brand/25')} style={{ animationDelay: `${n * 60}ms` }}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-full text-[15px] font-bold transition-all',
              done
                ? 'bg-success text-white shadow-[0_6px_16px_-6px_var(--success)]'
                : active
                  ? 'bg-gradient-to-br from-brand to-brand-2 text-white shadow-[0_8px_20px_-8px_var(--brand)]'
                  : 'bg-foreground/[0.06] text-foreground/60',
            )}
          >
            {done ? <Check className="size-[18px]" strokeWidth={3} /> : n}
          </span>
          <div className="grid gap-1 pt-0.5">
            <h2 className="text-lg leading-tight font-bold tracking-tight sm:text-xl">{title}</h2>
            {description && <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>}
          </div>
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

export default function App() {
  const [page, setPage] = useState<Page>(pageFromHash)
  const [prefs, setPrefsState] = useState<Prefs>(() => ({ ...store.getPrefs() }))
  const setPrefs = (p: Prefs) => {
    setPrefsState(p)
    store.setPrefs(p)
  }
  useTheme(prefs.theme)
  // Язык выставляется до рендера дочерних компонентов: они читают его через tx().
  const lang: Lang = prefs.lang ?? detectLang()
  setLang(lang)
  useEffect(() => {
    document.title = tx(t('BLA-БЛА — аудио и видео в текст', 'BLA-БЛА — audio & video to text'))
  }, [lang])
  useEffect(() => {
    const onHash = () => setPage(pageFromHash())
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])
  const go = (p: Page) => {
    location.hash = p === 'transcribe' ? '' : p
    setPage(p)
    scrollTo({ top: 0 })
  }

  const provider = providerById(prefs.provider) ?? providers[0]
  const [file, setFile] = useState<File | null>(null)
  const [info, setInfo] = useState<MediaInfo | null>(null)
  const [apiKey, setApiKey] = useState(() => store.getKey(provider.id))
  const [settings, setSettings] = useState<SettingValues>(() => ({ ...defaultSettings(provider), ...store.getSettings(provider.id) }))
  const [running, setRunning] = useState(false)
  const [status, setStatus] = useState<{ text: string; progress?: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<TranscriptResult | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const fileRef = useRef<File | null>(null)
  const [runId, setRunId] = useState(0)
  const resultRef = useRef<HTMLDivElement>(null)

  const selectProvider = (id: string) => {
    const p = providerById(id) ?? providers[0]
    setPrefs({ ...prefs, provider: p.id })
    setApiKey(store.getKey(p.id))
    setSettings({ ...defaultSettings(p), ...store.getSettings(p.id) })
  }

  const selectFile = (f: File | null) => {
    setFile(f)
    setInfo(null)
    setResult(null)
    setError(null)
    setStatus(null)
    fileRef.current = f
    if (f) probeMedia(f).then((i) => fileRef.current === f && setInfo(i))
  }

  const useProxy = !!prefs.corsProxy && !!prefs.useProxyFor[provider.id]
  const fetchFn = useMemo(() => makeFetch(useProxy ? prefs.corsProxy : undefined), [useProxy, prefs.corsProxy])

  /** Returns the real work's promise: the glass action button shows it, and a rejection tells it to show the error label. */
  async function start() {
    if (!file || !apiKey) return
    const ctl = new AbortController()
    abortRef.current = ctl
    setRunning(true)
    setError(null)
    setResult(null)
    setStatus({ text: tx(t('Готовлю файл…', 'Preparing the file…')), progress: 0 })
    const startedAt = Date.now()
    try {
      const { result } = await runTranscription({
        file,
        duration: info?.duration,
        provider,
        apiKey,
        settings,
        prepare: prefs.prepare,
        fetch: fetchFn,
        signal: ctl.signal,
        onStatus: (text, progress) => setStatus((s) => ({ text, progress: progress ?? s?.progress })),
      })
      setResult(result)
      setRunId((n) => n + 1)
      const seconds = info?.duration ?? result.duration ?? 0
      store.addUsage({ provider: provider.id, at: Date.now(), seconds, bytes: file.size, ok: true })
      store.addHistory({
        id: `${startedAt}`,
        at: startedAt,
        provider: provider.id,
        fileName: file.name,
        duration: seconds,
        result: { ...result, raw: undefined },
      })
      const secs = Math.round((Date.now() - startedAt) / 1000)
      setStatus({ text: tf(t('Готово за {s} с', 'Done in {s} s'), { s: secs }), progress: 1 })
      toast.success(tx(t('Текст готов', 'Your text is ready')), { description: tf(t('{f} · за {s} с', '{f} · in {s} s'), { f: file.name, s: secs }) })
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350)
    } catch (e) {
      const err = e as Error
      if (err.name === 'AbortError' || ctl.signal.aborted) {
        setStatus(null)
        setError(tx(t('Остановлено', 'Stopped')))
      } else {
        console.error(e)
        setError(err.message || String(e))
        setStatus(null)
      }
      throw e
    } finally {
      setRunning(false)
      abortRef.current = null
    }
  }

  const themeIcon = prefs.theme === 'dark' ? <Moon /> : prefs.theme === 'light' ? <Sun /> : <Monitor />
  const nextTheme: Prefs['theme'] = prefs.theme === 'system' ? 'light' : prefs.theme === 'light' ? 'dark' : 'system'
  const themeTitle = tf(t('Тема: {v}', 'Theme: {v}'), {
    v: tx(prefs.theme === 'system' ? t('как в системе', 'system') : prefs.theme === 'dark' ? t('тёмная', 'dark') : t('светлая', 'light')),
  })

  const noAudio = info != null && !info.hasAudio
  const ready = !!file && !!apiKey && !noAudio
  const hint = !file
    ? tx(t('Сначала добавьте запись — шаг 1', 'Add a recording first — step 1'))
    : noAudio
      ? tx(t('В этом файле нет звука', 'This file has no sound'))
      : !apiKey
        ? tx(t('Осталось вставить ключ — шаг 3', 'Just paste a key — step 3'))
        : tf(t('Распознаём через {name}', 'Using {name}'), { name: provider.name })
  const currentStep = !file ? 1 : !apiKey ? 3 : 4

  return (
    <div className="min-h-svh pb-28 lg:pb-0">
      <div className="aurora" aria-hidden />
      <GlassToaster title="BLA-БЛА" labels={{ less: tx(t('Свернуть', 'Show less')), clear: tx(t('Очистить', 'Clear')) }} />

      <header className="sticky top-0 z-30 border-b border-white/40 bg-background/55 backdrop-blur-xl backdrop-saturate-150 dark:border-white/[0.06] dark:bg-background/50">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:h-[72px]">
          <button type="button" onClick={() => go('transcribe')} className="flex shrink-0 items-center gap-2.5 rounded-2xl" aria-label="BLA-БЛА">
            <Logo className="size-10" />
            <div className="hidden text-left leading-tight sm:block">
              <div className="font-extrabold tracking-tight">BLA-БЛА</div>
              <div className="text-[11px] text-muted-foreground">{tx(t('голос → текст', 'voice → text'))}</div>
            </div>
          </button>
          <nav className="hidden flex-1 justify-center lg:flex">
            <GlassTabs
              aria-label={tx(t('Разделы', 'Sections'))}
              size="lg"
              value={page}
              onValueChange={go}
              options={NAV.map((n) => ({ value: n.id, label: tx(n.label), icon: n.icon }))}
            />
          </nav>
          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <GlassButton
              className="w-10 !px-0 font-bold"
              onClick={() => setPrefs({ ...prefs, lang: lang === 'ru' ? 'en' : 'ru' })}
              title={lang === 'ru' ? 'Switch to English' : 'Переключить на русский'}
              aria-label={lang === 'ru' ? 'Switch to English' : 'Переключить на русский'}
            >
              {lang === 'ru' ? 'EN' : 'RU'}
            </GlassButton>
            <GlassButton className="w-10 !px-0" onClick={() => setPrefs({ ...prefs, theme: nextTheme })} title={themeTitle} aria-label={themeTitle} icon={themeIcon} />
            <GlassButton asChild className="hidden w-10 !px-0 sm:inline-flex" aria-label="GitHub">
              <a href="https://github.com/ehroz1/bla-bla-text" target="_blank" rel="noreferrer noopener" title="GitHub">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="size-4">
                  <path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8.1 3.2.8.8 1.3 1.9 1.3 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1.1.9 2.2v3.3c0 .3.1.7.8.6A12 12 0 0 0 12 .3" />
                </svg>
              </a>
            </GlassButton>
          </div>
        </div>
      </header>

      {/* Mobile & tablet: the sections live in a floating glass bar under the thumb. */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        <GlassTabs
          aria-label={tx(t('Разделы', 'Sections'))}
          size="lg"
          value={page}
          onValueChange={go}
          className="shadow-[0_12px_40px_-12px_rgb(40_20_90/0.35)] backdrop-blur-xl"
          options={NAV.map((n) => ({ value: n.id, label: n.icon, 'aria-label': tx(n.label) }))}
        />
      </nav>

      <main className="mx-auto max-w-6xl px-4 pt-2 pb-10 sm:pt-6">
        {page === 'transcribe' && (
          <div className="space-y-6 sm:space-y-8">
            <section className="rise-in flex flex-col gap-4 pt-2 sm:pt-4">
              <h1 className="max-w-3xl text-[34px] leading-[1.05] font-extrabold tracking-[-0.03em] sm:text-5xl lg:text-[56px]">
                {tx(t('Превращаем запись', 'Turn any recording'))} <span className="text-gradient">{tx(t('в текст', 'into text'))}</span>
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                {tx(
                  t(
                    'Встречи, лекции, интервью, голосовые. Загрузите файл, выберите бесплатный сервис — и через пару минут получите текст с таймкодами.',
                    'Meetings, lectures, interviews, voice notes. Drop a file, pick a free service — and get text with timestamps in a couple of minutes.',
                  ),
                )}
              </p>
              <div className="flex flex-wrap gap-2 text-[13px] font-medium">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 shadow-sm dark:bg-white/[0.06]">
                  <Gift className="size-4 text-brand" /> {tx(t('Бесплатно', 'Free'))}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 shadow-sm dark:bg-white/[0.06]">
                  <ShieldCheck className="size-4 text-success" /> {tx(t('Файлы не уходят к нам', 'Your files never touch our server'))}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 shadow-sm dark:bg-white/[0.06]">
                  <Languages className="size-4 text-brand-2" /> {tx(t('Русский · English · Қазақша', 'Russian · English · Kazakh'))}
                </span>
              </div>
            </section>

            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.72fr)] lg:gap-6">
              <div className="space-y-5">
                <Step
                  n={1}
                  title={tx(t('Добавьте запись', 'Add a recording'))}
                  description={tx(t('Аудио или видео — из видео возьмём только звук.', 'Audio or video — from video we take just the sound.'))}
                  done={!!file}
                  active={currentStep === 1}
                >
                  <FileStep file={file} info={info} onFile={selectFile} disabled={running} />
                </Step>

                <Step
                  n={2}
                  title={tx(t('Выберите сервис', 'Choose a service'))}
                  description={tx(
                    t('Все с бесплатным тарифом. Не знаете, какой — оставьте рекомендованный.', 'All have a free tier. Not sure? Keep the recommended one.'),
                  )}
                  done
                >
                  <ProviderPicker value={provider.id} onChange={selectProvider} disabled={running} />
                  <details className="group mt-4 rounded-3xl bg-foreground/[0.03] px-4 py-3 lg:hidden">
                    <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm font-semibold">
                      {tf(t('Подробнее о {name}', 'More about {name}'), { name: provider.name })}
                      <ChevronDown className="chev size-4 transition-transform" />
                    </summary>
                    <div className="mt-3">
                      <ProviderDetails provider={provider} />
                    </div>
                  </details>
                </Step>

                <Step
                  n={3}
                  title={tf(t('Вставьте ключ {name}', 'Paste your {name} key'), { name: provider.name })}
                  description={tx(
                    t(
                      'Ключ — это ваш личный пропуск к сервису. Вводится один раз и запоминается в этом браузере.',
                      'A key is your personal pass to the service. Enter it once — this browser remembers it.',
                    ),
                  )}
                  done={!!apiKey}
                  active={currentStep === 3}
                >
                  <KeyStep provider={provider} apiKey={apiKey} onKey={setApiKey} fetchFn={fetchFn} disabled={running} />
                  {provider.cors === 'no' && !useProxy && (
                    <div className="mt-4">
                      <CorsNote provider={provider} />
                    </div>
                  )}
                </Step>

                <section className={cn('panel rise-in overflow-hidden p-5 sm:p-6', currentStep === 4 && !result && 'ring-2 ring-brand/25')}>
                  <div className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="text-lg font-bold tracking-tight sm:text-xl">
                        {result ? tx(t('Готово!', 'Done!')) : tx(t('Всё готово к запуску', 'Ready to go'))}
                      </div>
                      <div className="mt-0.5 text-sm text-muted-foreground">{hint}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <GlassActionButton
                        size="lg"
                        material="tinted"
                        className="flex-1 justify-between bg-brand text-white sm:flex-none"
                        disabled={!ready || running}
                        resetKey={`${file?.name}|${file?.size}|${provider.id}|${apiKey ? 1 : 0}`}
                        resetAfter={5000}
                        pendingLabel={tx(t('Распознаю', 'Transcribing'))}
                        successLabel={tx(t('Готово', 'Done'))}
                        errorLabel={tx(t('Ещё раз', 'Try again'))}
                        onAction={start}
                        onActionError={() => {}}
                      >
                        {tx(t('Получить текст', 'Get the text'))}
                      </GlassActionButton>
                      {running && (
                        <Button size="lg" variant="outline" className="w-12 !px-0" onClick={() => abortRef.current?.abort()} aria-label={tx(t('Остановить', 'Stop'))} title={tx(t('Остановить', 'Stop'))}>
                          <Square />
                        </Button>
                      )}
                    </div>
                  </div>

                  {status && (
                    <div className="mt-5 space-y-2">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        {running ? <Loader2 className="size-4 animate-spin text-brand" /> : <Check className="size-4 text-success" />}
                        {status.text}
                      </div>
                      <Progress value={(status.progress ?? 0) * 100} />
                    </div>
                  )}
                  {error && (
                    <Alert variant="destructive" className="mt-5">
                      <AlertTitle>{tx(t('Не получилось', 'Something went wrong'))}</AlertTitle>
                      <AlertDescription>
                        <p className="break-words">{error}</p>
                      </AlertDescription>
                    </Alert>
                  )}

                  <details className="group mt-5 border-t border-foreground/[0.07] pt-4">
                    <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground">
                      <SlidersHorizontal className="size-4" />
                      {tx(t('Тонкие настройки', 'Fine-tuning'))}
                      <span className="hidden font-normal sm:inline">· {tx(t('язык, спикеры, подсказки', 'language, speakers, hints'))}</span>
                      <ChevronDown className="chev ml-auto size-4 transition-transform" />
                    </summary>
                    <div className="mt-4 space-y-5">
                      <SettingsStep
                        provider={provider}
                        values={settings}
                        disabled={running}
                        onChange={(v) => {
                          setSettings(v)
                          store.setSettings(provider.id, v)
                        }}
                      />
                      <div className="grid gap-4 sm:grid-cols-2">
                        <PrepareSelect prepare={prefs.prepare} onPrepare={(m: PrepareMode) => setPrefs({ ...prefs, prepare: m })} disabled={running} />
                        {prefs.corsProxy && (
                          <div className="flex items-center justify-between gap-3 self-start rounded-2xl bg-foreground/[0.035] p-3.5 text-sm">
                            <span className="font-medium">{tx(t('Через мой прокси', 'Use my proxy'))}</span>
                            <Switch
                              checked={useProxy}
                              onCheckedChange={(c) => setPrefs({ ...prefs, useProxyFor: { ...prefs.useProxyFor, [provider.id]: c } })}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </details>
                </section>
              </div>

              <aside className="hidden lg:sticky lg:top-24 lg:block lg:max-h-[calc(100svh-7rem)] lg:overflow-y-auto lg:rounded-[28px]">
                <div className="panel p-6">
                  <div className="mb-4 flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{tx(t('Ваш сервис', 'Your service'))}</div>
                      <div className="mt-1 text-2xl font-bold tracking-tight">{provider.name}</div>
                      <div className="text-sm text-muted-foreground">{tx(provider.vendor)}</div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1">
                      {provider.tags.includes('ru-en') && <Badge variant="brand">RU+EN</Badge>}
                      {provider.tags.includes('kk') && <Badge variant="brand">KZ</Badge>}
                      {provider.tags.includes('diarization') && <Badge variant="secondary">{tx(t('спикеры', 'speakers'))}</Badge>}
                    </div>
                  </div>
                  <ProviderDetails provider={provider} />
                </div>
              </aside>
            </div>

            {result && (
              <div ref={resultRef} className="scroll-mt-24">
                <section className="panel rise-in p-5 sm:p-7">
                  <div className="mb-5 flex items-start gap-3.5">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand to-brand-2 text-white">
                      <Wand2 className="size-5" />
                    </span>
                    <div>
                      <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{tx(t('Результат', 'Result'))}</h2>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {file?.name} · {provider.name}. {tx(t('Текст можно поправить прямо здесь.', 'You can edit the text right here.'))}
                      </p>
                    </div>
                  </div>
                  <ResultView key={runId} result={result} baseName={(file?.name ?? 'transcript').replace(/\.[^.]+$/, '')} />
                </section>
              </div>
            )}
          </div>
        )}
        {page === 'limits' && <LimitsPage prefs={prefs} />}
        {page === 'history' && <HistoryPage />}
        {page === 'settings' && <SettingsPage prefs={prefs} onPrefs={setPrefs} />}
        {page === 'about' && <AboutPage />}
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-8 text-center text-xs text-muted-foreground">
        <div>
          <ShieldCheck className="mr-1 inline size-3.5 align-[-2px]" />
          {tx(
            t(
              'Ключи и файлы не покидают ваш браузер — кроме запроса к выбранному сервису',
              'Keys and files never leave your browser — except for the request to the service you pick',
            ),
          )}
        </div>
      </footer>
    </div>
  )
}

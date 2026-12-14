import {
  ArrowUp,
  AudioLines,
  Check,
  ChevronDown,
  Ellipsis,
  ExternalLink,
  Gauge,
  History,
  Info,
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
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from '@/components/liquid-glass/glass-dropdown-menu'
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'
import { Logo } from '@/components/logo'
import { HistoryPage, LimitsPage, SettingsPage } from '@/components/pages'
import { CorsNote, ProviderPicker, ProviderSummary } from '@/components/provider-step'
import { ResultView } from '@/components/result-view'
import { defaultSettings, SettingsStep } from '@/components/settings-step'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle, Progress, Switch } from '@/components/ui/misc'
import { type MediaInfo, type PrepareMode, probeMedia } from '@/lib/audio'
import { runTranscription } from '@/lib/run'
import { type Prefs, store } from '@/lib/storage'
import { cn } from '@/lib/utils'
import { providerById, providers } from '@/providers'
import { makeFetch } from '@/providers/http'
import type { SettingValues, TranscriptResult } from '@/providers/types'
import { detectLang, type L, type Lang, setLang, t, tf, tx } from '@/lib/i18n'

type Page = 'transcribe' | 'limits' | 'history' | 'settings' | 'about'

type NavItem = { id: Page; label: L; icon: React.ReactNode }
/** The two places people go every day: in the header as tabs. */
const NAV_MAIN: NavItem[] = [
  { id: 'transcribe', label: t('Распознать', 'Transcribe'), icon: <AudioLines /> },
  { id: 'history', label: t('История', 'History'), icon: <History /> },
]
/** Everything else: behind the "more" menu. */
const NAV_MORE: NavItem[] = [
  { id: 'limits', label: t('Сервисы и лимиты', 'Services & limits'), icon: <Gauge /> },
  { id: 'settings', label: t('Настройки', 'Settings'), icon: <Settings /> },
  { id: 'about', label: t('О проекте', 'About'), icon: <Info /> },
]
const NAV = [...NAV_MAIN, ...NAV_MORE]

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
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#f2f2f7')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

function StepBadge({ n, done, active }: { n: number; done?: boolean; active?: boolean }) {
  return (
    <span
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full text-[15px] font-semibold transition-colors',
        done
          ? 'bg-success text-white'
          : active
            ? 'bg-brand text-white shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-brand)_18%,transparent)]'
            : 'bg-foreground/[0.07] text-muted-foreground',
      )}
    >
      {done ? <Check className="size-[18px]" strokeWidth={3} /> : n}
    </span>
  )
}

function Step({
  n,
  title,
  description,
  done,
  active,
  children,
  sectionRef,
}: {
  n: number
  title: string
  description?: React.ReactNode
  done?: boolean
  active?: boolean
  children: React.ReactNode
  sectionRef?: React.Ref<HTMLElement>
}) {
  return (
    <section ref={sectionRef} className="panel rise-in scroll-mt-24 p-5 sm:p-6" style={{ animationDelay: `${n * 60}ms` }}>
      <div className="mb-5 flex items-start gap-3.5">
        <StepBadge n={n} done={done} active={active} />
        <div className="grid gap-1 pt-0.5">
          <h2 className="text-[19px] leading-tight font-semibold tracking-tight">{title}</h2>
          {description && <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

/** What the run button looks like while something is missing: grey, says what, and takes you there. */
function GrayAction({ label, onClick, className }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-foreground/[0.07] px-6 text-[15px] font-semibold text-muted-foreground transition-colors hover:bg-foreground/[0.1] hover:text-foreground',
        className,
      )}
    >
      {label} <ArrowUp className="size-4" />
    </button>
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
  /** The first thing still missing, or null when everything is in place. */
  const missing: 'file' | 'key' | null = !file || noAudio ? 'file' : !apiKey ? 'key' : null
  const currentStep = missing === 'file' ? 1 : missing === 'key' ? 3 : 4

  // The run panel's words follow the state, so the page never says "ready" when it is not.
  const runTitle = running
    ? tx(t('Распознаю…', 'Transcribing…'))
    : result
      ? tx(t('Готово!', 'Done!'))
      : noAudio
        ? tx(t('В этом файле нет звука', 'This file has no sound'))
        : missing === 'file'
          ? tx(t('Осталось: запись', 'Still needed: a recording'))
          : missing === 'key'
            ? tx(t('Осталось: ключ', 'Still needed: a key'))
            : tx(t('Можно запускать', 'Ready to go'))
  const runHint = running
    ? (status?.text ?? '')
    : result
      ? tx(t('Текст — ниже. Можно запустить ещё раз.', 'The text is below. You can run it again.'))
      : noAudio
        ? tx(t('Выберите другую запись в шаге 1', 'Choose another recording in step 1'))
        : missing === 'file'
          ? tx(t('Добавьте аудио или видео в шаге 1', 'Add audio or video in step 1'))
          : missing === 'key'
            ? tf(t('Вставьте ключ {name} в шаге 3', 'Paste your {name} key in step 3'), { name: provider.name })
            : tf(t('{file} · через {name}', '{file} · with {name}'), { file: file?.name ?? '', name: provider.name })

  // Steps that are already settled fold into one line.
  const [pickOpen, setPickOpen] = useState(false)
  const fileStepRef = useRef<HTMLElement>(null)
  const keyStepRef = useRef<HTMLElement>(null)
  const runRef = useRef<HTMLElement>(null)
  const actionRef = useRef<HTMLDivElement>(null)

  // The sticky bar shows while the run panel is off screen — unless what is missing is right in view anyway.
  const [visible, setVisible] = useState({ file: true, key: false, run: false })
  useEffect(() => {
    if (page !== 'transcribe') return
    const names = new Map<Element, keyof typeof visible>()
    if (fileStepRef.current) names.set(fileStepRef.current, 'file')
    if (keyStepRef.current) names.set(keyStepRef.current, 'key')
    if (runRef.current) names.set(runRef.current, 'run')
    const io = new IntersectionObserver(
      (entries) => setVisible((v) => entries.reduce((acc, e) => ({ ...acc, [names.get(e.target)!]: e.isIntersecting }), v)),
      { rootMargin: '-64px 0px -80px 0px' },
    )
    names.forEach((_, el) => io.observe(el))
    return () => io.disconnect()
  }, [page])
  const showBar = page === 'transcribe' && !result && !visible.run && !(missing && visible[missing])

  const goToMissing = () => {
    const el = missing === 'file' ? fileStepRef.current : keyStepRef.current
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (missing === 'key') setTimeout(() => document.getElementById('api-key')?.focus({ preventScroll: true }), 400)
  }
  const runFromBar = () => {
    runRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (ready && !running) actionRef.current?.querySelector('button')?.click()
  }

  const missingLabel = missing === 'file' ? tx(t('Добавить запись', 'Add a recording')) : tx(t('Вставить ключ', 'Paste a key'))

  return (
    <div className="min-h-svh pb-28">
      <div className="aurora" aria-hidden />
      <GlassToaster title="BLA-БЛА" labels={{ less: tx(t('Свернуть', 'Show less')), clear: tx(t('Очистить', 'Clear')) }} />

      <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:h-[72px] sm:gap-3">
          <button type="button" onClick={() => go('transcribe')} className="flex shrink-0 items-center gap-2.5 rounded-2xl" aria-label="BLA-БЛА">
            <Logo className="size-10" />
            <div className="hidden text-left leading-tight md:block">
              <div className="font-extrabold tracking-tight">BLA-БЛА</div>
              <div className="text-[11px] text-muted-foreground">{tx(t('запись в текст', 'speech to text'))}</div>
            </div>
          </button>
          <nav className="flex flex-1 justify-center">
            <GlassTabs
              aria-label={tx(t('Разделы', 'Sections'))}
              size="lg"
              value={NAV_MAIN.some((n) => n.id === page) ? page : null}
              onValueChange={go}
              options={NAV_MAIN.map((n) => ({
                value: n.id,
                'aria-label': tx(n.label),
                label: (
                  <span className="inline-flex items-center gap-2">
                    {n.icon}
                    <span className="hidden sm:inline">{tx(n.label)}</span>
                  </span>
                ),
              }))}
            />
          </nav>
          <div className="flex items-center gap-2">
            <GlassButton
              className="w-10 !px-0 font-bold"
              onClick={() => setPrefs({ ...prefs, lang: lang === 'ru' ? 'en' : 'ru' })}
              title={lang === 'ru' ? 'Switch to English' : 'Переключить на русский'}
              aria-label={lang === 'ru' ? 'Switch to English' : 'Переключить на русский'}
            >
              {lang === 'ru' ? 'EN' : 'RU'}
            </GlassButton>
            <GlassButton className="w-10 !px-0" onClick={() => setPrefs({ ...prefs, theme: nextTheme })} title={themeTitle} aria-label={themeTitle} icon={themeIcon} />
            <GlassDropdownMenu>
              <GlassDropdownMenuTrigger
                className={cn('w-10 !px-0', NAV_MORE.some((n) => n.id === page) && 'ring-2 ring-brand/40')}
                aria-label={tx(t('Ещё разделы', 'More sections'))}
                title={tx(t('Ещё', 'More'))}
              >
                <Ellipsis />
              </GlassDropdownMenuTrigger>
              <GlassDropdownMenuContent align="end">
                {NAV_MORE.map((n) => (
                  <GlassDropdownMenuItem key={n.id} onClick={() => go(n.id)}>
                    {n.icon}
                    <span>{tx(n.label)}</span>
                    {page === n.id && <Check className="ml-auto" />}
                  </GlassDropdownMenuItem>
                ))}
                <GlassDropdownMenuSeparator />
                <GlassDropdownMenuItem onClick={() => open('https://github.com/ehroz1/bla-bla-text', '_blank', 'noopener')}>
                  <ExternalLink />
                  <span>GitHub</span>
                </GlassDropdownMenuItem>
              </GlassDropdownMenuContent>
            </GlassDropdownMenu>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-2 pb-10 sm:pt-6">
        {page === 'transcribe' && (
          <div className="mx-auto max-w-3xl space-y-6 sm:space-y-8">
            <section className="rise-in flex flex-col gap-3 pt-2 sm:pt-4">
              <h1 className="max-w-3xl text-[34px] leading-[1.08] font-bold tracking-[-0.02em] sm:text-[44px]">
                {tx(t('Превращаем запись в текст', 'Turn any recording into text'))}
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                {tx(
                  t(
                    'Встречи, лекции, интервью, голосовые. Добавьте файл — и через пару минут получите готовый текст. Бесплатно.',
                    'Meetings, lectures, interviews, voice notes. Add a file and get the text in a couple of minutes. Free.',
                  ),
                )}
              </p>
              <p className="flex items-center gap-1.5 text-sm font-medium text-success">
                <ShieldCheck className="size-4 shrink-0" />
                {tx(t('Файлы и ключи остаются на вашем устройстве — у нас нет сервера', 'Files and keys stay on your device — we have no server'))}
              </p>
            </section>

            <div className="space-y-5">
              <Step
                n={1}
                sectionRef={fileStepRef}
                title={tx(t('Добавьте запись', 'Add a recording'))}
                description={tx(t('Из видео возьмём только звук.', 'From video we take just the sound.'))}
                done={!!file && !noAudio}
                active={currentStep === 1}
              >
                <FileStep file={file} info={info} onFile={selectFile} disabled={running} />
              </Step>

              <Step
                n={2}
                title={tx(t('Выберите сервис', 'Choose a service'))}
                description={
                  pickOpen ? tx(t('Не знаете, какой выбрать — оставьте рекомендованный.', 'Not sure which one? Keep the recommended one.')) : undefined
                }
                done={!!file || !!apiKey}
              >
                {pickOpen ? (
                  <ProviderPicker
                    value={provider.id}
                    onChange={(id) => {
                      selectProvider(id)
                      setPickOpen(false)
                    }}
                    disabled={running}
                  />
                ) : (
                  <ProviderSummary provider={provider} onEdit={() => setPickOpen(true)} disabled={running} />
                )}
              </Step>

              <Step
                n={3}
                sectionRef={keyStepRef}
                title={apiKey ? tf(t('Ключ {name}', '{name} key'), { name: provider.name }) : tf(t('Вставьте ключ {name}', 'Paste your {name} key'), { name: provider.name })}
                description={
                  apiKey
                    ? undefined
                    : tx(
                        t(
                          'Ключ — это как пароль от сервиса. Его вводят один раз, дальше сайт помнит его сам.',
                          'A key is like a password for the service. Enter it once and the site remembers it.',
                        ),
                      )
                }
                done={!!apiKey}
                active={currentStep === 3}
              >
                <KeyStep key={provider.id} provider={provider} apiKey={apiKey} onKey={setApiKey} fetchFn={fetchFn} disabled={running} />
                {provider.cors !== 'yes' && !useProxy && (
                  <div className="mt-4">
                    <CorsNote provider={provider} />
                  </div>
                )}
              </Step>

              <section ref={runRef} className="panel rise-in scroll-mt-24 overflow-hidden p-5 sm:p-6">
                <div className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <StepBadge n={4} done={!!result && !running} active={currentStep === 4 && !result} />
                    <div className="min-w-0 pt-0.5">
                      <div className="text-[19px] leading-tight font-semibold tracking-tight">{runTitle}</div>
                      <div className="mt-1 truncate text-sm text-muted-foreground">{runHint}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {ready || running ? (
                      <div ref={actionRef} className="flex flex-1 sm:flex-none">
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
                      </div>
                    ) : (
                      <GrayAction label={missingLabel} onClick={goToMissing} className="flex-1 sm:flex-none" />
                    )}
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
                    {tx(t('Дополнительно', 'More options'))}
                    <span className="hidden font-normal sm:inline">· {tx(t('язык, разделение по голосам', 'language, speakers'))}</span>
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

            {result && (
              <div ref={resultRef} className="scroll-mt-24">
                <section className="panel rise-in p-5 sm:p-7">
                  <div className="mb-5 flex items-start gap-3.5">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                      <Wand2 className="size-5" />
                    </span>
                    <div>
                      <h2 className="text-[22px] font-bold tracking-tight">{tx(t('Результат', 'Result'))}</h2>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {tx(t('Текст можно поправить прямо здесь.', 'You can edit the text right here.'))}
                      </p>
                    </div>
                  </div>
                  <ResultView key={runId} result={result} baseName={(file?.name ?? 'transcript').replace(/\.[^.]+$/, '')} />
                </section>
              </div>
            )}

            {/* While the run panel is off screen, its state and button follow along at the bottom. */}
            {showBar && (
              <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <div className="rise-in pointer-events-auto flex w-full max-w-3xl items-center gap-3 rounded-full border border-border bg-card/85 py-2 pr-2 pl-5 shadow-[0_12px_40px_-12px_rgb(0_0_0/0.35)] backdrop-blur-xl backdrop-saturate-150">
                  {running && <Loader2 className="size-4 shrink-0 animate-spin text-brand" />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{runTitle}</div>
                    <div className="hidden truncate text-xs text-muted-foreground sm:block">{runHint}</div>
                  </div>
                  {running ? (
                    <Button variant="outline" className="h-11 rounded-full" onClick={runFromBar}>
                      {tx(t('Показать', 'Show'))}
                    </Button>
                  ) : ready ? (
                    <button
                      type="button"
                      onClick={runFromBar}
                      className="inline-flex h-11 shrink-0 items-center rounded-full bg-brand px-5 text-[15px] font-semibold text-white transition-opacity hover:opacity-90"
                    >
                      {tx(t('Получить текст', 'Get the text'))}
                    </button>
                  ) : (
                    <GrayAction label={missingLabel} onClick={goToMissing} className="h-11 px-5" />
                  )}
                </div>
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
        BLA-БЛА ·{' '}
        <a href="https://github.com/ehroz1/bla-bla-text" target="_blank" rel="noreferrer noopener" className="hover:text-foreground">
          {tx(t('открытый код на GitHub', 'open source on GitHub'))}
        </a>
      </footer>
    </div>
  )
}

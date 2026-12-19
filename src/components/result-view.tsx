import { Check, ChevronDown, Copy, Download, FileText, Loader2, ScanSearch, Undo2, X } from 'lucide-react'
import { AiEditPanel } from '@/components/ai-edit'
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu'
import { toast } from '@/components/liquid-glass/glass-toast'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { applyIssue, findIssues, type Issue, proofreader } from '@/lib/proofread'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { Badge, Tabs } from '@/components/ui/misc'
import { exportResult, toTimestampedText } from '@/lib/export'
import { formatDuration } from '@/lib/utils'
import type { TranscriptResult } from '@/providers/types'
import { type L, t, tf, tx } from '@/lib/i18n'

type View = 'text' | 'segments' | 'json'
type Format = 'txt' | 'docx' | 'md' | 'srt' | 'vtt' | 'json'

const FORMATS: { id: Format; label: L; needsSegments?: boolean }[] = [
  { id: 'docx', label: t('документ Word', 'Word document') },
  { id: 'txt', label: t('простой текст', 'plain text') },
  { id: 'md', label: t('для заметок', 'for notes') },
  { id: 'srt', label: t('субтитры для видео', 'video subtitles'), needsSegments: true },
  { id: 'vtt', label: t('субтитры для сайта', 'website subtitles'), needsSegments: true },
  ]

/** Состояние правок сбрасывается через `key` у родителя. */
export function ResultView({ result, baseName, onEdit }: { result: TranscriptResult; baseName: string; onEdit?: (text: string) => void }) {
  const segs = result.segments ?? []
  const [view, setView] = useState<View>('text')
  const [copied, setCopied] = useState(false)
  const [text, setText] = useState(result.text)
  const [undo, setUndo] = useState<string | null>(null)

  const speakers = new Set(segs.map((s) => s.speaker).filter(Boolean))
  const shown = view === 'text' ? text : view === 'segments' ? toTimestampedText(segs) : JSON.stringify(result.raw ?? result, null, 2)
  const words = text.trim() ? text.trim().split(/\s+/).length : 0

  async function copy() {
    await navigator.clipboard.writeText(shown)
    setCopied(true)
    toast.success(tx(t('Текст скопирован', 'Text copied')))
    setTimeout(() => setCopied(false), 1500)
  }

  const current = { ...result, text }

  // Checking for likely recognition mistakes.
  const [issues, setIssues] = useState<Issue[] | null>(null)
  const [checking, setChecking] = useState<string | null>(null)
  // The open fix card: which finding and where its highlighted word is on screen.
  const [pop, setPop] = useState<{ i: number; rect: DOMRect } | null>(null)
  const setFocus = (i: number | null, el?: HTMLElement) => setPop(i == null || !el ? null : { i, rect: el.getBoundingClientRect() })
  const focus = pop?.i ?? null

  // The card is fixed to the screen, so it closes when the page moves under it.
  useEffect(() => {
    if (!pop) return
    const close = () => setPop(null)
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('[data-fix-card],[data-fix-mark]')) close()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    addEventListener('scroll', close, true)
    addEventListener('resize', close)
    addEventListener('pointerdown', onDown)
    addEventListener('keydown', onKey)
    return () => {
      removeEventListener('scroll', close, true)
      removeEventListener('resize', close)
      removeEventListener('pointerdown', onDown)
      removeEventListener('keydown', onKey)
    }
  }, [pop])
  const abortRef = useRef<AbortController | null>(null)
  const checker = proofreader()

  const setTextAndReport = (v: string) => {
    setText(v)
    onEdit?.(v)
  }

  async function check() {
    if (!checker) {
      toast.error(tx(t('Нужен ключ Gemini, Groq, OpenAI или Mistral', 'You need a Gemini, Groq, OpenAI or Mistral key')), {
        description: tx(t('Добавьте его в шаге «Ключ» — проверка использует его.', 'Add one in the key step — the check uses it.')),
      })
      return
    }
    const ctl = new AbortController()
    abortRef.current = ctl
    setView('text')
    setChecking(tf(t('Проверяю через {name}…', 'Checking with {name}…'), { name: checker.name }))
    try {
      const found = await findIssues(text, ctl.signal, (done, total) =>
        total > 1 && setChecking(tf(t('Проверяю через {name}: {d} из {n}…', 'Checking with {name}: {d} of {n}…'), { name: checker.name, d: done + 1 > total ? total : done + 1, n: total })),
      )
      setIssues(found)
      setFocus(null)
      if (!found.length) toast.success(tx(t('Ошибок не нашлось', 'No mistakes found')))
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast.error(tx(t('Не удалось проверить', 'Could not check')), { description: (e as Error).message })
    } finally {
      setChecking(null)
      abortRef.current = null
    }
  }

  const fix = (issue: Issue) => {
    const r = applyIssue(text, issues ?? [], issue)
    setTextAndReport(r.text)
    setIssues(r.issues)
    setFocus(null)
  }
  const fixAll = () => {
    let r = { text, issues: issues ?? [] }
    // From the end, so earlier positions stay valid.
    for (const issue of [...r.issues].sort((a, b) => b.start - a.start)) r = applyIssue(r.text, r.issues, issue)
    setTextAndReport(r.text)
    setIssues([])
    setPop(null)
    toast.success(tx(t('Всё исправлено', 'All fixed')))
  }
  const dismiss = (issue: Issue) => {
    setPop(null)
    setIssues((list) => (list ?? []).filter((x) => x !== issue))
  }
  const reviewing = view === 'text' && !!issues?.length
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary">{tf(t('{n} слов', '{n} words'), { n: words })}</Badge>
        {speakers.size > 0 && <Badge variant="secondary">{tf(t('голосов: {n}', 'voices: {n}'), { n: speakers.size })}</Badge>}
        {result.duration != null && <Badge variant="secondary">{formatDuration(result.duration)}</Badge>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs
          label={tx(t('Вид результата', 'Result view'))}
          value={view}
          onValueChange={setView}
          items={[
            { value: 'text', label: tx(t('Текст', 'Text')) },
            ...(segs.length ? [{ value: 'segments' as View, label: tx(t('С таймкодами', 'Timestamps')) }] : []),
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          {checking ? (
            <Button size="default" variant="outline" onClick={() => abortRef.current?.abort()} title={tx(t('Остановить', 'Stop'))}>
              <Loader2 className="animate-spin" /> {tx(t('Проверяю…', 'Checking…'))}
            </Button>
          ) : (
            <Button
              size="default"
              variant="outline"
              onClick={check}
              title={
                checker
                  ? tf(t('Найти места, где сервис мог ослышаться (через {name})', 'Find spots the service may have misheard (with {name})'), { name: checker.name })
                  : tx(t('Нужен ключ Gemini, Groq, OpenAI или Mistral', 'Needs a Gemini, Groq, OpenAI or Mistral key'))
              }
            >
              <ScanSearch /> {tx(t('Найти ошибки', 'Find mistakes'))}
            </Button>
          )}
          <Button size="default" variant="outline" onClick={copy}>
            {copied ? <Check /> : <Copy />} {copied ? tx(t('Скопировано', 'Copied')) : tx(t('Копировать', 'Copy'))}
          </Button>
          <GlassDropdownMenu>
            <GlassDropdownMenuTrigger className="h-10 gap-2 px-5 text-sm font-semibold">
              <Download className="size-4" /> {tx(t('Скачать', 'Download'))}
              <ChevronDown className="size-4 opacity-60" />
            </GlassDropdownMenuTrigger>
            <GlassDropdownMenuContent align="end">
              {FORMATS.filter((f) => !f.needsSegments || segs.length).map((f) => (
                <GlassDropdownMenuItem key={f.id} onClick={() => exportResult(current, f.id, baseName)}>
                  <FileText className="size-4" />
                  <span className="font-semibold">{f.id.toUpperCase()}</span>
                  <span className="text-xs opacity-60">{tx(f.label)}</span>
                </GlassDropdownMenuItem>
              ))}
            </GlassDropdownMenuContent>
          </GlassDropdownMenu>
        </div>
      </div>

      {checking && (
        <div className="flex items-center gap-2 rounded-2xl bg-brand/[0.07] px-4 py-3 text-sm font-medium">
          <Loader2 className="size-4 animate-spin text-brand" /> {checking}
        </div>
      )}

      {reviewing ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-warning/[0.1] px-4 py-3 text-sm">
            <span className="font-medium">
              {tf(t('Возможные ошибки: {n}. Нажмите на подсвеченное место, чтобы исправить.', 'Possible mistakes: {n}. Tap a highlighted spot to fix it.'), { n: issues!.length })}
            </span>
            <div className="flex gap-2">
              <Button size="sm" onClick={fixAll}>
                <Check /> {tx(t('Исправить всё', 'Fix all'))}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setIssues(null)}>
                {tx(t('Готово', 'Done'))}
              </Button>
            </div>
          </div>
          <div className="max-h-[60vh] min-h-64 overflow-auto rounded-2xl bg-[rgb(120_120_128/0.1)] p-4 text-[17px] leading-relaxed whitespace-pre-wrap">
            {renderMarked(text, issues!, focus, setFocus)}
          </div>
          {pop && issues![pop.i] && createPortal(<FixCard issue={issues![pop.i]} rect={pop.rect} onFix={fix} onKeep={dismiss} />, document.body)}
        </>
      ) : view === 'text' ? (
        <Textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            onEdit?.(e.target.value)
          }}
          className="max-h-[60vh] min-h-64 rounded-2xl p-4 text-[17px] leading-relaxed"
          aria-label={tx(t('Текст транскрибации', 'Transcript text'))}
        />
      ) : (
        <pre className="max-h-[60vh] min-h-64 overflow-auto rounded-2xl bg-[rgb(120_120_128/0.1)] p-4 text-sm leading-relaxed whitespace-pre-wrap">
          {shown}
        </pre>
      )}

      {undo != null && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {tx(t('Текст заменён результатом AI-правки.', 'The text was replaced with the AI edit.'))}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setIssues(null)
              setTextAndReport(undo)
              setUndo(null)
            }}
          >
            <Undo2 /> {tx(t('Вернуть как было', 'Undo'))}
          </Button>
        </div>
      )}

      <AiEditPanel
        text={text}
        baseName={baseName}
        onApply={(next) => {
          setUndo(text)
          setIssues(null)
          setTextAndReport(next)
          setView('text')
        }}
      />
    </div>
  )
}

/** The text with each finding highlighted; tapping one opens its fix card. */
function renderMarked(text: string, issues: Issue[], focus: number | null, setFocus: (i: number | null, el?: HTMLElement) => void) {
  const out: React.ReactNode[] = []
  let pos = 0
  issues.forEach((issue, i) => {
    if (issue.start < pos) return
    out.push(text.slice(pos, issue.start))
    const open = focus === i
    out.push(
      <button
        key={i}
        type="button"
        data-fix-mark=""
        onClick={(e) => setFocus(open ? null : i, e.currentTarget)}
        className={`rounded-md px-0.5 underline decoration-warning decoration-wavy decoration-2 underline-offset-4 transition-colors ${open ? 'bg-warning/30' : 'bg-warning/15 hover:bg-warning/25'}`}
        title={issue.reason}
      >
        {issue.original}
      </button>,
    )
    pos = issue.start + issue.original.length
  })
  out.push(text.slice(pos))
  return out
}

const CARD_W = 304
const CARD_H = 170

/** The fix card: drawn on the page itself (not inside the scrolling text), kept inside the screen, above the word if there is no room below. */
function FixCard({ issue, rect, onFix, onKeep }: { issue: Issue; rect: DOMRect; onFix: (i: Issue) => void; onKeep: (i: Issue) => void }) {
  const width = Math.min(CARD_W, innerWidth - 16)
  const left = Math.max(8, Math.min(rect.left, innerWidth - width - 8))
  const below = rect.bottom + 8 + CARD_H <= innerHeight || rect.top < CARD_H + 16
  const style: React.CSSProperties = below ? { top: rect.bottom + 8, left, width } : { bottom: innerHeight - rect.top + 8, left, width }
  return (
    <div
      data-fix-card=""
      role="dialog"
      style={style}
      className="fixed z-50 flex flex-col gap-2 rounded-2xl border border-border bg-card p-3.5 text-sm leading-snug shadow-[0_12px_40px_-12px_rgb(0_0_0/0.45)]"
    >
      <span>
        <span className="text-muted-foreground line-through">{issue.original}</span> → <span className="font-semibold">{issue.suggestion}</span>
      </span>
      {issue.reason && <span className="text-xs text-muted-foreground">{issue.reason}</span>}
      <span className="flex gap-2">
        <Button size="sm" onClick={() => onFix(issue)}>
          <Check /> {tx(t('Исправить', 'Fix'))}
        </Button>
        <Button size="sm" variant="outline" onClick={() => onKeep(issue)}>
          <X /> {tx(t('Оставить', 'Keep'))}
        </Button>
      </span>
    </div>
  )
}

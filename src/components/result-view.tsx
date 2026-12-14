import { Check, ChevronDown, Copy, Download, FileText } from 'lucide-react'
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu'
import { toast } from '@/components/liquid-glass/glass-toast'
import { useState } from 'react'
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

      {view === 'text' ? (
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

    </div>
  )
}

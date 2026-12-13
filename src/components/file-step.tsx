import { FileAudio, FileVideo, Upload, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { NativeSelect, Label } from '@/components/ui/input'
import { Badge } from '@/components/ui/misc'
import type { MediaInfo, PrepareMode } from '@/lib/audio'
import { cn, formatBytes, formatDuration } from '@/lib/utils'
import { t, tx } from '@/lib/i18n'

export function FileStep({
  file,
  info,
  onFile,
  disabled,
}: {
  file: File | null
  info: MediaInfo | null
  onFile: (f: File | null) => void
  disabled?: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])
  const isVideo = info?.hasVideo || file?.type.startsWith('video/')

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="audio/*,video/*,.mkv,.opus,.m4a,.flac,.amr,.3gp,.aac"
      className="hidden"
      onChange={(e) => {
        const f = e.target.files?.[0]
        if (f) onFile(f)
        e.target.value = ''
      }}
    />
  )

  if (!file) {
    return (
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={tx(t('Выбрать аудио или видео', 'Choose audio or video'))}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
            e.preventDefault()
            inputRef.current?.click()
          }
        }}
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          const f = e.dataTransfer.files?.[0]
          if (f) onFile(f)
        }}
        className={cn(
          'group relative flex w-full cursor-pointer flex-col items-center justify-center gap-4 overflow-hidden rounded-3xl border-2 border-dashed px-6 py-10 text-center transition-all outline-none focus-visible:ring-4 focus-visible:ring-brand/20 sm:py-12',
          drag
            ? 'scale-[1.01] border-brand/60 bg-brand/[0.07]'
            : 'border-brand/25 bg-gradient-to-b from-brand/[0.05] to-transparent hover:border-brand/45 hover:from-brand/[0.08]',
        )}
      >
        <div className="flex size-16 items-center justify-center rounded-[22px] bg-gradient-to-br from-brand via-[#a35cff] to-brand-2 text-white shadow-[0_12px_30px_-10px_rgb(107_75_255/0.7)] transition-transform group-hover:-translate-y-0.5">
          <Upload className="size-7" strokeWidth={2.2} />
        </div>
        <div className="space-y-1.5">
          <div className="text-lg font-semibold tracking-tight sm:text-xl">
            <span className="hidden sm:inline">{tx(t('Перетащите запись сюда', 'Drop your recording here'))}</span>
            <span className="sm:hidden">{tx(t('Выберите запись', 'Choose a recording'))}</span>
          </div>
          <div className="text-sm text-muted-foreground">
            <span className="hidden sm:inline">{tx(t('или нажмите, чтобы выбрать файл', 'or click to choose a file'))}</span>
            <span className="sm:hidden">{tx(t('Нажмите, чтобы открыть файлы', 'Tap to open your files'))}</span>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-1.5 text-xs text-muted-foreground">
          {['MP3', 'M4A', 'WAV', 'OGG', 'MP4', 'MOV', 'WEBM'].map((x) => (
            <span key={x} className="rounded-full bg-foreground/[0.05] px-2 py-0.5 font-medium">
              {x}
            </span>
          ))}
          <span className="px-1 py-0.5">{tx(t('и другие', 'and more'))}</span>
        </div>
        {input}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 rounded-2xl border border-foreground/[0.07] bg-white/70 p-3 dark:bg-white/[0.04]">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand/15 to-brand-2/15 text-brand">
          {isVideo ? <FileVideo className="size-6" /> : <FileAudio className="size-6" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold" title={file.name}>
            {file.name}
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Badge variant="secondary">{info ? formatDuration(info.duration) : tx(t('читаю…', 'reading…'))}</Badge>
            <Badge variant="secondary">{formatBytes(file.size)}</Badge>
            {isVideo && <Badge variant="brand">{tx(t('видео → возьмём звук', 'video → audio only'))}</Badge>}
            {info && !info.hasAudio && <Badge variant="destructive">{tx(t('нет звуковой дорожки', 'no audio track'))}</Badge>}
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onFile(null)}
          disabled={disabled}
          aria-label={tx(t('Убрать файл', 'Remove file'))}
          title={tx(t('Выбрать другой файл', 'Choose another file'))}
        >
          <X />
        </Button>
      </div>

      {url &&
        (isVideo ? (
          <video src={url} controls className="max-h-56 w-full rounded-2xl bg-black" />
        ) : (
          <audio src={url} controls className="h-11 w-full" />
        ))}
    </div>
  )
}

export function PrepareSelect({
  prepare,
  onPrepare,
  disabled,
}: {
  prepare: PrepareMode
  onPrepare: (m: PrepareMode) => void
  disabled?: boolean
}) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor="prepare">{tx(t('Как подготовить файл', 'How to prepare the file'))}</Label>
      <NativeSelect id="prepare" value={prepare} disabled={disabled} onChange={(e) => onPrepare(e.target.value as PrepareMode)}>
        <option value="mp3">{tx(t('Сжать в MP3 — быстрее всего (рекомендуем)', 'Compress to MP3 — fastest (recommended)'))}</option>
        <option value="wav">{tx(t('WAV без потерь — файл тяжелее', 'Lossless WAV — bigger upload'))}</option>
        <option value="original">{tx(t('Отправить как есть', 'Send as is'))}</option>
      </NativeSelect>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {tx(
          t(
            'Всё происходит в браузере. Длинные записи сами режутся на части и склеиваются обратно с верными таймкодами.',
            'It all happens in your browser. Long recordings are split automatically and stitched back with correct timestamps.',
          ),
        )}
      </p>
    </div>
  )
}

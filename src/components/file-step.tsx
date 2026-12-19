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
          'group relative flex w-full cursor-pointer items-center gap-4 overflow-hidden rounded-2xl border-2 border-dashed px-5 py-6 text-left transition-all outline-none focus-visible:ring-4 focus-visible:ring-brand/20 sm:justify-center sm:py-8',
          drag
            ? 'border-brand bg-brand/[0.06]'
            : 'border-foreground/15 hover:border-brand/50 hover:bg-brand/[0.03]',
        )}
      >
        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
          <Upload className="size-5" strokeWidth={2.2} />
        </div>
        <div className="min-w-0 space-y-0.5">
          <div className="text-[17px] font-semibold">
            <span className="hidden sm:inline">{tx(t('Перетащите или выберите файл', 'Drop or choose a file'))}</span>
            <span className="sm:hidden">{tx(t('Выберите запись', 'Choose a recording'))}</span>
          </div>
          <div className="text-sm text-muted-foreground">{tx(t('Аудио или видео любой длины', 'Audio or video of any length'))}</div>
        </div>
        {input}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 rounded-2xl bg-foreground/[0.035] p-3 dark:bg-white/[0.05]">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
          {isVideo ? <FileVideo className="size-6" /> : <FileAudio className="size-6" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold" title={file.name}>
            {file.name}
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Badge variant="secondary">{info ? formatDuration(info.duration) : tx(t('читаю…', 'reading…'))}</Badge>
            <Badge variant="secondary">{formatBytes(file.size)}</Badge>
            {isVideo && <Badge variant="secondary">{tx(t('видео', 'video'))}</Badge>}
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
      <Label htmlFor="prepare">{tx(t('Качество отправки', 'Upload quality'))}</Label>
      <NativeSelect id="prepare" value={prepare} disabled={disabled} onChange={(e) => onPrepare(e.target.value as PrepareMode)}>
        <option value="mp3">{tx(t('Обычное — быстрее всего (рекомендуем)', 'Standard — fastest (recommended)'))}</option>
        <option value="wav">{tx(t('Максимальное — дольше загрузка', 'Maximum — slower upload'))}</option>
        <option value="original">{tx(t('Без изменений', 'Unchanged'))}</option>
      </NativeSelect>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {tx(
          t(
            'Длинные записи тоже подходят — сайт сам разобьёт их на части и соберёт текст обратно.',
            'Long recordings are fine — the site splits them and puts the text back together.',
          ),
        )}
      </p>
    </div>
  )
}

// AI-правка текста через OpenRouter (https://openrouter.ai): один ключ — сотни моделей,
// часть из них бесплатные (суффикс :free и роутер openrouter/free). Запросы идут прямо
// из браузера: OpenRouter разрешает CORS.

import { ApiError, makeFetch, request, requestJson } from '@/providers/http'
import { t, tx, type L } from '@/lib/i18n'

export const OPENROUTER_API = 'https://openrouter.ai/api/v1'
/** Роутер OpenRouter, который сам выбирает доступную бесплатную модель. */
export const FREE_ROUTER = 'openrouter/free'

export interface LlmModel {
  id: string
  name: string
  free: boolean
  context: number
}

interface RawModel {
  id: string
  name?: string
  context_length?: number
  pricing?: { prompt?: string; completion?: string; request?: string }
  architecture?: { input_modalities?: string[]; output_modalities?: string[] }
}

const ctx = (signal?: AbortSignal) => ({ fetch: makeFetch(), signal: signal ?? new AbortController().signal })

const isZero = (v?: string) => v == null || Number(v) === 0

export function isFreeModel(m: RawModel): boolean {
  return m.id.endsWith(':free') || m.id === FREE_ROUTER || (isZero(m.pricing?.prompt) && isZero(m.pricing?.completion) && isZero(m.pricing?.request) && m.pricing != null)
}

/** Список текстовых моделей: сначала бесплатные, внутри — по размеру контекста. Ключ не нужен. */
export async function listModels(signal?: AbortSignal): Promise<LlmModel[]> {
  const { data } = await requestJson<{ data: RawModel[] }>(ctx(signal), `${OPENROUTER_API}/models`)
  return (data.data ?? [])
    .filter((m) => {
      const out = m.architecture?.output_modalities
      const inp = m.architecture?.input_modalities
      return (!out || out.includes('text')) && (!inp || inp.includes('text'))
    })
    .map((m) => ({ id: m.id, name: m.name ?? m.id, free: isFreeModel(m), context: m.context_length ?? 0 }))
    .sort((a, b) => {
      if (a.id === FREE_ROUTER) return -1
      if (b.id === FREE_ROUTER) return 1
      if (a.free !== b.free) return a.free ? -1 : 1
      return b.context - a.context || a.name.localeCompare(b.name)
    })
}

// Список моделей общий для всей страницы и живёт до перезагрузки.
let modelsCache: Promise<LlmModel[]> | null = null
let modelsLoaded: LlmModel[] = []
export function loadModels(force = false): Promise<LlmModel[]> {
  if (!modelsCache || force)
    modelsCache = listModels().then(
      (list) => (modelsLoaded = list),
      (e) => {
        modelsCache = null
        throw e
      },
    )
  return modelsCache
}

/** Порядок попыток: выбранная модель, затем (для бесплатной) роутер бесплатных и ещё несколько бесплатных. */
export function modelChain(model: string): string[] {
  const chosen = modelsLoaded.find((m) => m.id === model)
  if (chosen && !chosen.free) return [model]
  return [...new Set([model, FREE_ROUTER, ...modelsLoaded.filter((m) => m.free).slice(0, 4).map((m) => m.id)])]
}

/** Проверка ключа: лимиты и остаток кредитов. */
export async function checkKey(key: string, signal?: AbortSignal) {
  const { data } = await requestJson<{ data: { label?: string; limit?: number | null; limit_remaining?: number | null; usage?: number; is_free_tier?: boolean } }>(
    ctx(signal),
    `${OPENROUTER_API}/key`,
    { headers: { authorization: `Bearer ${key}` } },
  )
  return data.data
}

export interface EditPreset {
  id: string
  label: L
  prompt: string
}

const KEEP =
  'Keep the original language(s) of the text: it may mix Russian, English and Kazakh mid-sentence, do not translate. ' +
  'Return only the resulting text, without any comments, preface or markdown code fences.'

export const PRESETS: EditPreset[] = [
  {
    id: 'proofread',
    label: t('Исправить ошибки и пунктуацию', 'Fix errors and punctuation'),
    prompt:
      'You are an editor of speech-to-text transcripts. Fix punctuation, capitalization, spelling and obvious recognition errors ' +
      '(misheard words, wrongly split or merged words, misspelled names and English terms). Do not rephrase, shorten or add anything. ' +
      'Keep speaker labels and line breaks. ' +
      KEEP,
  },
  {
    id: 'clean',
    label: t('Убрать слова-паразиты и повторы', 'Remove filler words and repetitions'),
    prompt:
      'You are an editor of speech-to-text transcripts. Turn spoken language into clean readable text: remove filler words ' +
      '(ну, вот, типа, как бы, это самое, um, uh, like, you know), false starts and accidental repetitions, fix punctuation and obvious recognition errors. ' +
      'Keep the meaning, the wording and all facts; keep speaker labels. ' +
      KEEP,
  },
  {
    id: 'paragraphs',
    label: t('Разбить на абзацы', 'Split into paragraphs'),
    prompt:
      'You are an editor of speech-to-text transcripts. Split the text into logical paragraphs and fix punctuation. ' +
      'Do not change, remove or add words. ' +
      KEEP,
  },
  {
    id: 'summary',
    label: t('Краткое содержание', 'Summary'),
    prompt:
      'Write a concise structured summary of this transcript: the main topics, key points, decisions and action items as short bullet lists. ' +
      'Write the summary in the main language of the transcript. Plain text or simple markdown lists, no preface.',
  },
  {
    id: 'translate-ru',
    label: t('Перевести на русский', 'Translate into Russian'),
    prompt: 'Translate the text into natural Russian. Keep speaker labels and line breaks. Return only the translation.',
  },
  {
    id: 'translate-en',
    label: t('Перевести на английский', 'Translate into English'),
    prompt: 'Translate the text into natural English. Keep speaker labels and line breaks. Return only the translation.',
  },
  {
    id: 'custom',
    label: t('Своя инструкция', 'Custom instruction'),
    prompt: '',
  },
]

/** Пресеты, которые не сворачивают текст, можно безопасно резать на куски. */
export const CHUNKABLE = new Set(['proofread', 'clean', 'paragraphs', 'translate-ru', 'translate-en', 'custom'])

/** Режет текст на куски ≈maxChars по границам абзацев/строк/предложений. */
export function splitText(text: string, maxChars = 6000): string[] {
  if (text.length <= maxChars) return [text]
  const units = text.split(/(?<=\n)/).flatMap((line) => (line.length <= maxChars ? [line] : line.split(/(?<=[.!?…])\s+/)))
  const chunks: string[] = []
  let cur = ''
  for (const u of units) {
    if (cur && cur.length + u.length > maxChars) {
      chunks.push(cur)
      cur = ''
    }
    // Одно «предложение» длиннее лимита — режем по пробелам.
    if (u.length > maxChars) {
      for (let i = 0; i < u.length; i += maxChars) chunks.push(u.slice(i, i + maxChars))
      continue
    }
    cur += cur && !cur.endsWith('\n') && !/^\s/.test(u) ? ' ' + u : u
  }
  if (cur) chunks.push(cur)
  return chunks
}

function stripFences(s: string) {
  const m = s.trim().match(/^```[\w-]*\n([\s\S]*?)\n```$/)
  return m ? m[1] : s.trim()
}

/** Ошибки, при которых имеет смысл попробовать другую бесплатную модель. */
function retryable(e: unknown) {
  return e instanceof ApiError ? [404, 408, 429, 500, 502, 503, 504].includes(e.status) || (e.status === 400 && /model|provider|endpoint/i.test(e.message)) : e instanceof EmptyAnswer
}

class EmptyAnswer extends Error {}

export interface CompleteOptions {
  key: string
  model: string
  system: string
  text: string
  signal?: AbortSignal
}

export async function complete({ key, model, system, text, signal }: CompleteOptions): Promise<{ text: string; model: string }> {
  const res = await request(ctx(signal), `${OPENROUTER_API}/chat/completions`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
      // Необязательные заголовки атрибуции OpenRouter (только ASCII).
      'HTTP-Referer': typeof location !== 'undefined' ? location.origin : 'https://ehroz1.github.io',
      'X-Title': 'BLA-BLA transcriber',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: text },
      ],
    }),
  })
  const data = (await res.json()) as { model?: string; error?: { message?: string; code?: number }; choices?: { message?: { content?: string } }[] }
  // OpenRouter иногда отдаёт 200 с ошибкой провайдера внутри.
  if (data.error) throw new ApiError(data.error.message ?? 'OpenRouter error', data.error.code ?? 502, data)
  const out = data.choices?.[0]?.message?.content
  if (!out?.trim()) throw new EmptyAnswer(tx(t('Модель вернула пустой ответ', 'The model returned an empty answer')))
  return { text: stripFences(out), model: data.model ?? model }
}

/**
 * Правка с запасными моделями: если выбранная модель перегружена/недоступна (частая история
 * у бесплатных), пробуем следующие из fallbacks.
 */
export async function completeWithFallback(
  opts: Omit<CompleteOptions, 'model'> & { models: string[]; onModel?: (m: string) => void },
): Promise<{ text: string; model: string }> {
  let last: unknown
  for (const model of [...new Set(opts.models)]) {
    opts.onModel?.(model)
    try {
      return await complete({ ...opts, model })
    } catch (e) {
      if ((e as Error)?.name === 'AbortError' || !retryable(e)) throw e
      last = e
    }
  }
  throw last
}

export interface EditPrefs {
  model: string
  preset: string
  custom: string
  freeOnly: boolean
}

export const defaultEditPrefs: EditPrefs = { model: FREE_ROUTER, preset: 'proofread', custom: '', freeOnly: true }

// AI editing of a transcript with a language model the person has a key for: OpenRouter first
// (free models by default), then Gemini, Groq, OpenAI or Mistral. Two jobs: find spots the
// recognizer probably got wrong (with a fix for each), and rewrite the text by an instruction.
import { ApiError, requestJson } from '@/providers/http'
import { store } from '@/lib/storage'
import { completeWithFallback, loadModels, modelChain, splitText } from '@/lib/openrouter'

// `fetch` must be called on window, not as a method of another object.
const browserFetch: typeof fetch = (input, init) => fetch(input, init)

export type Issue = {
  /** Where the suspicious fragment starts in the text. */
  start: number
  original: string
  suggestion: string
  reason: string
}

type Checker = { id: string; name: string; run: (key: string, system: string, prompt: string, signal: AbortSignal, onModel?: (m: string) => void) => Promise<string> }

const SYSTEM = `You proofread automatic speech-recognition (ASR) transcripts. Find words or short phrases the recognizer most likely misheard: words that make no sense in context, garbled or non-existent words, wrongly split or merged words, misheard names, brands and technical terms (often English terms written in Cyrillic or vice versa), wrong word forms that break the sentence.
Do NOT report: style, punctuation, capitalization, filler words, colloquial speech, or anything that is plausibly what the speaker said.
For each finding, "original" must be copied EXACTLY, character for character, from the transcript and be as short as possible (1–6 words); "suggestion" is the corrected replacement; "reason" is a very short explanation in the transcript's language.
Answer with JSON only: {"issues":[{"original":"...","suggestion":"...","reason":"..."}]}. If nothing looks wrong, answer {"issues":[]}.`

const openaiLike =
  (base: string, models: string[], extra: Record<string, unknown> = {}) =>
  async (key: string, system: string, prompt: string, signal: AbortSignal) => {
    const json = system === SYSTEM
    let lastError: unknown
    // Models come and go; if one is gone, try the next.
    for (const model of models) {
      try {
        const { data } = await requestJson<{ choices?: { message?: { content?: string } }[] }>({ fetch: browserFetch, signal }, `${base}/chat/completions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            temperature: json ? 0 : 0.2,
            ...(json ? { response_format: { type: 'json_object' } } : {}),
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: prompt },
            ],
            ...extra,
          }),
        })
        return data.choices?.[0]?.message?.content ?? ''
      } catch (e) {
        lastError = e
        if (!(e instanceof ApiError) || (e.status !== 404 && e.status !== 400)) throw e
      }
    }
    throw lastError
  }

const CHECKERS: Checker[] = [
  {
    id: 'openrouter',
    name: 'OpenRouter',
    async run(key, system, prompt, signal, onModel) {
      // The list of free models gives the fallbacks; without it only the free router is tried.
      await loadModels().catch(() => undefined)
      const r = await completeWithFallback({ key, system, text: prompt, signal, models: modelChain(store.getEditPrefs().model), onModel })
      return r.text
    },
  },
  {
    id: 'gemini',
    name: 'Gemini',
    async run(key, system, prompt, signal) {
      const json = system === SYSTEM
      let lastError: unknown
      for (const model of ['gemini-flash-latest', 'gemini-2.5-flash']) {
        try {
          const { data } = await requestJson<{ candidates?: { content?: { parts?: { text?: string }[] } }[] }>(
            { fetch: browserFetch, signal },
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
            {
              method: 'POST',
              headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: system }] },
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                generationConfig: json ? { temperature: 0, responseMimeType: 'application/json' } : { temperature: 0.2 },
              }),
            },
          )
          return (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('')
        } catch (e) {
          lastError = e
          if (!(e instanceof ApiError) || e.status !== 404) throw e
        }
      }
      throw lastError
    },
  },
  { id: 'groq', name: 'Groq', run: openaiLike('https://api.groq.com/openai/v1', ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile']) },
  { id: 'openai', name: 'OpenAI', run: openaiLike('https://api.openai.com/v1', ['gpt-4.1-mini', 'gpt-4o-mini']) },
  { id: 'mistral', name: 'Mistral', run: openaiLike('https://api.mistral.ai/v1', ['mistral-medium-latest', 'mistral-small-latest']) },
]

/** The service that will edit the text, or null when no suitable key is saved. OpenRouter goes first. */
export function proofreader(): { id: string; name: string } | null {
  const c = CHECKERS.find((c) => store.getKey(c.id))
  return c ? { id: c.id, name: c.name } : null
}

/** Splits long text at paragraph or sentence ends, so each request stays small. */
function chunks(text: string, size = 6000): { offset: number; text: string }[] {
  const out: { offset: number; text: string }[] = []
  let pos = 0
  while (pos < text.length) {
    let end = Math.min(text.length, pos + size)
    if (end < text.length) {
      const slice = text.slice(pos, end)
      const cut = Math.max(slice.lastIndexOf('\n'), slice.lastIndexOf('. '), slice.lastIndexOf('? '), slice.lastIndexOf('! '))
      if (cut > size / 2) end = pos + cut + 1
    }
    out.push({ offset: pos, text: text.slice(pos, end) })
    pos = end
  }
  return out
}

function parse(raw: string): { original?: unknown; suggestion?: unknown; reason?: unknown }[] {
  const json = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)
  try {
    const data = JSON.parse(json) as { issues?: unknown }
    return Array.isArray(data.issues) ? data.issues : []
  } catch {
    return []
  }
}

export async function findIssues(text: string, signal: AbortSignal, onProgress?: (done: number, total: number, model?: string) => void): Promise<Issue[]> {
  const checker = CHECKERS.find((c) => store.getKey(c.id))
  if (!checker) throw new Error('no-key')
  const key = store.getKey(checker.id)
  const parts = chunks(text)
  const issues: Issue[] = []
  for (const [i, part] of parts.entries()) {
    onProgress?.(i, parts.length)
    const raw = await checker.run(key, SYSTEM, part.text, signal, (m) => onProgress?.(i, parts.length, m))
    let from = 0
    for (const it of parse(raw)) {
      const original = typeof it.original === 'string' ? it.original : ''
      const suggestion = typeof it.suggestion === 'string' ? it.suggestion : ''
      if (!original.trim() || original === suggestion) continue
      // Findings come in reading order; search forward first, then from the start of the chunk.
      let at = part.text.indexOf(original, from)
      if (at < 0) at = part.text.indexOf(original)
      if (at < 0) continue
      const start = part.offset + at
      if (issues.some((x) => start < x.start + x.original.length && x.start < start + original.length)) continue
      issues.push({ start, original, suggestion, reason: typeof it.reason === 'string' ? it.reason : '' })
      from = at + original.length
    }
  }
  onProgress?.(parts.length, parts.length)
  return issues.sort((a, b) => a.start - b.start)
}

/**
 * Rewrites the text by an instruction (clean up, paragraphs, summary, translation…). Long text
 * goes in parts when `chunkable`, joined back with the whitespace that was between them.
 */
export async function rewrite(
  text: string,
  system: string,
  chunkable: boolean,
  signal: AbortSignal,
  onProgress?: (done: number, total: number, model?: string) => void,
): Promise<string> {
  const checker = CHECKERS.find((c) => store.getKey(c.id))
  if (!checker) throw new Error('no-key')
  const key = store.getKey(checker.id)
  const parts = chunkable ? splitText(text) : [text]
  let out = ''
  for (const [i, part] of parts.entries()) {
    onProgress?.(i, parts.length)
    const raw = await checker.run(key, system, part, signal, (m) => onProgress?.(i, parts.length, m))
    const clean = raw.trim().replace(/^```[\w-]*\n([\s\S]*?)\n```$/, '$1')
    out += (i ? (parts[i - 1].match(/\s+$/)?.[0] ?? ' ') : '') + clean
  }
  return out
}

/** Applies one fix and moves the positions of the findings after it. */
export function applyIssue(text: string, issues: Issue[], issue: Issue): { text: string; issues: Issue[] } {
  const delta = issue.suggestion.length - issue.original.length
  return {
    text: text.slice(0, issue.start) + issue.suggestion + text.slice(issue.start + issue.original.length),
    issues: issues.filter((x) => x !== issue).map((x) => (x.start > issue.start ? { ...x, start: x.start + delta } : x)),
  }
}

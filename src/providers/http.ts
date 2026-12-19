import { sleep } from '@/lib/utils'
import type { ProviderContext } from './types'
import { t, tf, tx } from '@/lib/i18n'

export class ApiError extends Error {
  status: number
  body: unknown
  /** How long the service asked us to wait before the next try, if it said. */
  retryAfterMs?: number
  constructor(message: string, status: number, body?: unknown, retryAfterMs?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
    this.retryAfterMs = retryAfterMs
  }
}

/** "Please try again in 1h2m3.5s" / "retry after 20 seconds" → milliseconds. */
function parseWait(message: string | undefined, header: string | null): number | undefined {
  const h = header ? Number(header) : NaN
  if (Number.isFinite(h) && h >= 0) return h * 1000
  const m = message?.match(/try again in ((?:\d+(?:\.\d+)?(?:ms|h|m|s)\s*)+)/i)
  if (!m) return undefined
  let ms = 0
  for (const [, n, unit] of m[1].matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g)) ms += Number(n) * { ms: 1, s: 1000, m: 60_000, h: 3_600_000 }[unit as 'ms' | 's' | 'm' | 'h']
  return ms
}

const RATE_HEADER = /ratelimit|rate-limit|quota|remaining|credits|character-cost|request-id/i

export function pickRateHeaders(res: Response): Record<string, string> | undefined {
  const out: Record<string, string> = {}
  res.headers.forEach((v, k) => {
    if (RATE_HEADER.test(k)) out[k] = v
  })
  return Object.keys(out).length ? out : undefined
}

function extractMessage(body: unknown): string | undefined {
  if (!body) return undefined
  if (typeof body === 'string') return body.slice(0, 400)
  const b = body as Record<string, unknown>
  const err = b.error as Record<string, unknown> | string | undefined
  if (typeof err === 'string') return err
  if (err && typeof err.message === 'string') return err.message
  const detail = b.detail as Record<string, unknown> | string | undefined
  if (typeof detail === 'string') return detail
  if (detail && typeof detail.message === 'string') return detail.message
  if (Array.isArray(b.detail)) return JSON.stringify(b.detail).slice(0, 400)
  for (const k of ['message', 'err_msg', 'error_message', 'reason', 'msg']) {
    if (typeof b[k] === 'string') return b[k] as string
  }
  return JSON.stringify(body).slice(0, 400)
}

function humanize(status: number, msg?: string): string {
  const base = msg ? `: ${msg}` : ''
  switch (status) {
    case 400:
      return tx(t('Сервис отклонил запрос (400)', 'The service rejected the request (400)')) + base
    case 401:
      return tx(t('Ключ не подходит (401) — проверьте, что скопировали его целиком', 'Invalid key (401) — make sure you copied all of it')) + base
    case 402:
      return tx(t('Закончились кредиты/баланс (402)', 'Out of credits / balance (402)')) + base
    case 403:
      return tx(t('Доступ запрещён (403) — у ключа нет прав, или сервис недоступен из вашей страны', 'Access denied (403) — the key lacks permissions, or the service is unavailable in your country')) + base
    case 404:
      return tx(t('Не найдено (404) — модель или адрес API изменились', 'Not found (404) — the model or API address has changed')) + base
    case 413:
      return tx(t('Запись (или её часть) не проходит по лимитам сервиса (413) — выберите другой сервис', 'The recording (or a part of it) is over the service limits (413) — pick another service')) + base
    case 415:
      return tx(t('Формат файла не поддерживается (415)', 'Unsupported file format (415)')) + base
    case 429:
      return tx(t('Превышен лимит запросов (429) — подождите или смените сервис', 'Rate limit exceeded (429) — wait or switch to another service')) + base
    case 502:
    case 503:
    case 504:
      return tf(t('Сервис сейчас перегружен ({status}) — попробуйте через минуту или выберите другой сервис', 'The service is overloaded right now ({status}) — try again in a minute or pick another service'), { status }) + base
    default:
      return (status >= 500 ? tf(t('Ошибка на стороне сервиса ({status})', 'Service-side error ({status})'), { status }) : tf(t('Ошибка {status}', 'Error {status}'), { status })) + base
  }
}

/** fetch + разбор ошибок + понятные сообщения на языке интерфейса. */
export async function request(
  ctx: Pick<ProviderContext, 'fetch' | 'signal'> & Partial<Pick<ProviderContext, 'onStatus'>>,
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  // A busy service (502/503/504) usually recovers within seconds, so wait and ask again before giving up.
  // A rate limit (429) that says when to come back is waited out, if that is not too long.
  for (let attempt = 0; ; attempt++) {
    try {
      return await requestOnce(ctx, url, init)
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.status === 429 && e.retryAfterMs != null && e.retryAfterMs <= MAX_LIMIT_WAIT && attempt < 20) {
        await waitWithCountdown(ctx, e.retryAfterMs + 1500)
        continue
      }
      const wait = RETRY_WAIT[attempt]
      if (!RETRYABLE.has(e.status) || wait === undefined) throw e
      ctx.onStatus?.(
        tf(t('Сервис перегружен, пробую ещё раз через {s} с…', 'The service is busy, trying again in {s} s…'), { s: Math.round(wait / 1000) }),
      )
      await sleep(wait, ctx.signal)
    }
  }
}

/** Longest rate-limit pause we sit out (an hourly quota); a daily one is reported as an error instead. */
const MAX_LIMIT_WAIT = 75 * 60_000

async function waitWithCountdown(ctx: Pick<ProviderContext, 'signal'> & Partial<Pick<ProviderContext, 'onStatus'>>, ms: number) {
  const until = Date.now() + ms
  for (let left = ms; left > 0; left = until - Date.now()) {
    const total = Math.ceil(left / 1000)
    const clock = total >= 3600 ? `${Math.floor(total / 3600)} ч ${Math.floor((total % 3600) / 60)} мин` : total >= 60 ? `${Math.floor(total / 60)} мин ${total % 60} с` : `${total} с`
    const clockEn = clock.replace('ч', 'h').replace('мин', 'min').replace('с', 's')
    ctx.onStatus?.(
      tf(t('Лимит сервиса исчерпан. Продолжу сам через {clock} — не закрывайте вкладку…', 'The service limit is used up. Continuing by itself in {clock} — keep this tab open…'), {
        clock: tx(t(clock, clockEn)),
      }),
    )
    await sleep(Math.min(left, 1000), ctx.signal)
  }
}

const RETRYABLE = new Set([502, 503, 504])
const RETRY_WAIT = [3000, 8000, 15000]

async function requestOnce(
  ctx: Pick<ProviderContext, 'fetch' | 'signal'>,
  url: string,
  init: RequestInit,
): Promise<Response> {
  let res: Response
  try {
    res = await ctx.fetch(url, { ...init, signal: ctx.signal })
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e
    throw new Error(
      tx(
        t(
          'Браузер не смог отправить запрос: нет сети, блокировщик рекламы/VPN, или сервис запрещает прямые запросы из браузера (CORS). Включите CORS-прокси в «Настройках» для этого сервиса.',
          'The browser could not send the request: no network, an ad blocker/VPN, or the service blocks direct browser requests (CORS). Enable the CORS proxy for this service in Settings.',
        ),
      ),
    )
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    let body: unknown = text
    try {
      body = JSON.parse(text)
    } catch {
      /* not json */
    }
    const msg = extractMessage(body)
    throw new ApiError(humanize(res.status, msg), res.status, body, parseWait(msg, res.headers.get('retry-after')))
  }
  return res
}

export async function requestJson<T = unknown>(
  ctx: Pick<ProviderContext, 'fetch' | 'signal'>,
  url: string,
  init: RequestInit = {},
): Promise<{ data: T; res: Response }> {
  const res = await request(ctx, url, init)
  const text = await res.text()
  let data: T
  try {
    data = (text ? JSON.parse(text) : {}) as T
  } catch {
    data = text as unknown as T
  }
  return { data, res }
}

/** Опрос асинхронной задачи до готовности. */
export async function poll<T>(
  ctx: Pick<ProviderContext, 'signal' | 'onStatus'>,
  fn: () => Promise<{ done: boolean; value?: T; status?: string }>,
  { interval = 2500, timeoutMs = 3 * 60 * 60 * 1000 } = {},
): Promise<T> {
  const started = Date.now()
  for (;;) {
    const r = await fn()
    if (r.done) return r.value as T
    const secs = Math.round((Date.now() - started) / 1000)
    ctx.onStatus(tf(t('Сервис обрабатывает файл… {st}{secs} с', 'The service is processing the file… {st}{secs} s'), { st: r.status ? `(${r.status}) ` : '', secs }))
    if (Date.now() - started > timeoutMs)
      throw new Error(tx(t('Сервис слишком долго обрабатывает файл — попробуйте позже', 'The service is taking too long — try again later')))
    await sleep(interval, ctx.signal)
  }
}

/** Прокси: https://proxy.example.workers.dev/https://api.x.com/... */
export function makeFetch(proxy?: string): typeof fetch {
  const base = proxy?.trim().replace(/\/+$/, '')
  if (!base) return (input, init) => fetch(input, init)
  return (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    return fetch(`${base}/${url}`, init)
  }
}

export function langOrUndefined(v: unknown): string | undefined {
  return typeof v === 'string' && v && v !== 'auto' ? v : undefined
}

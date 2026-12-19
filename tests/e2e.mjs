// E2E-проверка без реальных ключей: ответы API подменяются (page.route), браузер настоящий.
// Run: npm run test:fixtures && npm run build && npm run test:e2e   (optionally: node tests/e2e.mjs tests/fixtures groq gemini)
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { mocks } from './mocks.mjs'

const fixtures = resolve(process.argv[2] ?? 'tests/fixtures')
const only = process.argv.slice(3)
const dist = resolve('dist')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' }
const server = createServer(async (req, res) => {
  const p = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'))
  try {
    res.writeHead(200, { 'Content-Type': types[extname(p)] ?? 'application/octet-stream' })
    res.end(await readFile(p))
  } catch {
    res.writeHead(404).end()
  }
}).listen(0)
const url = `http://127.0.0.1:${server.address().port}/`

const browser = await chromium.launch({ args: ['--disable-gpu', '--no-sandbox'] })
let failed = 0
const cases = Object.entries(mocks).filter(([key]) => !only.length || only.includes(key) || only.includes(key.split('@')[0]))

for (const [key, mock] of cases) {
  // 'gemini@en' — тот же сервис, но интерфейс на английском
  const [id, variant] = key.split('@')
  const lang = variant === 'en' ? 'en' : 'ru'
  for (const file of mock.files ?? ['short.wav']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    const calls = []
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('https://fonts.googleapis.com/**', (r) => r.abort())
    await page.route(mock.match, async (route) => {
      const req = route.request()
      calls.push({ method: req.method(), url: req.url(), headers: req.headers(), size: req.postDataBuffer()?.length ?? 0 })
      await route.fulfill(await mock.respond(req, calls.length))
    })
    await page.addInitScript(([id, key, lang]) => {
      localStorage.setItem('bbt:prefs', JSON.stringify({ provider: id, prepare: 'mp3', corsProxy: '', useProxyFor: {}, theme: 'light', lang }))
      localStorage.setItem(`bbt:key:${id}`, JSON.stringify(key))
    }, [id, mock.key ?? 'test-key', lang])
    await page.goto(url)
    await page.setInputFiles('input[type=file]', join(fixtures, file))
    await page.getByText(/^\d+:\d\d$/).first().waitFor({ timeout: 20000 })
    await page.getByRole('button', { name: /Получить текст|Get the text/ }).first().click()
    const ok = await Promise.race([
      page.getByText(/^(Результат|Result)$/).waitFor({ timeout: 600000 }).then(() => true),
      page.getByText(/^(Не получилось|Something went wrong)$/).waitFor({ timeout: 600000 }).then(() => false),
    ])
    const text = ok ? await page.locator('textarea[aria-label="Текст транскрибации"], textarea[aria-label="Transcript text"]').inputValue() : await page.locator('[role=alert]').innerText()
    const check = ok && mock.expect ? mock.expect({ text, calls }) : ok
    const status = check === true ? 'PASS' : 'FAIL'
    if (status === 'FAIL') failed++
    console.log(`${status} ${key} ${file}: ${calls.length} req, text=${JSON.stringify(text.slice(0, 120))}${typeof check === 'string' ? ' — ' + check : ''}`)
    if (errors.length) console.log('  page errors:', errors)
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${key}-${file}.png`, fullPage: true })
    await page.close()
  }
}
// AI-правка через OpenRouter: распознаём через Groq (мок), затем правим текст (мок OpenRouter).
// Первая модель отвечает 429 — проверяем переход на запасную бесплатную.
if (!only.length || only.includes('openrouter')) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  const errors = []
  const chat = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort())
  await page.route(mocks.groq.match, async (route) => route.fulfill(await mocks.groq.respond(route.request())))
  await page.route('https://openrouter.ai/api/v1/**', async (route) => {
    const req = route.request()
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (req.url().endsWith('/models'))
      return route.fulfill({
        status: 200,
        headers: cors,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [
            { id: 'paid/model', name: 'Paid', context_length: 9, pricing: { prompt: '0.000001', completion: '0.000002' } },
            { id: 'openrouter/free', name: 'Free Models Router', context_length: 200000, pricing: { prompt: '0', completion: '0' } },
            { id: 'vendor/good:free', name: 'Vendor: Good (free)', context_length: 100000, pricing: { prompt: '0', completion: '0' } },
            { id: 'vendor/music', name: 'Music', pricing: { prompt: '0', completion: '0' }, architecture: { output_modalities: ['audio'] } },
          ],
        }),
      })
    const body = JSON.parse(req.postData())
    chat.push({ model: body.model, auth: req.headers().authorization })
    if (chat.length === 1) return route.fulfill({ status: 429, headers: cors, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Rate limit exceeded: free-models-per-day' } }) })
    return route.fulfill({
      status: 200,
      headers: cors,
      contentType: 'application/json',
      body: JSON.stringify({
        model: body.model,
        choices: [
          {
            message: {
              content: body.messages[0].content.includes('speech-recognition')
                ? '{"issues":[{"original":"test","suggestion":"тестовая","reason":"английское слово"}]}'
                : 'Привет! Это тестовая транскрипция.',
            },
          },
        ],
      }),
    })
  })
  await page.addInitScript(() => {
    localStorage.setItem('bbt:prefs', JSON.stringify({ provider: 'groq', prepare: 'mp3', corsProxy: '', useProxyFor: {}, theme: 'light', lang: 'ru' }))
    localStorage.setItem('bbt:key:groq', JSON.stringify('test-key'))
    localStorage.setItem('bbt:key:openrouter', JSON.stringify('sk-or-test'))
  })
  await page.goto(url)
  await page.setInputFiles('input[type=file]', join(fixtures, 'short.wav'))
  await page.getByText(/^\d+:\d\d$/).first().waitFor({ timeout: 20000 })
  await page.getByRole('button', { name: /Получить текст/ }).first().click()
  await page.getByText(/^Результат$/).waitFor({ timeout: 60000 })
  const transcript = page.locator('textarea[aria-label="Текст транскрибации"]')
  // 1) «Править» → «Найти ошибки»: первая модель отвечает 429, вторая находит ошибку.
  await page.getByRole('button', { name: /^Править/ }).click()
  await page.getByRole('menuitem', { name: /Найти ошибки/ }).click()
  const mark = page.locator('[data-fix-mark]')
  await mark.first().waitFor({ timeout: 20000 })
  const marked = await mark.first().innerText()
  await page.getByRole('button', { name: 'Готово' }).click()
  // 2) «Править» → «Исправить ошибки и пунктуацию»: результат рядом, применяется кнопкой.
  await page.getByRole('button', { name: /^Править/ }).click()
  await page.getByRole('menuitem', { name: /Исправить ошибки и пунктуацию/ }).click()
  const out = page.locator('textarea[aria-label="Текст после AI-правки"]')
  await out.waitFor({ timeout: 20000 })
  const edited = await out.inputValue()
  await page.getByRole('button', { name: 'Заменить текст' }).click()
  const replaced = await transcript.inputValue()
  // 3) Настройки AI: в списке только бесплатные текстовые модели.
  await page.getByRole('button', { name: /^Править/ }).click()
  await page.getByRole('menuitem', { name: /Настройки AI/ }).click()
  await page.locator('#openrouter-model option').nth(1).waitFor({ state: 'attached', timeout: 10000 })
  const options = await page.locator('#openrouter-model option').allInnerTexts()
  const problems = [
    options.length !== 2 && `free-only list: ${JSON.stringify(options)}`,
    chat[0]?.model !== 'openrouter/free' && `first model ${chat[0]?.model}`,
    chat[1]?.model !== 'vendor/good:free' && `fallback model ${chat[1]?.model}`,
    chat[0]?.auth !== 'Bearer sk-or-test' && 'no bearer',
    marked !== 'test' && `marked=${marked}`,
    edited !== 'Привет! Это тестовая транскрипция.' && `edited=${edited}`,
    replaced !== edited && 'not applied',
    errors.length && `page errors: ${errors}`,
  ].filter(Boolean)
  if (problems.length) failed++
  console.log(`${problems.length ? 'FAIL' : 'PASS'} openrouter ai-edit: ${chat.length} chat req${problems.length ? ' — ' + problems.join('; ') : ''}`)
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/openrouter-ai-edit.png`, fullPage: true })
  await page.close()
}

await browser.close()
server.close()
process.exit(failed ? 1 : 0)

import { ChevronDown } from 'lucide-react'
import { type L, t, tx } from '@/lib/i18n'

const FAQ: { q: L; a: L }[] = [
  {
    q: t('Что это за сайт?', 'What is this site?'),
    a: t(
      'BLA-БЛА превращает аудио и видео в текст: встречи, лекции, интервью, голосовые сообщения. Понимает русский, английский (даже вперемешку) и казахский.',
      'BLA-БЛА turns audio and video into text: meetings, lectures, interviews, voice messages. It understands Russian, English (even mixed) and Kazakh.',
    ),
  },
  {
    q: t('Это бесплатно?', 'Is it free?'),
    a: t(
      'Да. Сайт сам распознавание не делает — он отправляет запись в один из сервисов распознавания речи. У большинства из них есть бесплатный лимит, которого хватает на часы записей.',
      'Yes. The site passes your recording to a speech recognition service. Most of them have a free allowance that covers hours of audio.',
    ),
  },
  {
    q: t('Зачем нужен ключ?', 'Why do I need a key?'),
    a: t(
      'Ключ — это как пароль от вашего бесплатного аккаунта в сервисе. Получить его — около минуты: на шаге 3 есть кнопка и инструкция. Сайт запоминает ключ, второй раз вводить не нужно.',
      'A key is like a password for your free account with the service. Getting one takes about a minute: step 3 has a button and instructions. The site remembers it.',
    ),
  },
  {
    q: t('Мои записи в безопасности?', 'Are my recordings safe?'),
    a: t(
      'У нас нет сервера: запись уходит только в выбранный вами сервис распознавания. Ключи и история хранятся лишь на вашем устройстве — их можно удалить в «Настройках».',
      'We have no server: your recording goes only to the service you choose. Keys and history stay on your device — you can delete them in Settings.',
    ),
  },
  {
    q: t('Какой сервис выбрать?', 'Which service should I pick?'),
    a: t(
      'Если не уверены — оставьте рекомендованный Groq: он быстрый, бесплатный и не просит банковскую карту. Для казахского хорошо подходит ElevenLabs.',
      'If unsure, keep the recommended Groq: fast, free and no bank card needed. For Kazakh, ElevenLabs works well.',
    ),
  },
  {
    q: t('Какие файлы подходят?', 'Which files work?'),
    a: t(
      'Почти любые аудио и видео с телефона или компьютера. Длинные записи тоже: сайт сам разделит их на части и соберёт текст обратно.',
      'Almost any audio or video from a phone or computer. Long recordings too: the site splits them and puts the text back together.',
    ),
  },
]

export function AboutPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="rise-in pt-2 text-[34px] font-bold tracking-[-0.02em]">{tx(t('О проекте', 'About'))}</h1>
        <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
          {tx(t('Коротко о том, как это работает.', 'A short answer to how it all works.'))}
        </p>
      </div>
      <div className="panel overflow-hidden">
        {FAQ.map((f, i) => (
          <details key={i} className="group relative" open={i === 0}>
            {i > 0 && <span aria-hidden className="absolute top-0 right-0 left-5 h-px bg-border" />}
            <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-4 text-[16px] font-medium">
              {tx(f.q)}
              <ChevronDown className="chev size-4 shrink-0 text-muted-foreground transition-transform" />
            </summary>
            <p className="-mt-1 px-5 pb-4 text-[15px] leading-relaxed text-muted-foreground">{tx(f.a)}</p>
          </details>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        {tx(t('Открытый код:', 'Open source:'))}{' '}
        <a className="font-medium text-brand" href="https://github.com/ehroz1/bla-bla-text" target="_blank" rel="noreferrer noopener">
          github.com/ehroz1/bla-bla-text
        </a>
      </p>
    </div>
  )
}

import { type L, t } from '@/lib/i18n'

/** Plain-language words about each service, for people who don't care about models and APIs. */
export const SIMPLE: Record<string, { hint: L; free: L }> = {
  groq: {
    hint: t('Быстрый и простой. Лучший выбор, чтобы начать.', 'Fast and simple. The best place to start.'),
    free: t('Бесплатно до 8 часов в день', 'Free for up to 8 hours a day'),
  },
  gemini: {
    hint: t('Хорошо понимает русский вперемешку с английским.', 'Great with Russian and English mixed together.'),
    free: t('Бесплатно, с дневным лимитом', 'Free, with a daily limit'),
  },
  elevenlabs: {
    hint: t('Очень точный. Хорошо знает казахский и различает голоса.', 'Very accurate. Knows Kazakh well and tells voices apart.'),
    free: t('Бесплатный лимит каждый месяц', 'A free allowance every month'),
  },
  speechmatics: {
    hint: t('Точный, когда в речи смешаны языки.', 'Accurate when languages are mixed in speech.'),
    free: t('Бесплатный бонус при регистрации', 'Free bonus when you sign up'),
  },
  assemblyai: {
    hint: t('Точный, различает голоса разных людей.', 'Accurate, tells different speakers apart.'),
    free: t('Бесплатный бонус при регистрации', 'Free bonus when you sign up'),
  },
  gladia: {
    hint: t('Подходит, когда говорят на казахском и русском вперемешку.', 'Good when Kazakh and Russian are mixed.'),
    free: t('Бесплатный бонус при регистрации', 'Free bonus when you sign up'),
  },
  mistral: {
    hint: t('Недорогой, различает голоса.', 'Affordable, tells voices apart.'),
    free: t('Есть бесплатный тариф', 'Has a free plan'),
  },
  deepgram: {
    hint: t('Очень быстрый. Нужна дополнительная настройка.', 'Very fast. Needs an extra setup step.'),
    free: t('Бесплатный бонус при регистрации', 'Free bonus when you sign up'),
  },
  soniox: {
    hint: t('Один из лучших для казахского. Платный, но недорогой.', 'One of the best for Kazakh. Paid, but cheap.'),
    free: t('Платный', 'Paid'),
  },
  yandex: {
    hint: t('Хорошо знает русский и казахский. Нужна дополнительная настройка.', 'Strong in Russian and Kazakh. Needs an extra setup step.'),
    free: t('Стартовый бонус', 'Starter bonus'),
  },
  openai: {
    hint: t('Высокое качество. Только платно.', 'High quality. Paid only.'),
    free: t('Платный', 'Paid'),
  },
}

export const simpleHint = (id: string, fallback: L | string) => SIMPLE[id]?.hint ?? fallback
export const simpleFree = (id: string, fallback: L | string) => SIMPLE[id]?.free ?? fallback

export const CARD_SIMPLE = {
  no: t('Без карты', 'No card'),
  yes: t('Нужна карта', 'Card required'),
  hold: t('Нужна карта', 'Card required'),
} as const

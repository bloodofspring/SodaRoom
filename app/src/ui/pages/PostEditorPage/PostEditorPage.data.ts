import { type TPostsErrorKind } from '@/store/slices/Posts'

export const POST_EDITOR_COPY = {
  createHeading: 'Новая запись',
  editHeading: 'Редактирование записи',
  titleLabel: 'Заголовок',
  contentLabel: 'Текст',
  statusLabel: 'Статус',
  slugLabel: 'Слаг',
  slugHintCreate: 'Оставьте поле пустым, чтобы сервер сформировал слаг сам.',
  slugHintEdit: 'Оставьте пустым, чтобы сохранить текущий слаг.',
  save: 'Сохранить',
  retry: 'Повторить',
  cancel: 'К списку записей',
  saved: 'Изменения сохранены.',
  saving: 'Сохранение…',
  saveBlocked: 'Сохранение недоступно, пока в полях есть ошибки.',
  limitExceeded: 'Превышен лимит 1 МиБ — сохранить нельзя.',
  loading: 'Загрузка записи…',
  notFound: 'Запись не найдена.',
  contentRequired: 'Текст записи не может быть пустым.',
  titleTooLong: 'Заголовок не длиннее 500 символов.',
  conflictTitle: 'Запись изменена в другой вкладке',
  conflictReload: 'Загрузить последнюю',
  conflictOverwrite: 'Сохранить мою версию',
  conflictReloadTitle: 'Загрузить последнюю версию?',
  conflictReloadBody: 'Несохранённые изменения будут потеряны.',
  conflictReloadConfirm: 'Загрузить',
  conflictCancel: 'Отмена',
  slugConflict: 'Этот слаг уже занят. Укажите другой.',
  slugFieldError: 'Укажите другой слаг.',
  byteCounter: (size: string): string => `${size} из 1 МиБ`,
  conflictNoVersion: 'Серверная версия неизвестна — загрузите последнюю версию.',
  conflictBody: (version: number): string =>
    `Серверная версия: ${version}. Загрузите последнюю версию или явно сохраните свою поверх неё.`,
} as const

export const POST_EDITOR_MAX_TITLE_LENGTH = 500

export const POST_EDITOR_MAX_CONTENT_BYTES = 1024 * 1024

export const POST_EDITOR_ERROR_MESSAGES: Record<TPostsErrorKind, string> = {
  invalid: 'Не удалось сохранить запись.',
  network: 'Сервис временно недоступен. Проверьте соединение и повторите попытку.',
  forbidden:
    'Сервер отклонил запрос по настройкам доступа (CORS/Origin). Проверьте конфигурацию развёртывания.',
  tooLarge: 'Текст больше 1 МиБ. Уменьшите объём и сохраните снова.',
  notFound: 'Запись не найдена.',
  notDeleted: 'Запись уже опубликована заново.',
  server: 'Сервис временно недоступен. Повторите попытку.',
}

export const STATUS_OPTIONS = [
  { value: 'published', content: 'Опубликовано' },
  { value: 'draft', content: 'Черновик' },
  { value: 'private', content: 'Приватная' },
]

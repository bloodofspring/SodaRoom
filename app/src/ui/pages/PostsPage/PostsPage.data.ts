import { POST_STATUS_LABELS } from '@/ui/components/PostStatusLabel'

export const POSTS_PAGE_LIMIT = 20

export const POSTS_PAGE_COPY = {
  heading: 'Архив записей',
  filterLabel: 'Статус',
  loading: 'Загрузка записей…',
  empty: 'Пока нет записей.',
  emptyFiltered: 'Нет записей с этим статусом.',
  error: 'Не удалось загрузить записи.',
  forbidden:
    'Сервер отклонил запрос по настройкам доступа (CORS/Origin). Проверьте конфигурацию развёртывания.',
  retry: 'Повторить',
  edit: 'Редактировать',
  archiveDate: 'Дата архива',
  notPublished: 'Не опубликовано',
  noDate: 'Без даты',
  deletedNotice:
    'Запись удалена. Её можно восстановить, пока приложение хранит идентификатор (до полной перезагрузки).',
  restore: 'Восстановить',
  restoring: 'Восстановление…',
  purge: 'Удалить навсегда',
  purgeTitle: 'Удалить запись навсегда?',
  purgeBody: (title: string | null): string =>
    title
      ? `Запись «${title}» и все её версии будут удалены без возможности восстановления.`
      : 'Запись и все её версии будут удалены без возможности восстановления.',
  purgeConfirm: 'Удалить навсегда',
  cancel: 'Отмена',
  lifecycleError: 'Не удалось выполнить действие. Повторите попытку.',
  alreadyLive: 'Запись уже опубликована заново — обновите список.',
  resultCount: (total: number): string => `Найдено записей: ${total}.`,
} as const

export const STATUS_FILTER_OPTIONS = [
  { value: 'all', content: 'Все' },
  { value: 'published', content: POST_STATUS_LABELS.published },
  { value: 'draft', content: POST_STATUS_LABELS.draft },
  { value: 'private', content: POST_STATUS_LABELS.private },
]

import { type TRevisionKind, type TRevisionSource } from '@/types'

export const REVISIONS_PAGE_COPY = {
  heading: 'История версий',
  backToPost: 'К записи',
  loading: 'Загрузка истории…',
  empty: 'История версий пуста.',
  error: 'Не удалось загрузить историю версий.',
  forbidden:
    'Сервер отклонил запрос по настройкам доступа (CORS/Origin). Проверьте конфигурацию развёртывания.',
  retry: 'Повторить',
  notFound: 'Запись не найдена.',
  backToList: 'К списку записей',
  noTitle: 'Без заголовка',
  emptySize: 'Пусто',
  view: 'Просмотреть',
  restore: 'Восстановить',
  viewerTitle: 'Версия',
  viewerEmpty: 'Пустая ревизия.',
  viewerError: 'Не удалось загрузить версию.',
  close: 'Закрыть',
  restoreTitle: 'Восстановить эту версию?',
  restoreBody:
    'Восстановление добавит две версии: снимок текущего текста и восстановленный текст. Ничего не удаляется. Восстанавливается только текст, текущий заголовок сохраняется.',
  restoreConfirm: 'Восстановить',
  cancel: 'Отмена',
  restoring: 'Восстановление…',
  restored: 'Версия восстановлена. История пополнилась двумя записями.',
  conflictTitle: 'Запись изменена в другой вкладке',
  conflictBody: (version: number | null): string =>
    version === null
      ? 'Серверную версию определить не удалось. Обновите историю и повторите попытку.'
      : `Серверная версия: ${version}. История обновлена, повторите восстановление.`,
  conflictRefresh: 'Обновить историю',
  resultCount: (total: number): string => `Найдено версий: ${total}.`,
  viewerLoading: 'Загрузка версии…',
} as const

export const REVISION_KIND_LABELS: Record<TRevisionKind, string> = {
  revision: 'Ревизия',
  autosave: 'Автосохранение',
}

export const REVISION_SOURCE_LABELS: Record<TRevisionSource, string> = {
  import: 'Импорт',
  edit: 'Правка',
  restore: 'Восстановление',
  'restore-snapshot': 'Снимок перед восстановлением',
}

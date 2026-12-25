export const LOGIN_PAGE_COPY = {
  heading: 'Вход в архив',
  identifierLabel: 'Логин',
  passwordLabel: 'Пароль',
  submit: 'Войти',
  submitting: 'Вход…',
  errorInvalid: 'Не удалось войти. Проверьте логин и пароль.',
  errorNetwork: 'Сервис временно недоступен. Проверьте соединение и повторите попытку.',
  errorForbidden:
    'Сервер отклонил запрос по настройкам доступа (CORS/Origin). Проверьте конфигурацию развёртывания.',
  errorLocked: 'Слишком много попыток входа. Повторите попытку позже.',
  noticeExpired: 'Сеанс работы завершён. Войдите снова.',
  noticeHydration: 'Не удалось проверить сессию. Войдите, чтобы продолжить.',
  redirecting: 'Перенаправление…',
  validationAnnouncement: 'Проверьте правильность заполнения полей',
} as const

export const LOGIN_FIELD_COPY = {
  identifierRequired: 'Укажите логин',
  passwordRequired: 'Укажите пароль',
  tooLong: 'Не более 200 символов',
} as const

export const formatCountdown = (totalSeconds: number): string => {
  const safeSeconds = Math.max(0, Math.trunc(totalSeconds))
  const minutes = String(Math.floor(safeSeconds / 60)).padStart(2, '0')
  const seconds = String(safeSeconds % 60).padStart(2, '0')

  return `${minutes}:${seconds}`
}

export const lockedRetryHint = (totalSeconds: number): string =>
  `Повторите через ${formatCountdown(totalSeconds)}`

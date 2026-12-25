const DATE_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
})

const toDate = (value: string | null): Date | null => {
  if (value === null) {
    return null
  }

  const date = new Date(value)

  return Number.isNaN(date.getTime()) ? null : date
}

/**
Archive dates are RFC3339 UTC strings; display is centralized here.
*/
export const formatArchiveDate = (value: string | null): string | null => {
  const date = toDate(value)

  return date === null ? null : DATE_FORMATTER.format(date)
}

export const formatArchiveDateTime = (value: string | null): string | null => {
  const date = toDate(value)

  return date === null ? null : DATE_TIME_FORMATTER.format(date)
}

export const formatByteSize = (bytes: number): string => {
  if (bytes <= 0) {
    return '0 Б'
  }

  const units = ['Б', 'КБ', 'МБ']
  const exponent = Math.min(2, Math.floor(Math.log(bytes) / Math.log(1024)))

  return exponent === 0
    ? `${bytes} Б`
    : `${(bytes / 1024 ** exponent).toFixed(1)} ${units[exponent]}`
}

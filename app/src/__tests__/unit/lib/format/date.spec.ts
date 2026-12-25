import { formatArchiveDate, formatArchiveDateTime, formatByteSize } from '@/lib/format/date'

describe('date formatter', () => {
  it('formats an RFC3339 UTC string as an archive date', () => {
    expect(formatArchiveDate('2023-05-01T10:00:00Z')).toBe('01 мая 2023 г.')
  })

  it('returns null for a null or invalid value', () => {
    expect(formatArchiveDate(null)).toBeNull()
    expect(formatArchiveDate('not-a-date')).toBeNull()
  })

  it('formats date and time in UTC', () => {
    expect(formatArchiveDateTime('2024-03-05T12:30:00Z')).toBe('05.03.2024, 12:30')
    expect(formatArchiveDateTime(null)).toBeNull()
  })

  it('formats byte sizes including zero', () => {
    expect(formatByteSize(0)).toBe('0 Б')
    expect(formatByteSize(512)).toBe('512 Б')
    expect(formatByteSize(2048)).toBe('2.0 КБ')
  })
})

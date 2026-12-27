import { BROWSER_ID_KEY } from '@sodoroom/shared'

export const getBrowserId = () => {
  const existing = localStorage.getItem(BROWSER_ID_KEY)
  if (existing) {
    return existing
  }
  const created = crypto.randomUUID()
  localStorage.setItem(BROWSER_ID_KEY, created)
  return created
}

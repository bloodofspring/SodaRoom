import { type Locator } from '@playwright/test'

/**
 * Проверяет видимость элемента без выброса ошибки (возвращает false при таймауте/ошибке).
 * Удобно для условных проверок «если элемент есть — проверить что-то».
 */
export const isVisibleSafe = async (locator: Locator): Promise<boolean> => {
  try {
    return await locator.isVisible()
  } catch {
    return false
  }
}

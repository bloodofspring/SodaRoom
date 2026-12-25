import { expect, test, type Page } from '@playwright/test'

import {
  expectLoginPage,
  login,
  openPostFromList,
  openRevisionsFromDetail,
  submitLogin,
} from './_shared/auth'
import { PAGE_LOAD_TIMEOUT } from './_shared/constants'
import { ROUTES, SEEDED_POSTS, TEST_IDS } from './_shared/selectors'

const openSeededRevisions = async (page: Page): Promise<void> => {
  await login(page)
  await openPostFromList(page, 'Первый пост архива')
  await openRevisionsFromDetail(page, SEEDED_POSTS.published)
}

test.describe('История версий', () => {
  test.describe.configure({ timeout: PAGE_LOAD_TIMEOUT })

  test('REV-001 Список версий показывает метаданные и автосохранение', async ({ page }) => {
    await openSeededRevisions(page)

    await expect(page.getByRole('heading', { name: 'История версий' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'ID' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Дата' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Тип' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Источник' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Заголовок' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Размер' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Действия' })).toBeVisible()
    await expect(page.getByRole('row')).toHaveCount(4)

    const autosaveRow = page.getByRole('row').filter({ hasText: '103' })
    const editRow = page.getByRole('row').filter({ hasText: '102' })
    const importRow = page.getByRole('row').filter({ hasText: '101' })

    await expect(autosaveRow).toContainText('Автосохранение')
    await expect(autosaveRow).toContainText('Правка')
    await expect(autosaveRow).toContainText('Первый пост архива')
    await expect(autosaveRow).toContainText('49 Б')
    await expect(editRow).toContainText('Ревизия')
    await expect(editRow).toContainText('83 Б')
    await expect(importRow).toContainText('Импорт')
    await expect(importRow).toContainText('49 Б')
  })

  test('REV-002 Просмотр версии показывает очищенный текст', async ({ page }) => {
    await openSeededRevisions(page)

    await page.getByRole('button', { name: /Просмотреть: .*ID 101/ }).click()

    const viewer = page.getByRole('dialog')

    await expect(viewer).toBeVisible()
    await expect(viewer).toContainText('Импортированный текст.')
    await expect(viewer.getByText('<p>', { exact: false })).toHaveCount(0)
    await viewer.getByRole('button', { name: 'Закрыть', exact: true }).click()
    await expect(viewer).toHaveCount(0)
  })

  test('REV-003 Восстановление добавляет две версии, сохраняет снимок и заголовок', async ({
    page,
  }) => {
    await openSeededRevisions(page)

    await page.getByRole('button', { name: /Восстановить: .*ID 101/ }).click()

    const restoreDialog = page.getByRole('dialog')

    await expect(restoreDialog).toContainText('Восстановление добавит две версии')
    await expect(restoreDialog).toContainText('Ничего не удаляется')
    await expect(restoreDialog).toContainText('Восстанавливается только текст')
    await expect(restoreDialog).toContainText('текущий заголовок сохраняется')
    await restoreDialog.getByRole('button', { name: 'Восстановить', exact: true }).click()

    await expect(page.getByTestId(TEST_IDS.revisionsRestored)).toBeVisible()
    await expect(page.getByTestId(TEST_IDS.revisionsResultsStatus)).toHaveText('Найдено версий: 5.')

    const rows = page.getByRole('row')

    await expect(rows.nth(1)).toContainText('Восстановление')
    await expect(rows.nth(2)).toContainText('Снимок перед восстановлением')

    await page.getByRole('button', { name: /Просмотреть: .*ID 104/ }).click()

    const snapshotViewer = page.getByRole('dialog')

    await expect(snapshotViewer).toContainText('Первый абзац архива с разметкой.')
    await snapshotViewer.getByRole('button', { name: 'Закрыть', exact: true }).click()

    await page.getByRole('link', { name: 'К записи' }).click()

    await expect(page.getByTestId(TEST_IDS.postDetail)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Первый пост архива' })).toBeVisible()
    await expect(page.getByText('Версия 4')).toBeVisible()
    await expect(page.getByText('Импортированный текст.')).toBeVisible()

    await page.getByRole('link', { name: 'К списку записей' }).click()

    await expect(page.getByRole('link', { name: 'Первый пост архива', exact: true })).toBeVisible()
    await expect(page.getByText('Импортированный текст.')).toBeVisible()
  })

  test('REV-004 Пустая история и отсутствующая запись показывают свои состояния', async ({
    page,
  }) => {
    await login(page)
    await openPostFromList(page, /^02 ноября 2022/)
    await openRevisionsFromDetail(page, SEEDED_POSTS.untitledPublished)

    await expect(page.locator('[data-qa="revisions-empty"]')).toHaveText('История версий пуста.')
    await expect(page.getByRole('table')).toHaveCount(0)

    await page.goto('/posts/999/revisions')

    await expect(page).toHaveURL((url) => url.pathname === ROUTES.login)
    await expectLoginPage(page)

    await submitLogin(page, '/posts/999/revisions')

    await expect(page.getByRole('heading', { name: 'Запись не найдена.' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'К списку записей' })).toBeVisible()
  })
})

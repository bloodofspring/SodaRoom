import { expect, test, type Page } from '@playwright/test'

import { login, openEditFromDetail, openNewPostEditor, openPostFromList } from './_shared/auth'
import { PAGE_LOAD_TIMEOUT } from './_shared/constants'
import { ROUTES, SEEDED_POSTS, TEST_IDS } from './_shared/selectors'

type TDirectUpdate = {
  title: string
  content: string
  status: 'published' | 'draft' | 'private'
  version: number
}

/**
The mock DB and its session flag are per page, so a second browser tab cannot
share them. Mutate through the public API from the same page to simulate an
edit made elsewhere (AC-44).
*/
const updatePostFromAnotherTab = async (
  page: Page,
  id: number,
  body: TDirectUpdate,
): Promise<void> => {
  const status = await page.evaluate(
    async ({ postId, payload }) => {
      const response = await fetch(`/api/v1/posts/${postId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      return response.status
    },
    { postId: id, payload: body },
  )

  expect(status).toBe(200)
}

test.describe('CRUD записей', () => {
  test.describe.configure({ timeout: PAGE_LOAD_TIMEOUT })

  test('CRUD-001 Создание записи открывает детальную страницу с серверным слагом', async ({
    page,
  }) => {
    await login(page)
    await openNewPostEditor(page)

    await page.getByLabel('Заголовок').fill('E2E created post')
    await page.getByLabel('Слаг').fill('e2e-created-post')
    await page.getByLabel('Текст').fill('<p>Создано в e2e.</p>')
    await page.getByRole('combobox', { name: 'Статус' }).click()
    await page.getByRole('option', { name: 'Опубликовано', exact: true }).click()
    await page.getByTestId(TEST_IDS.editorSave).click()

    await expect(page.getByTestId(TEST_IDS.postDetail)).toBeVisible()

    const createdPath = new URL(page.url()).pathname

    expect(createdPath).toMatch(/^\/posts\/\d+$/)
    expect(createdPath).not.toBe(ROUTES.newPost)

    await expect(page.getByRole('heading', { name: 'E2E created post' })).toBeVisible()
    await expect(page.getByText('Слаг: e2e-created-post')).toBeVisible()
    await expect(page.getByText('Опубликовано', { exact: true })).toBeVisible()
    await expect(page.getByText('Версия 1')).toBeVisible()

    await page.getByRole('link', { name: 'К списку записей' }).click()

    await expect(page.getByRole('link', { name: 'E2E created post', exact: true })).toBeVisible()
    await expect(page.getByText('Создано в e2e.')).toBeVisible()
  })

  test('CRUD-002 Редактирование сохраняет версию и обновляет список', async ({ page }) => {
    await login(page)
    await openPostFromList(page, 'Первый пост архива')
    await expect(page.getByText('Версия 3')).toBeVisible()

    await openEditFromDetail(page, SEEDED_POSTS.published)

    const title = page.getByLabel('Заголовок')

    await expect(title).toHaveValue('Первый пост архива')
    await title.fill('Обновлённый заголовок')
    await page.getByLabel('Текст').fill('<p>Обновлённый текст.</p>')
    await page.getByTestId(TEST_IDS.editorSave).click()

    await expect(page.getByTestId(TEST_IDS.editorSaved)).toBeVisible()

    await page.getByRole('link', { name: 'К списку записей' }).click()

    await expect(
      page.getByRole('link', { name: 'Обновлённый заголовок', exact: true }),
    ).toBeVisible()
    await expect(page.getByText('Обновлённый текст.')).toBeVisible()

    await page.getByRole('link', { name: 'Обновлённый заголовок', exact: true }).click()

    await expect(page.getByTestId(TEST_IDS.postDetail)).toBeVisible()
    await expect(page.getByText('Версия 4')).toBeVisible()
    await expect(page.getByText('Обновлённый текст.')).toBeVisible()
  })

  test('CRUD-003 Конфликт версий загружает последнюю версию и явно перезаписывает', async ({
    page,
  }) => {
    await login(page)
    await openPostFromList(page, 'Первый пост архива')
    await openEditFromDetail(page, SEEDED_POSTS.published)

    await updatePostFromAnotherTab(page, SEEDED_POSTS.published, {
      title: 'Первый пост (сервер)',
      content: '<p>Серверная правка.</p>',
      status: 'published',
      version: 3,
    })

    await page.getByLabel('Заголовок').fill('Моя правка')
    await page.getByTestId(TEST_IDS.editorSave).click()

    const conflict = page.getByTestId(TEST_IDS.editorConflict)

    await expect(conflict).toBeVisible()
    await expect(conflict).toContainText('Серверная версия: 4.')
    await expect(page.getByTestId(TEST_IDS.editorConflictReload)).toBeVisible()
    await expect(page.getByTestId(TEST_IDS.editorConflictOverwrite)).toBeVisible()

    await page.getByTestId(TEST_IDS.editorConflictReload).click()

    const reloadDialog = page.getByRole('dialog')

    await expect(reloadDialog).toContainText('Загрузить последнюю версию?')
    await reloadDialog.getByRole('button', { name: 'Загрузить', exact: true }).click()

    await expect(conflict).toHaveCount(0)
    await expect(page.getByLabel('Заголовок')).toHaveValue('Первый пост (сервер)')
    await expect(page.getByLabel('Текст')).toHaveValue('<p>Серверная правка.</p>')

    await updatePostFromAnotherTab(page, SEEDED_POSTS.published, {
      title: 'Версия 5',
      content: '<p>Ещё одна серверная.</p>',
      status: 'published',
      version: 4,
    })

    await page.getByLabel('Текст').fill('<p>Моя победа.</p>')
    await page.getByTestId(TEST_IDS.editorSave).click()

    await expect(conflict).toBeVisible()
    await expect(conflict).toContainText('Серверная версия: 5.')

    await page.getByTestId(TEST_IDS.editorConflictOverwrite).click()

    await expect(page.getByTestId(TEST_IDS.editorSaved)).toBeVisible()

    await page.getByRole('link', { name: 'К списку записей' }).click()
    await expect(
      page.getByRole('link', { name: 'Первый пост (сервер)', exact: true }),
    ).toBeVisible()

    await page.getByRole('link', { name: 'Первый пост (сервер)', exact: true }).click()

    await expect(page.getByTestId(TEST_IDS.postDetail)).toBeVisible()
    await expect(page.getByText('Версия 6')).toBeVisible()
    await expect(page.getByText('Моя победа.')).toBeVisible()
  })

  test('CRUD-004 Удаление даёт уведомление, восстановление возвращает запись, purge только после удаления', async ({
    page,
  }) => {
    await login(page)
    await openPostFromList(page, 'Первый пост архива')

    await expect(page.getByText('Удалить навсегда', { exact: true })).toHaveCount(0)

    await page.getByTestId(TEST_IDS.postDelete).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Удалить', exact: true }).click()

    await expect(page).toHaveURL((url) => url.pathname === ROUTES.posts)

    const notice = page.getByTestId(TEST_IDS.restoreNotice)

    await expect(notice).toBeVisible()
    await expect(notice).toContainText('«Первый пост архива»')
    await expect(page.getByRole('link', { name: 'Первый пост архива', exact: true })).toHaveCount(0)
    await expect(page.getByTestId(TEST_IDS.purgePost)).toBeVisible()

    await page.getByTestId(TEST_IDS.restorePost).click()

    await expect(notice).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Первый пост архива', exact: true })).toBeVisible()
    await expect(page.getByTestId(TEST_IDS.purgePost)).toHaveCount(0)

    await page.getByRole('link', { name: 'Первый пост архива', exact: true }).click()
    await page.getByTestId(TEST_IDS.postDelete).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Удалить', exact: true }).click()

    await expect(page).toHaveURL((url) => url.pathname === ROUTES.posts)

    await page.getByTestId(TEST_IDS.purgePost).click()

    const purgeDialog = page.getByRole('dialog')

    await expect(purgeDialog).toContainText('Удалить запись навсегда?')
    await expect(purgeDialog).toContainText(
      'все её версии будут удалены без возможности восстановления',
    )
    await purgeDialog.getByRole('button', { name: 'Отмена', exact: true }).click()

    await expect(notice).toBeVisible()
    await expect(page.getByTestId(TEST_IDS.purgePost)).toBeVisible()

    await page.getByTestId(TEST_IDS.purgePost).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Удалить навсегда', exact: true })
      .click()

    await expect(notice).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Первый пост архива', exact: true })).toHaveCount(0)
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(3)
  })

  test('CRUD-005 Превышение 1 МиБ блокирует сохранение', async ({ page }) => {
    await login(page)
    await openPostFromList(page, 'Первый пост архива')
    await openEditFromDetail(page, SEEDED_POSTS.published)

    await page.getByLabel('Текст').fill('a'.repeat(1024 * 1024 + 1))

    await expect(page.getByTestId(TEST_IDS.editorCounter)).toHaveText('1.0 МБ из 1 МиБ')
    await expect(page.getByText('Превышен лимит 1 МиБ — сохранить нельзя.')).toBeVisible()
    await expect(page.getByTestId(TEST_IDS.editorSave)).toBeDisabled()
  })

  test('CRUD-006 Конфликт слага показывает ошибку поля и снимается после правки', async ({
    page,
  }) => {
    await login(page)
    await openNewPostEditor(page)

    await page.getByLabel('Заголовок').fill('Новый пост')
    await page.getByLabel('Текст').fill('<p>Текст нового поста.</p>')

    const slug = page.getByLabel('Слаг')

    await slug.fill('pervyy-post-arkhiva')
    await page.getByTestId(TEST_IDS.editorSave).click()

    const conflict = page.getByTestId('editor-slug-conflict')

    await expect(conflict).toBeVisible()
    await expect(conflict).toContainText('Этот слаг уже занят. Укажите другой.')
    await expect(slug).toBeFocused()

    await slug.fill('novyy-post-e2e')

    await expect(conflict).toHaveCount(0)

    await page.getByTestId(TEST_IDS.editorSave).click()

    await expect(page.getByTestId(TEST_IDS.postDetail)).toBeVisible()
    await expect(page.getByText('Слаг: novyy-post-e2e')).toBeVisible()
  })
})

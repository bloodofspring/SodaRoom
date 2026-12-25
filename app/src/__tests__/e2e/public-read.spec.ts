import { expect, test } from '@playwright/test'

import { openPostFromList, openPublicPostsPage } from './_shared/auth'
import { PAGE_LOAD_TIMEOUT } from './_shared/constants'
import { SEEDED_POSTS, TEST_IDS } from './_shared/selectors'

test.describe('Публичное чтение архива', () => {
  test.describe.configure({ timeout: PAGE_LOAD_TIMEOUT })

  test('PR-001 Анонимный архив показывает только опубликованные записи', async ({ page }) => {
    await openPublicPostsPage(page)

    const main = page.getByRole('main')

    await expect(page.getByRole('link', { name: 'Первый пост архива', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: /^02 ноября 2022/ })).toBeVisible()
    await expect(main.getByRole('listitem')).toHaveCount(2)
    await expect(page.getByRole('link', { name: 'Черновик', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Приватная запись', exact: true })).toHaveCount(0)
    await expect(page.getByTestId('posts-status-filter')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Новая запись', exact: true })).toHaveCount(0)
    await expect(page.getByTestId(TEST_IDS.logoutControl)).toHaveCount(0)
    await expect(page.getByRole('link', { name: /^Редактировать:/ })).toHaveCount(0)
  })

  test('PR-002 Анонимная карточка показывает опубликованную запись без админ-действий', async ({
    page,
  }) => {
    await openPublicPostsPage(page)
    await openPostFromList(page, 'Первый пост архива')

    await expect(page.getByRole('heading', { name: 'Первый пост архива' })).toBeVisible()
    await expect(page.getByText(/Первый абзац архива с разметкой/)).toBeVisible()
    await expect(page.getByText('Слаг: pervyy-post-arkhiva')).toBeVisible()

    await expect(page.getByTestId(TEST_IDS.postEdit)).toHaveCount(0)
    await expect(page.getByTestId(TEST_IDS.postRevisions)).toHaveCount(0)
    await expect(page.getByTestId(TEST_IDS.postDelete)).toHaveCount(0)
    await expect(page.getByText('Версия 3')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Вход в архив' })).toHaveCount(0)
  })

  test('PR-003 Скрытая и несуществующая запись дают 404 без экрана запрета', async ({ page }) => {
    await page.goto(`/posts/${SEEDED_POSTS.draft}`)

    await expect(page.getByTestId(TEST_IDS.postNotFound)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Запись не найдена.' })).toBeVisible()
    await expect(page.getByText('Forbidden', { exact: false })).toHaveCount(0)
    await expect(page.getByText('Доступ запрещён', { exact: false })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'К списку записей' })).toBeVisible()

    await page.goto('/posts/99999')

    await expect(page.getByTestId(TEST_IDS.postNotFound)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Запись не найдена.' })).toBeVisible()
    await expect(page.getByText('Forbidden', { exact: false })).toHaveCount(0)

    await page.goto('/posts/not-a-number')

    await expect(page.getByRole('heading', { name: 'Запись не найдена.' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'К списку записей' })).toBeVisible()
  })
})

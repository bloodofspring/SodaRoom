import { expect, type Page } from '@playwright/test'

import { MOCK_LOGIN } from '@/__mocks__/fixtures/mockDb'

import { ROUTES, TEST_IDS } from './selectors'

const LOGIN_HEADING = 'Вход в архив'

type TFlashWindow = typeof globalThis & { wpE2eEditorSeen?: boolean }

/**
The MSW session is a module flag (AC-63). A full reload resets it, so after
login every navigation in these specs is client-side. Each Playwright test gets
a fresh browser context, which re-creates both the mock DB and the session flag.
*/
export const expectLoginPage = async (page: Page): Promise<void> => {
  const heading = page.getByRole('heading', { name: LOGIN_HEADING })

  await expect(heading).toBeVisible()
  await expect(heading).toBeFocused()
}

export const openLoginPage = async (page: Page): Promise<void> => {
  await page.goto(ROUTES.login)
  await expectLoginPage(page)
}

/**
Fills the already-rendered `/login` form. Unlike `login`, this does not reload
the page, so a `returnTo` recorded before the redirect survives.
*/
export const submitLogin = async (
  page: Page,
  expectedPath: string = ROUTES.posts,
): Promise<void> => {
  await expectLoginPage(page)
  await page.getByRole('textbox', { name: 'Логин', exact: true }).fill(MOCK_LOGIN.identifier)
  await page.getByRole('textbox', { name: 'Пароль', exact: true }).fill(MOCK_LOGIN.password)
  await page.getByRole('button', { name: 'Войти', exact: true }).click()

  await expect(page).toHaveURL((url) => url.pathname === expectedPath)
  await expect(page.getByTestId(TEST_IDS.logoutControl)).toBeVisible()
}

export const login = async (page: Page, expectedPath: string = ROUTES.posts): Promise<void> => {
  await openLoginPage(page)
  await submitLogin(page, expectedPath)
}

export const logout = async (page: Page): Promise<void> => {
  await page.getByTestId(TEST_IDS.logoutControl).click()

  await expect(page).toHaveURL((url) => url.pathname === ROUTES.login)
  await expectLoginPage(page)
  await expect(page.getByTestId(TEST_IDS.logoutControl)).toHaveCount(0)
}

export const openPublicPostsPage = async (page: Page): Promise<void> => {
  await page.goto(ROUTES.posts)
  await expect(page.getByTestId(TEST_IDS.postsResults)).toHaveAttribute('aria-busy', 'false')
}

export const openPostFromList = async (page: Page, title: string | RegExp): Promise<void> => {
  await page.getByRole('link', { name: title, exact: typeof title === 'string' }).click()
  await expect(page.getByTestId(TEST_IDS.postDetail)).toBeVisible()
}

export const openNewPostEditor = async (page: Page): Promise<void> => {
  await page.getByRole('link', { name: 'Новая запись', exact: true }).click()

  await expect(page).toHaveURL((url) => url.pathname === ROUTES.newPost)
  await expect(page.getByRole('heading', { name: 'Новая запись', exact: true })).toBeVisible()
}

export const openEditFromDetail = async (page: Page, postId: number): Promise<void> => {
  await page.getByTestId(TEST_IDS.postEdit).click()

  await expect(page).toHaveURL((url) => url.pathname === `/posts/${postId}/edit`)
  await expect(page.getByRole('heading', { name: 'Редактирование записи' })).toBeVisible()
}

export const openRevisionsFromDetail = async (page: Page, postId: number): Promise<void> => {
  await page.getByTestId(TEST_IDS.postRevisions).click()

  await expect(page).toHaveURL((url) => url.pathname === `/posts/${postId}/revisions`)
  await expect(page.getByTestId(TEST_IDS.revisionsResults)).toHaveAttribute('aria-busy', 'false')
}

/**
Records whether any editor field ever mounted. The guard redirect is fast, so a
plain visibility assertion cannot prove the protected UI never flashed.
*/
export const trackEditorFlash = async (page: Page): Promise<void> => {
  await page.addInitScript((editorTestId: string) => {
    const target = globalThis as TFlashWindow

    target.wpE2eEditorSeen = false

    const markIfEditorVisible = () => {
      if (document.querySelector(`[data-testid="${CSS.escape(editorTestId)}"]`) !== null) {
        target.wpE2eEditorSeen = true
      }
    }

    const observer = new MutationObserver(markIfEditorVisible)

    observer.observe(document.documentElement, { childList: true, subtree: true })
    markIfEditorVisible()
  }, TEST_IDS.editorSave)
}

export const expectNoEditorFlash = async (page: Page): Promise<void> => {
  const seen = await page.evaluate(() => (globalThis as TFlashWindow).wpE2eEditorSeen)

  expect(seen).toBe(false)
}

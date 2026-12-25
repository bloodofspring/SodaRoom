import { expect, test } from '@playwright/test'

import {
  expectLoginPage,
  expectNoEditorFlash,
  login,
  logout,
  openLoginPage,
  openPostFromList,
  submitLogin,
  trackEditorFlash,
} from './_shared/auth'
import { PAGE_LOAD_TIMEOUT } from './_shared/constants'
import { ROUTES, SEEDED_POSTS, TEST_IDS } from './_shared/selectors'

test.describe('Авторизация и сессия', () => {
  test.describe.configure({ timeout: PAGE_LOAD_TIMEOUT })

  test('AUTH-001 Успешный вход открывает архив и админ-навигацию', async ({ page }) => {
    await login(page)

    await expect(page).toHaveURL((url) => url.pathname === ROUTES.posts)
    await expect(page.getByRole('heading', { name: 'Архив записей' })).toBeVisible()
    await expect(page.getByTestId(TEST_IDS.logoutControl)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Новая запись', exact: true })).toBeVisible()
  })

  test('AUTH-002 Неверные учётные данные показывают общую ошибку и очищают пароль', async ({
    page,
  }) => {
    await openLoginPage(page)

    const identifier = page.getByRole('textbox', { name: 'Логин', exact: true })
    const password = page.getByRole('textbox', { name: 'Пароль', exact: true })

    await identifier.fill('admin')
    await password.fill('wrong-password')
    await page.getByRole('button', { name: 'Войти', exact: true }).click()

    const invalid = page.getByTestId(TEST_IDS.loginErrorInvalid)

    await expect(invalid).toBeVisible()
    await expect(invalid).toContainText('Не удалось войти. Проверьте логин и пароль.')
    await expect(password).toHaveValue('')
    await expect(identifier).toHaveValue('admin')
    await expect(page).toHaveURL((url) => url.pathname === ROUTES.login)
  })

  test('AUTH-003 Блокировка входа показывает обратный отсчёт и снимается при правке поля', async ({
    page,
  }) => {
    await openLoginPage(page)

    await page.getByRole('textbox', { name: 'Логин', exact: true }).fill('locked')
    await page.getByRole('textbox', { name: 'Пароль', exact: true }).fill('whatever')
    await page.getByRole('button', { name: 'Войти', exact: true }).click()

    const locked = page.getByTestId(TEST_IDS.loginErrorLocked)
    const submit = page.getByTestId(TEST_IDS.loginSubmit)
    const hint = page.getByTestId(`${TEST_IDS.loginErrorLocked}-hint`)

    await expect(locked).toBeVisible()
    await expect(locked).toContainText('Слишком много попыток входа. Повторите попытку позже.')
    await expect(submit).toBeDisabled()
    await expect(hint).toHaveText(/^Повторите через 00:(30|29)$/)
    await expect(hint).toHaveText(/^Повторите через 00:(29|28)$/)

    await page.getByRole('textbox', { name: 'Логин', exact: true }).fill('locked-2')

    await expect(locked).toHaveCount(0)
    await expect(submit).toBeEnabled()
  })

  test('AUTH-004 Гостевая защищённая страница редиректит на вход и возвращает по returnTo', async ({
    page,
  }) => {
    await trackEditorFlash(page)
    await page.goto(ROUTES.newPost)

    await expect(page).toHaveURL((url) => url.pathname === ROUTES.login)
    await expectLoginPage(page)
    await expect(page.getByTestId(TEST_IDS.authHydration)).toHaveCount(0)
    await expectNoEditorFlash(page)

    await submitLogin(page, ROUTES.newPost)

    await expect(page.getByRole('heading', { name: 'Новая запись', exact: true })).toBeVisible()
    await expect(page.getByLabel('Заголовок')).toBeVisible()
  })

  test('AUTH-005 Выход завершает сеанс и снова закрывает защищённый маршрут', async ({ page }) => {
    await login(page)
    await logout(page)

    await expect(page.getByTestId(TEST_IDS.logoutControl)).toHaveCount(0)

    await page.goto(ROUTES.newPost)

    await expect(page).toHaveURL((url) => url.pathname === ROUTES.login)
    await expectLoginPage(page)
    await expect(page.getByTestId(TEST_IDS.loginForm)).toBeVisible()
  })

  test('AUTH-006 Истёкшая сессия показывает уведомление и возвращает на исходную страницу', async ({
    page,
  }) => {
    await login(page)
    await openPostFromList(page, 'Первый пост архива')
    await expect(page.getByText('Версия 3')).toBeVisible()

    const logoutStatus = await page.evaluate(async () => {
      const response = await fetch('/api/v1/auth/logout', { method: 'POST' })

      return response.status
    })

    expect(logoutStatus).toBe(204)

    await page.getByTestId(TEST_IDS.postDelete).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Удалить', exact: true }).click()

    await expect(page).toHaveURL((url) => url.pathname === ROUTES.login)
    await expectLoginPage(page)

    const expiredNotice = page.getByTestId(TEST_IDS.loginNoticeExpired)

    await expect(expiredNotice).toBeVisible()
    await expect(expiredNotice).toContainText('Сеанс работы завершён. Войдите снова.')

    await submitLogin(page, `/posts/${SEEDED_POSTS.published}`)

    await expect(page.getByTestId(TEST_IDS.postDetail)).toBeVisible()
  })
})

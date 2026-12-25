import { fireEvent, screen, within } from '@testing-library/react'

import { RestoreNotice } from '@/ui/pages/PostsPage/components/RestoreNotice'

import { createTestStore, renderWithStore } from '../testUtils'

const noop = () => {}

describe('RestoreNotice', () => {
  it('announces the delete as a status and keeps restore focusable while restoring', () => {
    const store = createTestStore()

    renderWithStore(
      <RestoreNotice
        canPurge
        isRestoring
        isPurging={false}
        title="Первый пост архива"
        onPurge={noop}
        onRestore={noop}
      />,
      store,
    )

    const notice = screen.getByTestId('restore-notice')

    expect(notice).toHaveAttribute('role', 'status')
    expect(notice).toHaveAttribute('aria-live', 'polite')

    const restore = screen.getByTestId('restore-post')

    expect(restore).toHaveAttribute('aria-busy', 'true')
    expect(restore).not.toBeDisabled()
    expect(restore).toHaveTextContent('Восстановление…')
  })

  it('keeps the purge confirmation focusable and aria-busy while purging', async () => {
    const store = createTestStore()

    renderWithStore(
      <RestoreNotice
        canPurge
        isPurging
        isRestoring={false}
        title="Первый пост архива"
        onPurge={noop}
        onRestore={noop}
      />,
      store,
    )

    fireEvent.click(screen.getByTestId('purge-post'))

    const dialog = await screen.findByRole('dialog', { name: 'Удалить запись навсегда?' })
    const confirm = within(dialog).getByRole('button', { name: 'Удалить навсегда' })

    expect(confirm).toHaveAttribute('aria-busy', 'true')
    expect(confirm).not.toBeDisabled()
  })
})

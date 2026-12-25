/* eslint-disable testing-library/no-container, testing-library/no-node-access -- XSS assertions inspect rendered DOM nodes */
import { render, screen } from '@testing-library/react'

import { PostContent } from '@/ui/components/PostContent'

describe('PostContent', () => {
  it('renders sanitized HTML and never injects a script', () => {
    const { container } = render(
      <PostContent content='<p>safe</p><script>alert(1)</script><img src="x" onerror="x()">' />,
    )

    expect(screen.getByText('safe')).toBeInTheDocument()
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('img')?.getAttribute('onerror')).toBeNull()
    expect(container.querySelector('img')).toHaveAttribute('loading', 'lazy')
  })

  it('defaults a missing image alt to an empty string', () => {
    const { container } = render(<PostContent content='<img src="https://example.com/a.png">' />)

    expect(container.querySelector('img')).toHaveAttribute('alt', '')
  })

  it('renders nothing for an empty body', () => {
    const { container } = render(<PostContent content="" />)

    expect(container.firstChild).toBeNull()
  })
})

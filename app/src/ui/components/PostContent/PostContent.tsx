'use client'

import { useMemo } from 'react'

import { sanitizeHtml } from '@/lib/security/sanitizeHtml'

import * as s from './styles'

/**
 * The single component allowed to inject stored HTML. Everything is sanitized
 * first; the component renders nothing for an empty body, so callers own the
 * empty-state copy.
 */
export const PostContent = ({ content }: { content: string }) => {
  const safeHtml = useMemo(() => sanitizeHtml(content), [content])

  // eslint-disable-next-line react/no-danger -- the single sanitized HTML injection point
  return safeHtml === '' ? null : <s.Content dangerouslySetInnerHTML={{ __html: safeHtml }} />
}

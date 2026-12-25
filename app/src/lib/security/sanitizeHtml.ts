import DOMPurify from 'dompurify'

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
  'pre',
  'h2',
  'h3',
  'h4',
  'a',
  'img',
  'hr',
]

const ALLOWED_ATTR = ['href', 'title', 'alt', 'src', 'width', 'height']

// Relative URLs plus http:, https:, mailto: only; `javascript:` and `data:` are rejected.
const ALLOWED_URI_REGEXP = /^(?:(?:https?|mailto):|[^a-z]|[a-z+.-]+(?:[^a-z+.-:]|$))/i

const FORBIDDEN_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'button',
  'svg',
  'math',
]

const hooksState = { isRegistered: false }

const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll(String.fromCodePoint(39), '&#39;')

const stripGutenbergComments = (value: string): string => value.replaceAll(/<!--[\s\S]*?-->/g, '')

const registerHooks = (): void => {
  if (hooksState.isRegistered || !DOMPurify.isSupported) {
    return
  }

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      node.setAttribute('rel', 'noopener noreferrer')
      node.removeAttribute('target')
    }

    if (node.tagName !== 'IMG') {
      return
    }

    const src = node.getAttribute('src')

    if (src?.trim().toLowerCase().startsWith('data:')) {
      node.remove()

      return
    }

    if (!node.hasAttribute('alt')) {
      node.setAttribute('alt', '')
    }

    node.setAttribute('loading', 'lazy')
    node.setAttribute('referrerpolicy', 'no-referrer')
  })

  hooksState.isRegistered = true
}

/**
 * The only HTML sanitizer of the app. Stored content is byte-faithful and
 * untrusted; a failed sanitizer degrades to escaped text, never raw HTML.
 */
export const sanitizeHtml = (content: string): string => {
  if (content === '') {
    return ''
  }

  const withoutComments = stripGutenbergComments(content)

  if (!DOMPurify.isSupported) {
    return escapeHtml(withoutComments)
  }

  registerHooks()

  try {
    return DOMPurify.sanitize(withoutComments, {
      ALLOWED_TAGS,
      ALLOWED_ATTR,
      ALLOWED_URI_REGEXP,
      ALLOW_ARIA_ATTR: false,
      ALLOW_DATA_ATTR: false,
      FORBID_TAGS: FORBIDDEN_TAGS,
      FORBID_ATTR: ['style', 'srcset'],
      KEEP_CONTENT: true,
    })
  } catch {
    return escapeHtml(withoutComments)
  }
}

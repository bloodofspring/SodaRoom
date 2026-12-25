/* eslint-disable no-script-url -- XSS fixtures are inert strings */
import { sanitizeHtml } from '@/lib/security/sanitizeHtml'

describe('sanitizeHtml', () => {
  it('keeps the allowlisted markup', () => {
    const html = '<p>Текст <strong>жирный</strong> и <em>курсив</em></p>'

    expect(sanitizeHtml(html)).toContain('<strong>жирный</strong>')
    expect(sanitizeHtml(html)).toContain('<em>курсив</em>')
  })

  it('strips scripts, event handlers, iframes, svg and styles', () => {
    const html = [
      '<script>alert(1)</script>',
      '<img src="x" onerror="alert(1)">',
      '<iframe src="https://evil.example"></iframe>',
      '<svg onload="alert(1)"><circle /></svg>',
      '<style>body{display:none}</style>',
      '<p onclick="alert(1)">safe</p>',
    ].join('')

    const result = sanitizeHtml(html)

    expect(result).not.toContain('<script')
    expect(result).not.toContain('onerror')
    expect(result).not.toContain('<iframe')
    expect(result).not.toContain('<svg')
    expect(result).not.toContain('<style')
    expect(result).not.toContain('onclick')
    expect(result).toContain('<p>safe</p>')
  })

  it('drops javascript: URLs and srcset, hardens links and images', () => {
    const result = sanitizeHtml(
      '<a href="javascript:alert(1)" target="_blank">link</a>' +
        '<a href="https://example.com">ok</a>' +
        '<img src="https://example.com/a.png" srcset="a.png 1x" alt="a">',
    )

    expect(result).not.toContain('javascript:')
    expect(result).not.toContain('srcset')
    expect(result).not.toContain('target=')
    expect(result).toContain('rel="noopener noreferrer"')
    expect(result).toContain('loading="lazy"')
    expect(result).toContain('referrerpolicy="no-referrer"')
  })

  it('strips data: URLs, forms, inputs, math and srcdoc', () => {
    const result = sanitizeHtml(
      '<img src="data:image/svg+xml,<svg onload=alert(1)>">' +
        '<form><input name="x"></form>' +
        '<math><mi>x</mi></math>' +
        '<p srcdoc="<script>alert(1)</script>">text</p>',
    )

    expect(result).not.toContain('data:')
    expect(result).not.toContain('<form')
    expect(result).not.toContain('<input')
    expect(result).not.toContain('<math')
    expect(result).not.toContain('srcdoc')
    expect(result).toContain('<p>text</p>')
  })

  it('strips Gutenberg block comments', () => {
    const result = sanitizeHtml('<!-- wp:paragraph --><p>text</p><!-- /wp:paragraph -->')

    expect(result).not.toContain('wp:paragraph')
    expect(result).toContain('<p>text</p>')
  })

  it('keeps plain text with newlines readable', () => {
    expect(sanitizeHtml('first\nsecond')).toBe('first\nsecond')
  })

  it('returns an empty string for empty content', () => {
    expect(sanitizeHtml('')).toBe('')
  })
})

import DOMPurify from 'dompurify'
import { marked } from 'marked'

export const renderMarkdown = (source: string) => {
  const html = marked.parse(source, { async: false })
  return DOMPurify.sanitize(typeof html === 'string' ? html : '')
}

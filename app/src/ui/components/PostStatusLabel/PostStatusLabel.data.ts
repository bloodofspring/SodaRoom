import { type TPostStatus } from '@/types'

export const POST_STATUS_LABELS: Record<TPostStatus, string> = {
  published: 'Опубликовано',
  draft: 'Черновик',
  private: 'Приватная',
}

export const POST_STATUS_THEMES: Record<TPostStatus, 'success' | 'warning' | 'utility'> = {
  published: 'success',
  draft: 'warning',
  private: 'utility',
}

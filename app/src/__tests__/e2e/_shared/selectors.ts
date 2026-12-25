import { seedMockPosts } from '@/__mocks__/fixtures/seed'

export const ROUTES = {
  login: '/login',
  posts: '/posts',
  newPost: '/posts/new',
} as const

export const TEST_IDS = {
  authHydration: 'auth-hydration',
  loginForm: 'login-form',
  loginSubmit: 'login-submit',
  loginErrorInvalid: 'login-error-invalid',
  loginErrorLocked: 'login-error-locked',
  loginNoticeExpired: 'login-notice-expired',
  logoutControl: 'logout-control',
  postsResults: 'posts-results',
  postDetail: 'post-detail',
  postNotFound: 'post-not-found',
  postEdit: 'post-edit',
  postRevisions: 'post-revisions',
  postDelete: 'post-delete',
  editorSave: 'editor-save',
  editorCounter: 'editor-counter',
  editorConflict: 'editor-conflict',
  editorConflictReload: 'editor-conflict-reload',
  editorConflictOverwrite: 'editor-conflict-overwrite',
  editorSaved: 'editor-saved',
  restoreNotice: 'restore-notice',
  restorePost: 'restore-post',
  purgePost: 'purge-post',
  revisionsResults: 'revisions-results',
  revisionsResultsStatus: 'revisions-results-status',
  revisionsRestored: 'revisions-restored',
} as const

const seed = seedMockPosts()

const findSeedId = (slug: string): number => {
  const record = seed.find((item) => item.post.slug === slug)

  if (record === undefined) {
    throw new Error(`Missing seeded post "${slug}"`)
  }

  return record.post.id
}

export const SEEDED_POSTS = {
  published: findSeedId('pervyy-post-arkhiva'),
  untitledPublished: findSeedId('zapis-bez-zagolovka'),
  draft: findSeedId('chernovik'),
  private: findSeedId('privatnaya-zapis'),
} as const

// Revision ids come from the first seeded post in `src/__mocks__/fixtures/seed.ts`.
export const SEEDED_REVISIONS = {
  autosave: 103,
  edit: 102,
  import: 101,
} as const

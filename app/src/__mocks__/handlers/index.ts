import { authHandlers } from './auth.handler'
import { postLifecycleHandlers } from './postLifecycle.handler'
import { postsHandlers } from './posts.handler'
import { postsWriteHandlers } from './postsWrite.handler'
import { revisionsHandlers } from './revisions.handler'

export const handlers = [
  ...authHandlers,
  ...postsHandlers,
  ...postsWriteHandlers,
  ...postLifecycleHandlers,
  ...revisionsHandlers,
]

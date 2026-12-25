import { type ReactNode } from 'react'

import { BlogLayout } from '@/ui/layouts/BlogLayout'

const PostsLayout = ({ children }: { children: ReactNode }) => <BlogLayout>{children}</BlogLayout>

export default PostsLayout

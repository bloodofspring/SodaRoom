import { AuthGuard } from '@/ui/components/AuthGuard'
import { PostEditorPage } from '@/ui/pages/PostEditorPage'

const NewPostRoute = () => (
  <AuthGuard>
    <PostEditorPage mode="create" />
  </AuthGuard>
)

export default NewPostRoute

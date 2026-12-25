import { AuthGuard } from '@/ui/components/AuthGuard'
import { PostEditorPage } from '@/ui/pages/PostEditorPage'

const EditPostRoute = () => (
  <AuthGuard>
    <PostEditorPage mode="edit" />
  </AuthGuard>
)

export default EditPostRoute

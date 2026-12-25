import { AuthGuard } from '@/ui/components/AuthGuard'
import { RevisionsPage } from '@/ui/pages/RevisionsPage'

const RevisionsRoute = () => (
  <AuthGuard>
    <RevisionsPage />
  </AuthGuard>
)

export default RevisionsRoute

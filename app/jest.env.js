// Runs before the test framework and before any module reads `@/config`.
// Mock mode keeps the base URL empty so requests stay relative and match the
// relative MSW handlers; the runtime `ERR_CONFIG` guard stays intact.
process.env.NEXT_PUBLIC_IS_API_MOCKING_ENABLED = '1'
process.env.NEXT_PUBLIC_API_BASE_URL = ''

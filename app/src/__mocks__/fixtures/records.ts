import {
  type TPostResponse,
  type TPostStatus,
  type TRevisionResponse,
  type TRevisionSource,
} from '@/types'

export type TMockPostRecord = {
  post: TPostResponse
  excerpt: string
  revisions: TRevisionResponse[]
  nextRevisionId: number
  deleted: boolean
}

export type TMockSeedRevision = {
  id: number
  kind: TRevisionResponse['kind']
  source: TRevisionSource
  content: string
  createdAt: string
}

export type TMockSeedPost = {
  id: number
  title: string
  content: string
  slug: string
  status: TPostStatus
  version: number
  publishedAt: string | null
  createdAt: string
  updatedAt: string
  revisions: TMockSeedRevision[]
}

export const byteLength = (value: string): number => new TextEncoder().encode(value).length

export const stripToExcerpt = (content: string): string => {
  const withoutComments = content.replaceAll(/<!--[\s\S]*?-->/g, ' ')
  // eslint-disable-next-line sonarjs/super-linear-regex -- short mock fixtures
  const withoutTags = withoutComments.replaceAll(/<[^>]*>/g, ' ')

  return withoutTags.replaceAll(/\s+/g, ' ').trim().slice(0, 200)
}

export const nowIso = (): string => new Date().toISOString()

export const slugify = (value: string): string =>
  value
    .toLowerCase()

    .replaceAll(/[^a-z0-9]+/g, '-')
    // eslint-disable-next-line sonarjs/super-linear-regex -- short mock slugs only
    .replaceAll(/^-+|-+$/g, '')

export const createRevision = (
  postId: number,
  title: string,
  seedRevision: TMockSeedRevision,
): TRevisionResponse => ({
  id: seedRevision.id,
  post_id: postId,
  created_at: seedRevision.createdAt,
  kind: seedRevision.kind,
  source: seedRevision.source,
  title,
  size: byteLength(seedRevision.content),
  content: seedRevision.content,
})

export const createRecord = (seed: TMockSeedPost): TMockPostRecord => {
  const post: TPostResponse = {
    id: seed.id,
    title: seed.title,
    content: seed.content,
    slug: seed.slug,
    status: seed.status,
    version: seed.version,
    published_at: seed.publishedAt,
    created_at: seed.createdAt,
    updated_at: seed.updatedAt,
    deleted_at: null,
  }

  return {
    post,
    excerpt: stripToExcerpt(seed.content),
    revisions: seed.revisions.map((revision) => createRevision(seed.id, seed.title, revision)),
    nextRevisionId: seed.revisions.reduce((max, revision) => Math.max(max, revision.id), 0) + 1,
    deleted: false,
  }
}

import { Button, Select, Text, TextArea, TextInput } from '@gravity-ui/uikit'
import { type Ref, type SyntheticEvent } from 'react'

import { formatByteSize } from '@/lib/format/date'
import { type TPostsEditorDraft } from '@/store/slices/Posts'
import { LinkButton } from '@/ui/components/LinkButton'
import { VisuallyHidden } from '@/ui/components/VisuallyHidden'
import { type TPostStatus } from '@/types'

import { POST_EDITOR_COPY, STATUS_OPTIONS } from '../../PostEditorPage.data'
import * as s from '../../styles'

type TEditorFormProps = {
  draft: TPostsEditorDraft
  contentBytes: number
  contentError: string | null
  isContentRequired: boolean
  isCreate: boolean
  isOverLimit: boolean
  isSaving: boolean
  isTitleTooLong: boolean
  slugError: string | null
  contentRef: Ref<HTMLTextAreaElement>
  slugRef: Ref<HTMLInputElement>
  onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void
  onDraftChange: (patch: Partial<TPostsEditorDraft>) => void
  onSlugTouched: () => void
}

export const EditorForm = ({
  contentBytes,
  contentError,
  contentRef,
  draft,
  isContentRequired,
  isCreate,
  isOverLimit,
  isSaving,
  isTitleTooLong,
  slugError,
  slugRef,
  onDraftChange,
  onSlugTouched,
  onSubmit,
}: TEditorFormProps) => {
  const isSaveBlocked = isOverLimit || isTitleTooLong
  const contentMessage = contentError ?? (isOverLimit ? POST_EDITOR_COPY.limitExceeded : null)

  return (
    <s.Form onSubmit={onSubmit}>
      <s.FieldWrapper>
        <TextInput
          data-testid="editor-title"
          errorMessage={isTitleTooLong ? POST_EDITOR_COPY.titleTooLong : undefined}
          label={POST_EDITOR_COPY.titleLabel}
          validationState={isTitleTooLong ? 'invalid' : undefined}
          value={draft.title}
          onUpdate={(value) => {
            onDraftChange({ title: value })
          }}
        />
      </s.FieldWrapper>

      <s.FieldWrapper>
        <Select
          data-testid="editor-status"
          label={POST_EDITOR_COPY.statusLabel}
          options={STATUS_OPTIONS}
          value={[draft.status]}
          width="auto"
          onUpdate={(values) => {
            onDraftChange({ status: (values[0] ?? 'draft') as TPostStatus })
          }}
        />
      </s.FieldWrapper>

      <s.FieldWrapper>
        <TextInput
          controlRef={slugRef}
          data-testid="editor-slug"
          errorMessage={slugError ?? undefined}
          label={POST_EDITOR_COPY.slugLabel}
          validationState={slugError ? 'invalid' : undefined}
          value={draft.slug}
          onUpdate={(value) => {
            onSlugTouched()
            onDraftChange({ slug: value })
          }}
        />
        <Text as="span" color="complementary" variant="caption-2">
          {isCreate ? POST_EDITOR_COPY.slugHintCreate : POST_EDITOR_COPY.slugHintEdit}
        </Text>
      </s.FieldWrapper>

      <s.FieldWrapper>
        <Text as="label" htmlFor="editor-content" variant="subheader-2">
          {POST_EDITOR_COPY.contentLabel}
        </Text>
        <TextArea
          controlProps={{ 'aria-required': isContentRequired }}
          controlRef={contentRef}
          errorMessage={contentMessage ?? undefined}
          id="editor-content"
          minRows={16}
          validationState={contentMessage ? 'invalid' : undefined}
          value={draft.content}
          onUpdate={(value) => {
            onDraftChange({ content: value })
          }}
        />
        <s.Counter>
          <Text
            as="span"
            color={isOverLimit ? 'danger' : 'complementary'}
            data-testid="editor-counter"
            variant="caption-2"
          >
            {POST_EDITOR_COPY.byteCounter(formatByteSize(contentBytes))}
          </Text>
        </s.Counter>
      </s.FieldWrapper>

      <s.Actions>
        <Button
          aria-busy={isSaving}
          aria-describedby={isSaveBlocked ? 'editor-save-reason' : undefined}
          aria-disabled={isSaving}
          data-testid="editor-save"
          disabled={isSaveBlocked}
          type="submit"
          view="action"
        >
          {isSaving ? POST_EDITOR_COPY.saving : POST_EDITOR_COPY.save}
        </Button>
        <LinkButton href="/posts">{POST_EDITOR_COPY.cancel}</LinkButton>
      </s.Actions>
      {isSaveBlocked && (
        <Text as="p" color="danger" id="editor-save-reason" variant="caption-2">
          {POST_EDITOR_COPY.saveBlocked}
        </Text>
      )}
      <VisuallyHidden aria-live="polite">{isSaving ? POST_EDITOR_COPY.saving : ''}</VisuallyHidden>
    </s.Form>
  )
}

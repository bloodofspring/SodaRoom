import { describe, expect, it } from 'vitest'
import { CHAT_STACK_LIMIT, trimChatStack } from './chat-stack.ts'

describe('trimChatStack', () => {
  it('keeps an empty stack empty', () => {
    expect(trimChatStack([])).toEqual([])
  })

  it('keeps a stack at the limit', () => {
    const stack = ['1', '2', '3', '4', '5']
    expect(trimChatStack(stack)).toEqual(stack)
  })

  it('drops the oldest messages past the limit', () => {
    expect(trimChatStack(['1', '2', '3', '4', '5', '6'])).toEqual(['2', '3', '4', '5', '6'])
    expect(CHAT_STACK_LIMIT).toBe(5)
  })
})

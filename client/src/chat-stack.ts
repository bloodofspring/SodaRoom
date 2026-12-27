export const CHAT_STACK_LIMIT = 5

export const trimChatStack = <T>(stack: readonly T[], limit = CHAT_STACK_LIMIT): T[] =>
  stack.length > limit ? stack.slice(stack.length - limit) : [...stack]

/**
 * Gravity `Dialog` does not set `aria-modal` and its `filterDOMProps` drops it,
 * so `A11yDialog` applies this value imperatively on open.
 */
export const MODAL_A11Y_PROPS = { 'aria-modal': 'true' as const }

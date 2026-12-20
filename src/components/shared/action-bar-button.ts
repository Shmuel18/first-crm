/**
 * Shared look of the client-page action row (Kaufman, 2026-12): a bigger icon
 * with a one-word caption under it, instead of a bare 14px icon you had to
 * hover to identify. Every trigger in the row uses these so they stay aligned.
 */
export const ACTION_BUTTON_CLASS =
  'tap-target relative flex h-14 min-w-14 flex-col items-center justify-center gap-1 rounded-lg px-1.5 text-neutral-700 transition hover:bg-white hover:text-brand-gold-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold-text/50 disabled:opacity-50';
export const ACTION_ICON_CLASS = 'size-5';
export const ACTION_LABEL_CLASS = 'whitespace-nowrap text-[11px] font-medium leading-none';

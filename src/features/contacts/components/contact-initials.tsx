import { cn } from '@/lib/utils';

/** Round black badge with a contact's initials (gold letters, the brand pair). */
export function ContactInitials({ name, large = false }: { name: string; large?: boolean }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join('');
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-brand-black font-medium text-brand-gold-light',
        large ? 'size-12 text-base' : 'size-8 text-xs',
      )}
    >
      {initials}
    </span>
  );
}

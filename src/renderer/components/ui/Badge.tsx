import React from 'react';

export type BadgeVariant =
  | 'navy'
  | 'charcoal'
  | 'amber'
  | 'warning'
  | 'emerald'
  | 'success'
  | 'danger'
  | 'cream'
  | 'neutral';

interface BadgeProps {
  variant?: BadgeVariant | undefined;
  tone?: BadgeVariant | undefined;
  children: React.ReactNode;
  className?: string | undefined;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  navy: 'bg-cobalt-wash text-cobalt',
  charcoal: 'bg-ink text-white',
  amber: 'bg-mango-wash text-mango',
  warning: 'bg-mango-wash text-mango',
  emerald: 'bg-limon-wash text-limon',
  success: 'bg-limon-wash text-limon',
  danger: 'bg-chile-wash text-chile',
  cream: 'bg-sunk text-ink-muted',
  neutral: 'bg-sunk text-ink-muted',
};

export function Badge({
  variant,
  tone,
  children,
  className = '',
}: BadgeProps): React.JSX.Element {
  const effective = variant ?? tone ?? 'neutral';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap ${VARIANT_CLASSES[effective]} ${className}`}
    >
      {children}
    </span>
  );
}

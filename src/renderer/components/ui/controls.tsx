import React from 'react';

export type ButtonVariant = 'primary' | 'money' | 'secondary' | 'ghost' | 'danger' | 'quiet';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-cobalt text-white hover:bg-cobalt-strong disabled:bg-line disabled:text-ink-muted',
  money: 'bg-limon text-white hover:bg-limon-strong disabled:bg-line disabled:text-ink-muted',
  secondary:
    'border border-line-strong bg-surface text-ink hover:border-ink-muted hover:bg-hielo disabled:text-ink-faint',
  ghost: 'text-ink-muted hover:bg-sunk hover:text-ink disabled:text-ink-faint',
  danger: 'bg-chile text-white hover:brightness-95 disabled:bg-line disabled:text-ink-muted',
  quiet: 'bg-sunk text-ink hover:bg-line disabled:text-ink-faint',
};

const SIZE: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] gap-1.5 rounded-lg px-2.5 text-[13px]',
  md: 'min-h-[44px] gap-2 rounded-[10px] px-4 text-sm',
  lg: 'min-h-[54px] gap-2.5 rounded-xl px-5 text-base',
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant | undefined;
  size?: ButtonSize | undefined;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...rest
}: ButtonProps): React.JSX.Element {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center font-bold transition-colors disabled:cursor-not-allowed ${SIZE[size]} ${VARIANT[variant]} ${className}`}
      {...rest}
    />
  );
}

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  tone?: 'neutral' | 'danger' | undefined;
}

export function IconButton({
  label,
  tone = 'neutral',
  className = '',
  type = 'button',
  ...rest
}: IconButtonProps): React.JSX.Element {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors ${
        tone === 'danger' ? 'hover:bg-chile-wash hover:text-chile' : 'hover:bg-sunk hover:text-ink'
      } ${className}`}
      {...rest}
    />
  );
}

export function Field({
  label,
  hint,
  children,
  className = '',
}: {
  label: React.ReactNode;
  hint?: React.ReactNode | undefined;
  children: React.ReactNode;
  className?: string | undefined;
}): React.JSX.Element {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[13px] font-bold text-ink-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}

/** Like Field, for a set of buttons: clicking its title must not press the first one. */
export function FieldGroup({
  label,
  hint,
  children,
  className = '',
}: {
  label: string;
  hint?: React.ReactNode | undefined;
  children: React.ReactNode;
  className?: string | undefined;
}): React.JSX.Element {
  return (
    <div role="group" aria-label={label} className={className}>
      <span className="mb-1.5 block text-[13px] font-bold text-ink-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </div>
  );
}

/** A choice among a few things that have names, like fridges or boxes. */
export function ChoiceChip({
  selected,
  className = '',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  selected: boolean;
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 px-3.5 text-sm font-bold transition-colors ${
        selected
          ? 'border-cobalt bg-cobalt-wash text-cobalt'
          : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
      } ${className}`}
      {...rest}
    />
  );
}

/** The manager's PIN, always masked and never offered to the browser's password memory. */
export function PinInput({
  value,
  onChange,
  className = 'max-w-48',
  ...rest
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string;
  onChange: (value: string) => void;
}): React.JSX.Element {
  return (
    <input
      type="password"
      inputMode="numeric"
      autoComplete="off"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`field-control text-lg tracking-[0.35em] ${className}`}
      {...rest}
    />
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: React.ReactNode;
  disabled?: boolean | undefined;
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
  size = 'md',
  className = '',
}: {
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  label: string;
  size?: 'sm' | 'md' | undefined;
  className?: string | undefined;
}): React.JSX.Element {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`inline-flex rounded-[10px] bg-sunk p-1 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={opt.disabled}
            onClick={() => onChange(opt.value)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-[7px] font-bold whitespace-nowrap transition-colors disabled:opacity-40 ${
              size === 'sm' ? 'min-h-[32px] px-2.5 text-[13px]' : 'min-h-[40px] px-3.5 text-sm'
            } ${
              active
                ? 'bg-surface text-cobalt shadow-[0_1px_2px_rgba(16,36,58,0.12)]'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/** A flat section on the surface: hairline border, no floating shadow. */
export function Panel({
  children,
  className = '',
  as: Tag = 'section',
}: {
  children: React.ReactNode;
  className?: string | undefined;
  as?: 'section' | 'div' | 'form' | 'article' | undefined;
}): React.JSX.Element {
  return <Tag className={`rounded-2xl border border-line bg-surface ${className}`}>{children}</Tag>;
}

export function PanelTitle({
  children,
  aside,
  className = '',
}: {
  children: React.ReactNode;
  aside?: React.ReactNode | undefined;
  className?: string | undefined;
}): React.JSX.Element {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 ${className}`}>
      <h2 className="text-base font-extrabold text-ink">{children}</h2>
      {aside}
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode | undefined;
  action?: React.ReactNode | undefined;
}): React.JSX.Element {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <p className="text-base font-bold text-ink">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-ink-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

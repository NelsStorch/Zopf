import type { ButtonHTMLAttributes, ReactNode } from 'react';

export const inputClass =
  'w-full min-h-[40px] rounded-xl border border-stone-300/90 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 shadow-2xs transition-colors focus:border-brand focus:outline-hidden focus:ring-2 focus:ring-brand/15';

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: control passed as child
    <label className="block space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-stone-800">{label}</span>
        {hint && <span className="text-xs text-stone-500">{hint}</span>}
      </div>
      {children}
      {error && <span className="block text-xs font-semibold text-red-600">{error}</span>}
    </label>
  );
}

export type ButtonVariant = 'primary' | 'brand2' | 'secondary' | 'danger' | 'ghost';

const variants: Record<ButtonVariant, string> = {
  primary: 'border border-transparent bg-brand text-on-brand shadow-xs hover:brightness-110 active:scale-[0.98]',
  brand2: 'border border-transparent bg-brand-2 text-on-brand-2 shadow-xs hover:brightness-110 active:scale-[0.98]',
  secondary: 'border border-stone-300/90 bg-white text-stone-800 shadow-2xs hover:border-stone-400 hover:bg-stone-50 active:scale-[0.98]',
  danger: 'border border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100/80 active:scale-[0.98]',
  ghost: 'border border-transparent text-stone-600 hover:bg-stone-100 hover:text-stone-950',
};

export function Button({
  variant = 'secondary',
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100 ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Notice({ kind, children }: { kind: 'error' | 'ok'; children: ReactNode }) {
  const isError = kind === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-xl border p-3.5 text-sm font-medium ${
        isError ? 'border-red-200 bg-red-50 text-red-900' : 'border-emerald-200 bg-emerald-50 text-emerald-950'
      }`}
    >
      <span aria-hidden="true" className="mt-0.5 text-sm font-bold leading-none">
        {isError ? '!' : '✓'}
      </span>
      <div className="flex-1 leading-relaxed">{children}</div>
    </div>
  );
}

const statusBadgeStyles: Record<string, { bg: string; dot: string }> = {
  DRAFT: {
    bg: 'border-stone-200 bg-stone-100 text-stone-700',
    dot: 'bg-stone-400',
  },
  OPEN: {
    bg: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    dot: 'animate-pulse bg-emerald-600',
  },
  CLOSED: {
    bg: 'border-amber-200 bg-amber-50 text-amber-900',
    dot: 'bg-amber-500',
  },
  ARCHIVED: {
    bg: 'border-stone-200 bg-stone-100 text-stone-500',
    dot: 'bg-stone-400',
  },
};

export function StatusBadge({ status, label }: { status: string; label: string }) {
  const style = statusBadgeStyles[status] ?? {
    bg: 'border-stone-200 bg-stone-100 text-stone-700',
    dot: 'bg-stone-400',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.bg}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {label}
    </span>
  );
}

export function DoubleBezelCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`bezel-shell ${className}`}>
      <div className="bezel-core p-5 sm:p-6">{children}</div>
    </div>
  );
}

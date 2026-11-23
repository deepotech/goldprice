import React from 'react';

export type BadgeVariant = 'green' | 'amber' | 'red' | 'blue' | 'gray' | 'gold';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  pulse?: boolean;
  className?: string;
  icon?: React.ReactNode;
}

export function Badge({
  children,
  variant = 'gray',
  pulse = false,
  className = '',
  icon,
}: BadgeProps) {
  const variantStyles: Record<BadgeVariant, string> = {
    green: 'bg-emerald-50 text-emerald-800 border-emerald-200/60',
    amber: 'bg-amber-50 text-amber-900 border-amber-200/70',
    red: 'bg-rose-50 text-rose-800 border-rose-200/60',
    blue: 'bg-sky-50 text-sky-800 border-sky-200/60',
    gray: 'bg-slate-100 text-slate-800 border-slate-200',
    gold: 'bg-gold-100 text-navy-900 border-gold-400/40 font-semibold',
  };

  const dotStyles: Record<BadgeVariant, string> = {
    green: 'bg-emerald-500',
    amber: 'bg-amber-500',
    red: 'bg-rose-500',
    blue: 'bg-sky-500',
    gray: 'bg-slate-400',
    gold: 'bg-gold-500',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${variantStyles[variant]} ${className}`}
    >
      {pulse && (
        <span
          className={`w-2 h-2 rounded-full ${dotStyles[variant]} ${
            pulse ? 'animate-pulse' : ''
          }`}
          aria-hidden="true"
        />
      )}
      {icon && <span aria-hidden="true">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

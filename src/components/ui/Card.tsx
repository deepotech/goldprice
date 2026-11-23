import React from 'react';

export function Card({
  children,
  className = '',
  highlight = false,
}: {
  children: React.ReactNode;
  className?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`bg-white rounded-xl border ${
        highlight
          ? 'border-gold-500 shadow-md ring-1 ring-gold-500/20'
          : 'border-surface-border shadow-sm hover:border-slate-300'
      } transition-colors ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`p-5 border-b border-surface-border ${className}`}>{children}</div>;
}

export function CardTitle({
  children,
  className = '',
  as = 'h2',
}: {
  children: React.ReactNode;
  className?: string;
  as?: 'h1' | 'h2' | 'h3' | 'h4';
}) {
  const Component = as;
  return (
    <Component className={`text-lg font-bold text-navy-900 tracking-tight ${className}`}>
      {children}
    </Component>
  );
}

export function CardDescription({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <p className={`text-xs text-slate-500 mt-1 leading-relaxed ${className}`}>{children}</p>;
}

export function CardContent({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}

export function CardFooter({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`p-4 bg-slate-50 rounded-b-xl border-t border-surface-border ${className}`}>
      {children}
    </div>
  );
}

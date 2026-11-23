import React from 'react';
import { Info, AlertTriangle, AlertCircle, CheckCircle } from 'lucide-react';

export type AlertType = 'info' | 'warning' | 'error' | 'success';

interface AlertProps {
  title?: string;
  children: React.ReactNode;
  type?: AlertType;
  className?: string;
  icon?: boolean;
}

export function Alert({
  title,
  children,
  type = 'info',
  className = '',
  icon = true,
}: AlertProps) {
  const styles: Record<AlertType, { container: string; title: string; text: string; IconComp: React.ComponentType<{ className?: string }> }> = {
    info: {
      container: 'bg-sky-50 border-sky-200 text-sky-900',
      title: 'text-sky-950 font-bold',
      text: 'text-sky-800',
      IconComp: Info,
    },
    warning: {
      container: 'bg-amber-50 border-amber-200 text-amber-900',
      title: 'text-amber-950 font-bold',
      text: 'text-amber-800',
      IconComp: AlertTriangle,
    },
    error: {
      container: 'bg-rose-50 border-rose-200 text-rose-900',
      title: 'text-rose-950 font-bold',
      text: 'text-rose-800',
      IconComp: AlertCircle,
    },
    success: {
      container: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      title: 'text-emerald-950 font-bold',
      text: 'text-emerald-800',
      IconComp: CheckCircle,
    },
  };

  const current = styles[type];
  const IconComponent = current.IconComp;

  return (
    <div
      role="region"
      aria-label={title || 'تنبيه'}
      className={`rounded-lg border p-4 text-xs md:text-sm leading-relaxed flex items-start gap-3 ${current.container} ${className}`}
    >
      {icon && (
        <span className="shrink-0 mt-0.5">
          <IconComponent className="w-5 h-5" />
        </span>
      )}
      <div className="flex-1 space-y-1">
        {title && <h3 className={`text-sm ${current.title}`}>{title}</h3>}
        <div className={current.text}>{children}</div>
      </div>
    </div>
  );
}

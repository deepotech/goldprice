import React from 'react';
import { resolveCurrentEnvironment } from '@/domain/environment/environment-guard';

interface SimulatedDataBadgeProps {
  isSimulated?: boolean;
}

export function SimulatedDataBadge({ isSimulated }: SimulatedDataBadgeProps) {
  const env = resolveCurrentEnvironment();
  const shouldShow = isSimulated !== undefined ? isSimulated : (env !== 'PRODUCTION');

  if (!shouldShow || env === 'PRODUCTION') return null;

  return (
    <div className="bg-amber-500/10 border-b border-amber-500/20 text-amber-800 px-4 py-2 text-xs md:text-sm font-medium text-center flex items-center justify-center gap-2">
      <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
      <span>
        <strong>وضع التطوير المحلي:</strong> البيانات المعروضة حالياً هي بيانات محاكاة تجريبية لأغراض بناء الهيكل البرمجي فقط وليست أسعاراً فعلية.
      </span>
    </div>
  );
}

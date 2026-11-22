'use client';

import React, { useEffect } from 'react';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log error to monitoring in production
    console.error('Unhandled Application Error:', error);
  }, [error]);

  return (
    <div className="w-full min-h-[50vh] flex flex-col items-center justify-center text-center px-4">
      <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center font-bold text-xl mb-4">
        !
      </div>
      <h2 className="text-xl font-bold text-navy-900 mb-2">تعذر تحميل بيانات السوق حالياً</h2>
      <p className="text-sm text-gray-600 max-w-md mb-6">
        حدث خطأ أثناء معالجة بيانات الأسعار. تم تسجيل التنبيه للتحقق الفوري.
      </p>
      <button
        onClick={() => reset()}
        className="px-5 py-2.5 bg-navy-900 hover:bg-navy-800 text-gold-400 font-medium text-sm rounded-lg transition-colors shadow-sm"
      >
        إعادة المحاولة
      </button>
    </div>
  );
}

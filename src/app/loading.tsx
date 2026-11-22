import React from 'react';

export default function Loading() {
  return (
    <div className="w-full min-h-[50vh] flex flex-col items-center justify-center gap-4">
      <div className="w-10 h-10 border-4 border-navy-800 border-t-gold-500 rounded-full animate-spin"></div>
      <p className="text-sm font-medium text-navy-700">جاري تحميل بيانات السوق المحدثة...</p>
    </div>
  );
}

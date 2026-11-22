import React from 'react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="w-full min-h-[50vh] flex flex-col items-center justify-center text-center px-4">
      <span className="text-6xl font-black text-navy-800 mb-2">404</span>
      <h2 className="text-xl font-bold text-navy-900 mb-2">الصفحة المطلوبة غير موجودة</h2>
      <p className="text-sm text-gray-600 max-w-md mb-6">
        عذراً، الرابط الذي تحاول الوصول إليه غير متوفر أو تم نقله.
      </p>
      <Link
        href="/sa"
        className="px-5 py-2.5 bg-navy-900 hover:bg-navy-800 text-gold-400 font-medium text-sm rounded-lg transition-colors shadow-sm"
      >
        العودة لصفحة أسعار السعودية
      </Link>
    </div>
  );
}

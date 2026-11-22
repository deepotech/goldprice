import React from 'react';
import Link from 'next/link';

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-navy-900 border-t border-navy-800 text-gray-400 text-sm mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Column 1: Platform Overview */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-6 h-6 rounded bg-gold-500 text-navy-900 flex items-center justify-center font-bold text-sm">
                ذ
              </span>
              <span className="font-bold text-white text-base">منصة أسعار الذهب</span>
            </div>
            <p className="text-xs text-gray-400 leading-relaxed">
              منصة معلوماتية عربية متخصصة في رصد وتحديث أسعار الذهب والمعادن الثمينة وفق معايير الأسواق المالية العالمية وتطبيقات الصاغة والزكاة والضرائب المحلية.
            </p>
          </div>

          {/* Column 2: Legal & Transparency Links */}
          <div>
            <h3 className="font-semibold text-white text-xs uppercase tracking-wider mb-3">
              الشفافية والموثوقية
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/methodology" className="hover:text-gold-400 transition-colors">
                  منهجية الحساب ومصادر البيانات
                </Link>
              </li>
              <li>
                <Link href="/disclaimer" className="hover:text-gold-400 transition-colors">
                  إخلاء المسؤولية المالية والقانونية
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-gold-400 transition-colors">
                  سياسة الخصوصية
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Regulatory Notice */}
          <div>
            <h3 className="font-semibold text-white text-xs uppercase tracking-wider mb-3">
              تنبيه تنظيمي (ZATCA)
            </h3>
            <p className="text-xs text-gray-400 leading-relaxed">
              تخضع المشغولات الذهبية لضريبة القيمة المضافة 15% في المملكة العربية السعودية، بينما تخضع سبائك الذهب المؤهلة (نقاء $\ge 99\%$) لنسبة الصفر 0% وفق لوائح هيئة الزكاة والضريبة والجمارك.
            </p>
          </div>
        </div>

        <div className="border-t border-navy-800 mt-8 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-500 gap-4">
          <p>© {currentYear} منصة أسعار الذهب. جميع الحقوق محفوظة.</p>
          <p className="text-[11px]">
            الأسعار المعروضة في وضع التطوير بيانات محاكاة تجريبية.
          </p>
        </div>
      </div>
    </footer>
  );
}

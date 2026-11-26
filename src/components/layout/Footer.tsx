import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Scale, Info, BookOpen } from 'lucide-react';

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-navy-900 border-t border-navy-800 text-slate-400 text-sm mt-auto" role="contentinfo">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Column 1: Platform Overview */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-gold-500 text-navy-900 flex items-center justify-center font-bold text-sm">
                ذ
              </span>
              <span className="font-extrabold text-white text-base">منصة أسعار الذهب</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              بوابة معلوماتية سعودية متخصصة ومستقلة تهدف إلى تقديم أسعار الذهب وحاسبات الشراء والبيع والزكاة والضرائب بدقة وشفافية رياضية تامة وفق معايير السوق المالية.
            </p>
            <div className="flex items-center gap-2 text-[11px] text-gold-400 font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>بيانات موثقة وفصل تام للضرائب والمصنعية</span>
            </div>
          </div>

          {/* Column 2: Tools & Services */}
          <div>
            <h3 className="font-bold text-white text-xs uppercase tracking-wider mb-3">
              الأدوات والحاسبات الذكية
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/sa" className="hover:text-gold-400 transition-colors">
                  أسعار الذهب اليوم بالريال السعودي
                </Link>
              </li>
              <li>
                <Link href="/sa/calculators/gold" className="hover:text-gold-400 transition-colors">
                  حاسبة سعر الذهب والمصنعية والضريبة
                </Link>
              </li>
              <li>
                <Link href="/sa/calculators/buy-sell" className="hover:text-gold-400 transition-colors">
                  حاسبة بيع وشراء الذهب (تقدير الفارق)
                </Link>
              </li>
              <li>
                <Link href="/sa/calculators/zakat" className="hover:text-gold-400 transition-colors">
                  حاسبة زكاة الذهب الشرعية (نصاب 85 جم)
                </Link>
              </li>
              <li>
                <Link href="/sa/gold-price-history" className="hover:text-gold-400 transition-colors">
                  سجل وحركة أسعار الذهب التاريخية
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Legal, Policy & Informational */}
          <div>
            <h3 className="font-bold text-white text-xs uppercase tracking-wider mb-3">
              الشفافية والسياسات
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/methodology" className="hover:text-gold-400 transition-colors flex items-center gap-1">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>منهجية الحساب ومصادر البيانات</span>
                </Link>
              </li>
              <li>
                <Link href="/disclaimer" className="hover:text-gold-400 transition-colors flex items-center gap-1">
                  <Scale className="w-3.5 h-3.5" />
                  <span>إخلاء المسؤولية المالية والشرعية</span>
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-gold-400 transition-colors flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>سياسة الخصوصية وحماية البيانات</span>
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-gold-400 transition-colors flex items-center gap-1">
                  <Info className="w-3.5 h-3.5" />
                  <span>عن المنصة ورسالتها</span>
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-gold-400 transition-colors">
                  اتصل بنا والاستفسارات
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Regulatory & Tax Summary */}
          <div className="space-y-2">
            <h3 className="font-bold text-white text-xs uppercase tracking-wider mb-3">
              التنظيم الضريبي (ZATCA)
            </h3>
            <div className="bg-navy-800/70 p-3 rounded-lg border border-navy-700/80 text-[11px] text-slate-300 leading-relaxed space-y-1.5">
              <p>
                <strong>المشغولات الذهبية:</strong> تخضع لضريبة القيمة المضافة 15% على إجمالي القيمة وفق المادة 36 من اللائحة التنفيذية.
              </p>
              <p>
                <strong>السبائك المؤهلة:</strong> تخضع لنسبة الصفر (0%) إذا كان نقاؤها $\ge 99\%$ ومصحوبة بشهادة تداول معتمدة.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="border-t border-navy-800 mt-10 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-3">
          <p>© {currentYear} منصة أسعار الذهب. جميع الحقوق محفوظة للمملكة العربية السعودية.</p>
          <div className="flex flex-col sm:flex-row items-center gap-3 text-[11px] text-slate-400">
            <p>
              الأسعار المعروضة استرشادية مبنية على السعر العالمي الفوري وسعر الصرف اليومي، وقد تختلف عن أسعار محلات التجزئة.
            </p>
            <a
              href="https://www.exchangerate-api.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-gold-400 hover:text-gold-300 underline underline-offset-2 whitespace-nowrap"
            >
              Rates By Exchange Rate API
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

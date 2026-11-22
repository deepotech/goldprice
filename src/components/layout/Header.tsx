import React from 'react';
import Link from 'next/link';
import { COUNTRIES } from '@/config/countries.config';

export function Header() {
  return (
    <header className="sticky top-0 z-40 bg-navy-900 border-b border-navy-800 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Logo & Platform Name */}
        <div className="flex items-center gap-3">
          <Link href="/sa" className="flex items-center gap-2 group">
            <span className="w-8 h-8 rounded-lg bg-gold-500 text-navy-900 flex items-center justify-center font-bold text-lg shadow-sm group-hover:bg-gold-400 transition-colors">
              ذ
            </span>
            <div className="flex flex-col">
              <span className="font-bold text-base md:text-lg leading-tight tracking-tight">
                منصة أسعار الذهب
              </span>
              <span className="text-[10px] text-gray-400 leading-none">
                بوابة البيانات والأسواق المالية العربية
              </span>
            </div>
          </Link>
        </div>

        {/* Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm text-gray-300 font-medium">
          <Link href="/sa" className="hover:text-gold-400 transition-colors">
            الأسعار اليومية
          </Link>
          <Link href="/sa/calculators" className="hover:text-gold-400 transition-colors text-gray-400 cursor-not-allowed">
            الحاسبات <span className="text-[10px] bg-navy-800 text-gold-400 px-1.5 py-0.5 rounded">قريباً</span>
          </Link>
          <Link href="/sa/zakat" className="hover:text-gold-400 transition-colors text-gray-400 cursor-not-allowed">
            زكاة الذهب <span className="text-[10px] bg-navy-800 text-gold-400 px-1.5 py-0.5 rounded">قريباً</span>
          </Link>
          <Link href="/methodology" className="hover:text-gold-400 transition-colors">
            منهجية التسعير
          </Link>
        </nav>

        {/* Active Country Flag Indicator */}
        <div className="flex items-center gap-2 bg-navy-800 px-3 py-1.5 rounded-full border border-navy-700 text-xs">
          <span>{COUNTRIES.SA.display.flagEmoji}</span>
          <span className="font-medium text-gray-200">{COUNTRIES.SA.nameAr}</span>
          <span className="text-gray-400 font-mono">({COUNTRIES.SA.currency.code})</span>
        </div>
      </div>
    </header>
  );
}

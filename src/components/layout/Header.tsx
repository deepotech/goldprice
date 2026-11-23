'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, Calculator, Scale, History, BookOpen, Coins } from 'lucide-react';
import { COUNTRIES } from '@/config/countries.config';

export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  const navLinks = [
    { href: '/sa', label: 'أسعار الذهب', icon: Coins },
    { href: '/sa/calculators/gold', label: 'حاسبة الذهب', icon: Calculator },
    { href: '/sa/calculators/buy-sell', label: 'حاسبة البيع والشراء', icon: Scale },
    { href: '/sa/calculators/zakat', label: 'حاسبة الزكاة', icon: Coins },
    { href: '/sa/gold-price-history', label: 'تاريخ الأسعار', icon: History },
    { href: '/methodology', label: 'منهجية التسعير', icon: BookOpen },
  ];

  const isActive = (href: string) => {
    if (href === '/sa') {
      return pathname === '/sa' || pathname === '/';
    }
    return pathname.startsWith(href);
  };

  return (
    <header className="sticky top-0 z-40 bg-navy-900 border-b border-navy-800 text-white shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Identity */}
        <div className="flex items-center gap-3">
          <Link
            href="/sa"
            className="flex items-center gap-2 group focus:outline-none focus:ring-2 focus:ring-gold-400 rounded-lg p-1"
            aria-label="الصفحة الرئيسية لمنصة أسعار الذهب"
          >
            <span className="w-8 h-8 rounded-lg bg-gold-500 text-navy-900 flex items-center justify-center font-extrabold text-lg shadow-sm group-hover:bg-gold-400 transition-colors">
              ذ
            </span>
            <div className="flex flex-col">
              <span className="font-extrabold text-base md:text-lg leading-tight tracking-tight text-white">
                منصة أسعار الذهب
              </span>
              <span className="text-[10px] text-slate-400 leading-none">
                السوق المالي السعودي
              </span>
            </div>
          </Link>
        </div>

        {/* Desktop Navigation Links */}
        <nav
          className="hidden lg:flex items-center gap-1 xl:gap-2 text-sm text-slate-300 font-medium"
          aria-label="التنقل الرئيسي"
        >
          {navLinks.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                  active
                    ? 'bg-navy-800 text-gold-400 font-bold border border-navy-700'
                    : 'text-slate-300 hover:text-white hover:bg-navy-800/60'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Country Badge & Mobile Menu Button */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 bg-navy-800 px-2.5 py-1.5 rounded-full border border-navy-700 text-xs text-slate-200">
            <span>{COUNTRIES.SA.display.flagEmoji}</span>
            <span className="font-semibold hidden sm:inline">{COUNTRIES.SA.nameAr}</span>
            <span className="text-slate-400 font-mono text-[11px]">(SAR)</span>
          </div>

          {/* Hamburger Button for Mobile */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-lg bg-navy-800 text-slate-300 hover:text-white hover:bg-navy-700 focus:outline-none focus:ring-2 focus:ring-gold-400 transition-colors"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة الرئيسية'}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-navy-900 border-b border-navy-800 px-4 pt-2 pb-6 space-y-1 shadow-xl animate-in slide-in-from-top-2 duration-200">
          <nav className="flex flex-col gap-1" aria-label="تنقل الهاتف">
            {navLinks.map((item) => {
              const active = isActive(item.href);
              const IconComp = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-navy-800 text-gold-400 font-bold border border-navy-700'
                      : 'text-slate-300 hover:bg-navy-800/80 hover:text-white'
                  }`}
                  aria-current={active ? 'page' : undefined}
                >
                  <IconComp className="w-4 h-4 text-gold-500" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}

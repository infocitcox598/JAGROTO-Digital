import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'panel';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return variant === 'panel' ? (
      <span className="text-sm text-[#19C37D] font-medium">অ্যাপ ইনস্টল করা আছে</span>
    ) : null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'panel'
            ? 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#E2BF4E] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-semibold text-[#0B1120] hover:bg-[#E2BF4E] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]'
        }
      >
        <Download className="w-4 h-4" />
        <span>অ্যাপ ইনস্টল</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] px-3 py-2 text-xs font-medium text-white hover:border-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Share className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>হোম স্ক্রিনে যোগ করুন</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-xl border border-[#24354F] bg-[#111C2E] p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-semibold text-white">iPhone / iPad-এ ইনস্টল করুন</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="বন্ধ করুন"
                  className="p-2 text-[#AAB6C5] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-[#AAB6C5] leading-relaxed">
                <li>১. Safari টুলবারে <strong className="text-white">Share</strong> আইকনে ট্যাপ করুন।</li>
                <li>২. নিচে স্ক্রল করে <strong className="text-white">Add to Home Screen</strong> নির্বাচন করুন।</li>
                <li>৩. ডান কোণে <strong className="text-white">Add</strong> চাপুন।</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#D4AF37] py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#E2BF4E] transition-colors cursor-pointer"
              >
                বুঝেছি
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (variant === 'panel') {
    return (
      <span className="text-xs text-[#AAB6C5]">
        Android Chrome বা সমর্থিত ব্রাউজার মেনু থেকে “Install app” নির্বাচন করুন।
      </span>
    );
  }

  return null;
};

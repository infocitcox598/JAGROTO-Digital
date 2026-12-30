import React, { useState } from 'react';
import { Check, Save, Smartphone } from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import type { TransitionType } from '../../types/studio';

export const SettingsPage: React.FC = () => {
  const { preferences, updatePreferences, addActivity } = useStudio();
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updatePreferences(preferences);
    addActivity('studio', 'সেটিংস সংরক্ষিত হয়েছে', 'স্থানীয় ব্রাউজার প্রিফারেন্স আপডেট করা হয়েছে।');
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2400);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-white">সেটিংস</h2>
        <p className="text-sm text-[#AAB6C5] mt-0.5">
          অপারেটর প্রোফাইল, স্টুডিও প্রিফারেন্স এবং PWA ইনস্টলেশন ব্যবস্থাপনা।
        </p>
      </div>

      <form onSubmit={handleSave} className="rounded-xl border border-[#24354F] bg-[#111C2E] p-6 space-y-5">
        <h3 className="text-base font-semibold text-white">অপারেটর ও স্টেশন তথ্য</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs text-[#AAB6C5]">অপারেটরের নাম</label>
            <input
              type="text"
              value={preferences.operatorName}
              onChange={(e) => updatePreferences({ operatorName: e.target.value })}
              className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-[#AAB6C5]">পদবি</label>
            <input
              type="text"
              value={preferences.operatorRole}
              onChange={(e) => updatePreferences({ operatorRole: e.target.value })}
              className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-[#AAB6C5]">স্টেশনের নাম</label>
            <input
              type="text"
              value={preferences.stationName}
              onChange={(e) => updatePreferences({ stationName: e.target.value })}
              className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-[#AAB6C5]">ডিফল্ট সিন ট্রানজিশন</label>
            <select
              value={preferences.autoSwitchTransition}
              onChange={(e) =>
                updatePreferences({ autoSwitchTransition: e.target.value as TransitionType })
              }
              className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
            >
              <option value="cut">Cut</option>
              <option value="fade">Fade</option>
              <option value="dissolve">Cross Dissolve</option>
              <option value="slide-left">Slide Left</option>
              <option value="slide-right">Slide Right</option>
            </select>
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-[#24354F]">
          <label className="flex items-center justify-between gap-4 cursor-pointer py-1">
            <div>
              <div className="text-sm font-medium text-white">লোকাল রেকর্ডিং স্বয়ংক্রিয় সংরক্ষণ</div>
              <div className="text-xs text-[#AAB6C5]">IndexedDB-তে রেকর্ডিং ফাইল রেখে দিন</div>
            </div>
            <input
              type="checkbox"
              checked={preferences.saveRecordingsLocally}
              onChange={(e) => updatePreferences({ saveRecordingsLocally: e.target.checked })}
              className="accent-[#D4AF37] w-4 h-4 shrink-0"
            />
          </label>
          <label className="flex items-center justify-between gap-4 cursor-pointer py-1">
            <div>
              <div className="text-sm font-medium text-white">সম্প্রচার বন্ধের আগে নিশ্চিতকরণ</div>
              <div className="text-xs text-[#AAB6C5]">দুর্ঘটনাবশত লাইভ বা রেকর্ডিং বন্ধ হওয়া রোধ করুন</div>
            </div>
            <input
              type="checkbox"
              checked={preferences.confirmBeforeStop}
              onChange={(e) => updatePreferences({ confirmBeforeStop: e.target.checked })}
              className="accent-[#D4AF37] w-4 h-4 shrink-0"
            />
          </label>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#E2BF4E] cursor-pointer min-h-[44px]"
          >
            {savedNotice ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{savedNotice ? 'সংরক্ষিত হয়েছে' : 'পরিবর্তন সংরক্ষণ'}</span>
          </button>
        </div>
      </form>

      {/* PWA Installation Panel */}
      <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Smartphone className="w-5 h-5 text-[#D4AF37] mt-0.5 shrink-0" />
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-white">অ্যাপ ইনস্টলেশন (PWA)</h3>
            <p className="text-xs sm:text-sm text-[#AAB6C5] leading-relaxed">
              Android Chrome-এ সরাসরি হোম স্ক্রিনে ইনস্টল করুন। অফলাইনে অ্যাপ শেল ও সংরক্ষিত লোকাল গ্রাফিক্স চালু থাকবে। কোনো প্রাইভেট স্ট্রিমিং কী সার্ভিস ওয়ার্কারে ক্যাশ করা হয় না।
            </p>
          </div>
        </div>
        <div className="pt-1">
          <PWAInstallButton variant="panel" />
        </div>
      </div>

      {/* Phase Roadmap Info */}
      <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-6 space-y-3">
        <h3 className="text-base font-semibold text-white">পরবর্তী ধাপের প্রস্তুতি (Phase 02)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#AAB6C5]">
          <div className="space-y-1">
            <div className="font-semibold text-white">ক্লাউড অথ ও সিঙ্ক</div>
            <p>ভবিষ্যতে Firebase Auth ও Firestore যুক্ত করার জন্য স্টোরেজ অ্যাবস্ট্রাকশন প্রস্তুত।</p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-white">MediaMTX / FFmpeg রিলে</div>
            <p>Facebook ও YouTube RTMPS মাল্টি-স্ট্রিমিংয়ের জন্য WebRTC রিলে অ্যাডাপ্টার তৈরি।</p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-white">Android APK প্যাকেজিং</div>
            <p>TWA / Capacitor এর মাধ্যমে সরাসরি Android অ্যাপ হিসেবে প্যাকেজ করার উপযোগী PWA কাঠামো।</p>
          </div>
        </div>
      </div>
    </div>
  );
};

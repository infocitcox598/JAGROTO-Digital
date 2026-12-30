import React, { useState } from 'react';
import {
  Bell,
  Camera,
  Disc,
  FolderOpen,
  LayoutDashboard,
  Layers,
  Menu,
  MoreHorizontal,
  Radio,
  Settings,
  Sliders,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react';
import type { NavPageId } from '../types/studio';
import { useStudio } from '../context/StudioContext';
import { useLiveStreaming } from '../context/LiveStreamingContext';
import { STUDIO_IMAGES } from '../utils/assets';
import { formatDuration, formatRelativeTime } from '../utils/format';
import { BrandWordmark } from '../components/BrandWordmark';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { OfflineIndicator } from '../components/OfflineIndicator';

interface NavItem {
  id: NavPageId;
  label: string;
  labelEn: string;
  icon: React.FC<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'ড্যাশবোর্ড', labelEn: 'Dashboard', icon: LayoutDashboard },
  { id: 'studio', label: 'লাইভ স্টুডিও', labelEn: 'Live Studio', icon: Radio },
  { id: 'camera', label: 'ক্যামেরা', labelEn: 'Camera', icon: Camera },
  { id: 'graphics', label: 'গ্রাফিক্স স্টুডিও', labelEn: 'Graphics', icon: Layers },
  { id: 'media', label: 'মিডিয়া লাইব্রেরি', labelEn: 'Media Library', icon: FolderOpen },
  { id: 'audio', label: 'অডিও মিক্সার', labelEn: 'Audio Mixer', icon: Sliders },
  { id: 'chroma', label: 'ক্রোমা কি', labelEn: 'Chroma Key', icon: Sparkles },
  { id: 'streaming', label: 'স্ট্রিমিং সেটআপ', labelEn: 'Streaming', icon: Wifi },
  { id: 'recording', label: 'রেকর্ডিং', labelEn: 'Recording', icon: Disc },
  { id: 'settings', label: 'সেটিংস', labelEn: 'Settings', icon: Settings },
];

const MOBILE_PRIMARY_IDS: NavPageId[] = ['dashboard', 'studio', 'camera', 'graphics'];

export const StudioLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activePage,
    setActivePage,
    isRecording,
    recordingDurationSec,
    preferences,
    notifications,
    markAllNotificationsRead,
  } = useStudio();
  const { isOnAir, isProgramRecording, programRecordingDurationSec } = useLiveStreaming();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeNav = NAV_ITEMS.find((n) => n.id === activePage) || NAV_ITEMS[0];

  const handleNav = (id: NavPageId) => {
    setActivePage(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-white flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-[#111C2E] border-r border-[#24354F] z-30">
        <div className="h-16 px-5 flex items-center border-b border-[#24354F]">
          <button type="button" onClick={() => handleNav('dashboard')} className="cursor-pointer focus:outline-none">
            <BrandWordmark />
          </button>
        </div>

        <nav aria-label="প্রধান নেভিগেশন" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#1A2940] text-[#D4AF37] border border-[#D4AF37]/30'
                    : 'text-[#AAB6C5] hover:text-white hover:bg-[#1A2940]/60 border border-transparent'
                }`}
              >
                <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-[#D4AF37]' : 'text-[#AAB6C5]'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#24354F]">
          <div className="flex items-center gap-3">
            <img
              src={STUDIO_IMAGES.producerAvatar}
              alt={preferences.operatorName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]/50 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">{preferences.operatorName}</div>
              <div className="text-xs text-[#AAB6C5] truncate">{preferences.operatorRole}</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-[#0B1120]/95 backdrop-blur-md border-b border-[#24354F] px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="মেনু খুলুন"
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#AAB6C5] hover:text-white hover:bg-[#1A2940] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden">
              <BrandWordmark compact />
            </div>
            <div className="hidden lg:flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#AAB6C5] whitespace-nowrap">JAGROTO Digital</span>
              <span aria-hidden="true" className="text-[#334A6E]">/</span>
              <h1 className="font-semibold text-white truncate">{activeNav.label}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Live / Recording Broadcast Status (ON AIR strictly confirmed by backend server or native APK) */}
            <button
              type="button"
              onClick={() => handleNav(isOnAir ? 'streaming' : isProgramRecording || isRecording ? 'recording' : 'studio')}
              className={`inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                isOnAir
                  ? 'bg-[#E31B23] border-[#E31B23] text-white'
                  : 'bg-[#111C2E] border-[#24354F] hover:border-[#D4AF37]/50'
              }`}
            >
              {isOnAir ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  <span className="tracking-wide">ON AIR</span>
                </>
              ) : isProgramRecording || isRecording ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-[#E31B23] animate-pulse" />
                  <span className="text-white font-mono tabular-nums">
                    REC {formatDuration(isProgramRecording ? programRecordingDurationSec : recordingDurationSec)}
                  </span>
                </>
              ) : (
                <span className="text-[#AAB6C5] font-medium">স্ট্যান্ডবাই</span>
              )}
            </button>

            <div className="hidden sm:block">
              <PWAInstallButton variant="header" />
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  if (!notifOpen && unreadCount > 0) markAllNotificationsRead();
                }}
                aria-label="নোটিফিকেশন"
                className="relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#24354F] bg-[#111C2E] text-[#AAB6C5] hover:text-white hover:border-[#D4AF37]/50 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#D4AF37]" />
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] z-50 rounded-xl border border-[#24354F] bg-[#111C2E] shadow-2xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#24354F] flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">নোটিফিকেশন</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        aria-label="বন্ধ করুন"
                        className="text-[#AAB6C5] hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="divide-y divide-[#24354F] max-h-72 overflow-y-auto">
                      {notifications.map((n) => (
                        <div key={n.id} className="p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-white">{n.title}</span>
                            <span className="text-[11px] text-[#AAB6C5] shrink-0">{formatRelativeTime(n.timestamp)}</span>
                          </div>
                          <p className="text-xs text-[#AAB6C5] mt-1 leading-relaxed">{n.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleNav('settings')}
              className="hidden sm:flex items-center gap-2 cursor-pointer"
              aria-label="প্রোফাইল ও সেটিংস"
            >
              <img
                src={STUDIO_IMAGES.producerAvatar}
                alt={preferences.operatorName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[#D4AF37]/50"
              />
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 px-4 py-5 lg:px-7 lg:py-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (compact 58px to stay well under 15% cap with header) */}
      <nav
        aria-label="মোবাইল নেভিগেশন"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#111C2E]/95 backdrop-blur-md border-t border-[#24354F] pb-safe"
      >
        <div className="grid grid-cols-5 h-[58px]">
          {MOBILE_PRIMARY_IDS.map((id) => {
            const item = NAV_ITEMS.find((n) => n.id === id)!;
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNav(id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#D4AF37]' : 'text-[#AAB6C5]'
                }`}
              >
                <Icon className="w-[19px] h-[19px]" />
                <span className="truncate max-w-full px-1">{item.label.split(' ')[0]}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
              !MOBILE_PRIMARY_IDS.includes(activePage) ? 'text-[#D4AF37]' : 'text-[#AAB6C5]'
            }`}
          >
            <MoreHorizontal className="w-[19px] h-[19px]" />
            <span>আরও</span>
          </button>
        </div>
      </nav>

      {/* Mobile Full Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-[#111C2E] border-r border-[#24354F] flex flex-col h-full shadow-2xl">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#24354F]">
              <BrandWordmark compact />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="বন্ধ করুন"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#AAB6C5] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1A2940] text-[#D4AF37] border border-[#D4AF37]/30'
                        : 'text-[#AAB6C5] hover:text-white hover:bg-[#1A2940]/60 border border-transparent'
                    }`}
                  >
                    <Icon className={`w-5 h-5 shrink-0 ${active ? 'text-[#D4AF37]' : 'text-[#AAB6C5]'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="p-4 border-t border-[#24354F] space-y-3">
              <PWAInstallButton variant="panel" />
              <div className="flex items-center gap-3 pt-1">
                <img
                  src={STUDIO_IMAGES.producerAvatar}
                  alt={preferences.operatorName}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]/50 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">{preferences.operatorName}</div>
                  <div className="text-xs text-[#AAB6C5] truncate">{preferences.operatorRole}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
};

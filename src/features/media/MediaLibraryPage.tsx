import React, { useRef, useState } from 'react';
import {
  CheckSquare,
  Film,
  Image as ImageIcon,
  Plus,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import type { MediaAsset, MediaKind } from '../../types/studio';
import { formatBytes } from '../../utils/format';

export const MediaLibraryPage: React.FC = () => {
  const {
    mediaAssets,
    uploadMediaFiles,
    removeMediaAsset,
    togglePlaylistItem,
    addCustomScene,
    setActivePage,
  } = useStudio();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState<'all' | MediaKind | 'playlist'>('all');
  const [uploadKind, setUploadKind] = useState<MediaKind>('image');
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);

  const filtered = mediaAssets.filter((m) => {
    if (filter === 'all') return true;
    if (filter === 'playlist') return !!m.inPlaylist;
    return m.kind === filter;
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    await uploadMediaFiles(e.target.files, uploadKind);
    e.target.value = '';
  };

  const handleAddToScene = (asset: MediaAsset) => {
    if (!asset.url) return;
    addCustomScene(asset.name.slice(0, 24), asset.name.slice(0, 24), asset.url);
    setActivePage('studio');
  };

  const filterButtons: { id: typeof filter; label: string }[] = [
    { id: 'all', label: 'সব' },
    { id: 'image', label: 'ছবি' },
    { id: 'video', label: 'ভিডিও' },
    { id: 'logo', label: 'লোগো' },
    { id: 'background', label: 'ব্যাকগ্রাউন্ড' },
    { id: 'playlist', label: 'প্লেলিস্ট' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">মিডিয়া লাইব্রেরি</h2>
          <p className="text-sm text-[#AAB6C5] mt-0.5">
            ছবি, ভিডিও ও লোগো ব্রাউজারের IndexedDB স্টোরেজে সংরক্ষিত থাকে।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={uploadKind}
            onChange={(e) => setUploadKind(e.target.value as MediaKind)}
            aria-label="মিডিয়ার ধরন"
            className="rounded-lg border border-[#24354F] bg-[#111C2E] px-3 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none min-h-[44px]"
          >
            <option value="image">ছবি</option>
            <option value="video">ভিডিও</option>
            <option value="logo">লোগো</option>
            <option value="background">ব্যাকগ্রাউন্ড</option>
          </select>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={uploadKind === 'video' ? 'video/*' : 'image/*'}
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#E2BF4E] cursor-pointer min-h-[44px] whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            <span>আপলোড করুন</span>
          </button>
        </div>
      </div>

      {/* Interactive Filter Segmented Bar */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#111C2E] border border-[#24354F] w-fit">
        {filterButtons.map((btn) => (
          <button
            key={btn.id}
            type="button"
            onClick={() => setFilter(btn.id)}
            className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              filter === btn.id
                ? 'bg-[#1A2940] text-[#D4AF37]'
                : 'text-[#AAB6C5] hover:text-white'
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-12 text-center space-y-3">
          <ImageIcon className="w-10 h-10 text-[#AAB6C5]/50 mx-auto" />
          <div className="text-sm font-medium text-white">এই বিভাগে কোনো মিডিয়া নেই</div>
          <p className="text-xs text-[#AAB6C5]">নতুন ছবি, ভিডিও বা লোগো আপলোড করতে উপরের বাটনে চাপুন।</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((asset) => {
            const isVideo = asset.kind === 'video' || asset.mimeType.startsWith('video/');
            return (
              <div
                key={asset.id}
                className="rounded-xl border border-[#24354F] bg-[#111C2E] overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setPreviewAsset(asset)}
                  className="relative aspect-video bg-[#070B14] overflow-hidden cursor-pointer group w-full"
                >
                  {isVideo && asset.url ? (
                    <video src={asset.url} muted className="h-full w-full object-cover" />
                  ) : asset.url ? (
                    <img
                      src={asset.url}
                      alt={asset.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-[#AAB6C5]">
                      {isVideo ? <Film className="w-8 h-8" /> : <ImageIcon className="w-8 h-8" />}
                    </div>
                  )}
                </button>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-white truncate" title={asset.name}>
                      {asset.name}
                    </div>
                    <div className="text-xs text-[#AAB6C5] font-mono tabular-nums mt-0.5">
                      {asset.kind} · {formatBytes(asset.size)}
                      {asset.builtIn ? ' · স্টুডিও সেট' : ''}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#24354F]">
                    <button
                      type="button"
                      onClick={() => handleAddToScene(asset)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#D4AF37] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>সিনে যোগ</span>
                    </button>

                    <div className="flex items-center gap-1">
                      {!asset.builtIn && (
                        <>
                          <button
                            type="button"
                            onClick={() => void togglePlaylistItem(asset.id)}
                            title="প্লেলিস্টে যোগ বা সরান"
                            className={`p-1.5 rounded-md cursor-pointer ${
                              asset.inPlaylist ? 'text-[#19C37D]' : 'text-[#AAB6C5] hover:text-white'
                            }`}
                          >
                            {asset.inPlaylist ? (
                              <CheckSquare className="w-4 h-4" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeMediaAsset(asset.id)}
                            aria-label="মুছে ফেলুন"
                            className="p-1.5 rounded-md text-[#AAB6C5] hover:text-[#E31B23] hover:bg-[#E31B23]/10 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Media Preview Modal */}
      {previewAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl rounded-xl border border-[#24354F] bg-[#111C2E] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#24354F] flex items-center justify-between gap-3">
              <div className="text-sm font-semibold text-white truncate">{previewAsset.name}</div>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                aria-label="বন্ধ করুন"
                className="p-1.5 text-[#AAB6C5] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#070B14] aspect-video flex items-center justify-center">
              {previewAsset.kind === 'video' || previewAsset.mimeType.startsWith('video/') ? (
                <video src={previewAsset.url} controls autoPlay className="h-full w-full object-contain" />
              ) : (
                <img
                  src={previewAsset.url}
                  alt={previewAsset.name}
                  className="h-full w-full object-contain"
                />
              )}
            </div>
            <div className="px-4 py-3 border-t border-[#24354F] flex items-center justify-between gap-3">
              <span className="text-xs text-[#AAB6C5] font-mono tabular-nums">
                {previewAsset.mimeType} · {formatBytes(previewAsset.size)}
              </span>
              <button
                type="button"
                onClick={() => {
                  handleAddToScene(previewAsset);
                  setPreviewAsset(null);
                }}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0B1120] hover:bg-[#E2BF4E] cursor-pointer"
              >
                নতুন সিন হিসেবে যোগ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

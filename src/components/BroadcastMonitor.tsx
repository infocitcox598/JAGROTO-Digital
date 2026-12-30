import React, { useEffect, useRef, useState } from 'react';
import { CameraOff, Radio } from 'lucide-react';
import type {
  AnchorPreset,
  ClockToken,
  GraphicBoxStyle,
  GraphicPosition,
  GraphicsConfig,
  SceneItem,
} from '../types/studio';
import { useStudioClock } from '../hooks/useStudioClock';
import {
  formatStudioDate,
  formatStudioDay,
  formatStudioTime,
  hexToRgba,
} from '../utils/dhakaTime';

export type DraggableElementId =
  | 'logo'
  | 'date'
  | 'time'
  | 'day'
  | 'clockCombo'
  | 'lowerThird'
  | 'breaking'
  | 'headline'
  | 'customText';

interface BroadcastMonitorProps {
  scene: SceneItem;
  graphics: GraphicsConfig;
  mediaStream: MediaStream | null;
  mirrorCamera?: boolean;
  isLive?: boolean;
  isRecording?: boolean;
  label?: 'PREVIEW' | 'PROGRAM';
  compact?: boolean;
  overrideMediaUrl?: string;
  overrideMediaIsVideo?: boolean;
  showGraphicsOverride?: boolean;
  draggable?: boolean;
  selectedElement?: DraggableElementId | null;
  onSelectElement?: (id: DraggableElementId | null) => void;
  onPositionChange?: (id: DraggableElementId, pos: GraphicPosition) => void;
  showSafeMargins?: boolean;
  className?: string;
}

function getPositionStyle(
  pos: GraphicPosition,
  bottomClearancePx = 0
): React.CSSProperties {
  const safePad = '3%';
  const bottomOffset = bottomClearancePx > 0 ? `calc(3% + ${bottomClearancePx}px)` : safePad;

  if (pos.anchor === 'custom') {
    return {
      left: `${Math.max(2, Math.min(98, pos.x))}%`,
      top: `${Math.max(2, Math.min(98, pos.y))}%`,
      transform: 'translate(-50%, -50%)',
    };
  }

  const map: Record<Exclude<AnchorPreset, 'custom'>, React.CSSProperties> = {
    'top-left': { top: safePad, left: safePad },
    'top-center': { top: safePad, left: '50%', transform: 'translateX(-50%)' },
    'top-right': { top: safePad, right: safePad },
    'bottom-left': { bottom: bottomOffset, left: safePad },
    'bottom-center': { bottom: bottomOffset, left: '50%', transform: 'translateX(-50%)' },
    'bottom-right': { bottom: bottomOffset, right: safePad },
  };
  return map[pos.anchor];
}

function buildBoxCss(box: Pick<GraphicBoxStyle, 'fontSize' | 'textColor' | 'bgColor' | 'bgOpacity' | 'align' | 'borderWidth' | 'borderColor' | 'paddingX' | 'paddingY'>, compact: boolean): React.CSSProperties {
  const scale = compact ? 0.72 : 1;
  return {
    fontSize: `${Math.max(9, Math.round(box.fontSize * scale))}px`,
    color: box.textColor,
    backgroundColor: hexToRgba(box.bgColor, box.bgOpacity),
    textAlign: box.align,
    border: box.borderWidth > 0 ? `${box.borderWidth}px solid ${box.borderColor}` : 'none',
    padding: `${Math.round(box.paddingY * scale)}px ${Math.round(box.paddingX * scale)}px`,
  };
}

/**
 * Isolated ticking clock overlay component so 1-second updates never trigger
 * unnecessary re-renders of video feeds, images, or tickers.
 */
const DhakaClockOverlays: React.FC<{
  graphics: GraphicsConfig;
  compact: boolean;
  tickerClearance: number;
  draggable: boolean;
  selectedElement?: DraggableElementId | null;
  onStartDrag: (id: DraggableElementId, e: React.PointerEvent) => void;
}> = React.memo(({ graphics, compact, tickerClearance, draggable, selectedElement, onStartDrag }) => {
  const now = useStudioClock(1000);
  const vis = graphics.visibility;
  const anyClockVisible = vis.date || vis.time || vis.dayName;

  if (!anyClockVisible) return null;

  const dateText = formatStudioDate(now, graphics.date);
  const timeText = formatStudioTime(now, graphics.time);
  const dayText = formatStudioDay(now, graphics.day);

  const tokenText: Record<ClockToken, string> = {
    day: dayText,
    date: dateText,
    time: timeText,
  };
  const tokenVisible: Record<ClockToken, boolean> = {
    day: vis.dayName,
    date: vis.date,
    time: vis.time,
  };

  if (graphics.clockCombo.mode === 'combined') {
    const activeParts = graphics.clockCombo.order
      .filter((tok) => tokenVisible[tok])
      .map((tok) => tokenText[tok]);

    if (activeParts.length === 0) return null;

    const isSelected = draggable && selectedElement === 'clockCombo';
    return (
      <div
        onPointerDown={(e) => onStartDrag('clockCombo', e)}
        style={{
          ...getPositionStyle(graphics.clockCombo.position, tickerClearance),
          ...buildBoxCss(graphics.clockCombo, compact),
        }}
        className={`absolute z-20 rounded backdrop-blur-sm whitespace-nowrap transition-opacity duration-200 tabular-nums font-medium ${
          draggable ? 'pointer-events-auto cursor-move touch-none' : 'pointer-events-none'
        } ${isSelected ? 'ring-2 ring-[#D4AF37]' : ''}`}
      >
        {activeParts.join(graphics.clockCombo.separator || ' | ')}
      </div>
    );
  }

  // Independent Date / Time / Day overlays
  return (
    <>
      {vis.dayName && (
        <div
          onPointerDown={(e) => onStartDrag('day', e)}
          style={{
            ...getPositionStyle(graphics.day.position, tickerClearance),
            ...buildBoxCss(graphics.day, compact),
          }}
          className={`absolute z-20 rounded backdrop-blur-sm whitespace-nowrap transition-opacity duration-200 font-medium ${
            draggable ? 'pointer-events-auto cursor-move touch-none' : 'pointer-events-none'
          } ${draggable && selectedElement === 'day' ? 'ring-2 ring-[#D4AF37]' : ''}`}
        >
          {dayText}
        </div>
      )}
      {vis.date && (
        <div
          onPointerDown={(e) => onStartDrag('date', e)}
          style={{
            ...getPositionStyle(graphics.date.position, tickerClearance),
            ...buildBoxCss(graphics.date, compact),
          }}
          className={`absolute z-20 rounded backdrop-blur-sm whitespace-nowrap transition-opacity duration-200 font-medium ${
            draggable ? 'pointer-events-auto cursor-move touch-none' : 'pointer-events-none'
          } ${draggable && selectedElement === 'date' ? 'ring-2 ring-[#D4AF37]' : ''}`}
        >
          {dateText}
        </div>
      )}
      {vis.time && (
        <div
          onPointerDown={(e) => onStartDrag('time', e)}
          style={{
            ...getPositionStyle(graphics.time.position, tickerClearance),
            ...buildBoxCss(graphics.time, compact),
          }}
          className={`absolute z-20 rounded backdrop-blur-sm whitespace-nowrap transition-opacity duration-200 tabular-nums font-semibold ${
            draggable ? 'pointer-events-auto cursor-move touch-none' : 'pointer-events-none'
          } ${draggable && selectedElement === 'time' ? 'ring-2 ring-[#D4AF37]' : ''}`}
        >
          {timeText}
        </div>
      )}
    </>
  );
});

DhakaClockOverlays.displayName = 'DhakaClockOverlays';

export const BroadcastMonitor: React.FC<BroadcastMonitorProps> = ({
  scene,
  graphics,
  mediaStream,
  mirrorCamera = false,
  isRecording = false,
  label,
  compact = false,
  overrideMediaUrl,
  overrideMediaIsVideo = false,
  showGraphicsOverride,
  draggable = false,
  selectedElement = null,
  onSelectElement,
  onPositionChange,
  showSafeMargins = false,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [draggingId, setDraggingId] = useState<DraggableElementId | null>(null);

  const showGraphics = showGraphicsOverride ?? scene.showGraphics;
  const vis = graphics.visibility;

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (scene.showCamera && mediaStream && !overrideMediaUrl) {
      el.srcObject = mediaStream;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [mediaStream, scene.showCamera, overrideMediaUrl]);

  const handleStartDrag = (id: DraggableElementId, e: React.PointerEvent) => {
    if (!draggable || !onPositionChange) return;
    e.stopPropagation();
    e.preventDefault();
    onSelectElement?.(id);
    setDraggingId(id);
  };

  useEffect(() => {
    if (!draggingId || !onPositionChange) return;

    const handleMove = (e: PointerEvent) => {
      const box = containerRef.current?.getBoundingClientRect();
      if (!box || box.width === 0 || box.height === 0) return;
      const rawX = ((e.clientX - box.left) / box.width) * 100;
      const rawY = ((e.clientY - box.top) / box.height) * 100;
      const x = Math.round(Math.max(4, Math.min(96, rawX)) * 10) / 10;
      const y = Math.round(Math.max(4, Math.min(94, rawY)) * 10) / 10;
      onPositionChange(draggingId, { anchor: 'custom', x, y });
    };

    const handleUp = () => setDraggingId(null);

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [draggingId, onPositionChange]);

  const animClass =
    graphics.animation === 'fade'
      ? 'anim-fade'
      : graphics.animation === 'slide-left'
        ? 'anim-slide-left'
        : graphics.animation === 'slide-up'
          ? 'anim-slide-up'
          : '';

  const tickerClearance = showGraphics && vis.newsTicker ? (compact ? 24 : graphics.tickerHeight) : 0;
  const bgUrl = overrideMediaUrl || scene.backgroundUrl;
  const hasActiveCamera = Boolean(scene.showCamera && mediaStream && !overrideMediaUrl);

  const tickerCombinedText =
    graphics.tickerMessages.length > 0
      ? graphics.tickerMessages.map((m) => m.text).filter(Boolean).join('   •   ')
      : graphics.tickerText;

  const hasLowerThirdContent =
    (vis.presenterName && graphics.presenterName.trim()) ||
    (vis.presenterDesignation && graphics.designation.trim()) ||
    (vis.locationTag && graphics.location.trim()) ||
    graphics.subtitle.trim();

  const lowerThirdTemplateClasses: Record<GraphicsConfig['lowerThirdTemplate'], string> = {
    'classic-bar': 'rounded-sm border border-white/15',
    'gold-editorial': 'rounded-md border border-[#D4AF37]/45 shadow-lg',
    'breaking-slate': 'rounded-none border border-[#E31B23]/70 shadow-lg',
    'minimal-glass': 'rounded-lg border border-white/15 backdrop-blur-md',
  };

  const bannerClearance =
    tickerClearance + (vis.breakingBanner || vis.headlineBar ? (compact ? 28 : 44) : 0);

  return (
    <div
      ref={containerRef}
      onClick={() => draggable && onSelectElement?.(null)}
      className={`relative aspect-video w-full overflow-hidden rounded-lg border border-[#24354F] bg-[#070B14] select-none ${className}`}
      style={{ fontFamily: `"${graphics.fontFamily}", "Hind Siliguri", sans-serif` }}
    >
      {/* Background visual layer */}
      {overrideMediaIsVideo && bgUrl ? (
        <video
          src={bgUrl}
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <img
          src={bgUrl}
          alt={scene.name}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
        />
      )}

      {/* Subtle studio scrim */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />

      {/* Live camera feed */}
      {hasActiveCamera && (
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className={`absolute inset-0 h-full w-full object-cover ${mirrorCamera ? '-scale-x-100' : ''}`}
        />
      )}

      {scene.showCamera && !mediaStream && !compact && !overrideMediaUrl && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="flex items-center gap-2 rounded-lg bg-[#0B1120]/75 px-3 py-1.5 text-xs text-[#AAB6C5] border border-[#24354F] backdrop-blur-sm">
            <CameraOff className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>ক্যামেরা বন্ধ — স্টুডিও ব্যাকড্রপ</span>
          </div>
        </div>
      )}

      {/* Optional Safe Broadcast Margin Guides (5% Action / 10% Title) */}
      {showSafeMargins && (
        <div className="pointer-events-none absolute inset-0 z-30">
          <div className="absolute inset-[5%] border border-dashed border-[#D4AF37]/45" />
          <div className="absolute inset-[10%] border border-dotted border-white/30" />
        </div>
      )}

      {/* Monitor Label / REC Badge */}
      {(label || isRecording) && (
        <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2">
          {label && (
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-mono font-semibold tracking-wider ${
                label === 'PROGRAM'
                  ? 'bg-[#E31B23] text-white'
                  : 'bg-[#111C2E]/90 text-[#D4AF37] border border-[#D4AF37]/40'
              }`}
            >
              {label}
            </span>
          )}
          {isRecording && (
            <span className="inline-flex items-center gap-1 rounded bg-[#E31B23] px-2 py-0.5 text-[10px] font-mono font-semibold text-white">
              <Radio className="w-3 h-3" />
              REC
            </span>
          )}
        </div>
      )}

      {/* LAYERED GRAPHICS COMPOSITOR */}
      {showGraphics && (
        <>
          {/* 1. Channel Logo */}
          {vis.channelLogo && (
            <div
              onPointerDown={(e) => handleStartDrag('logo', e)}
              style={getPositionStyle(graphics.logoPosition, tickerClearance)}
              className={`absolute z-20 flex items-center gap-2 rounded bg-[#0B1120]/85 px-2.5 py-1.5 border border-[#D4AF37]/50 backdrop-blur-sm transition-opacity duration-200 ${
                draggable ? 'pointer-events-auto cursor-move touch-none' : 'pointer-events-none'
              } ${draggable && selectedElement === 'logo' ? 'ring-2 ring-[#D4AF37]' : ''}`}
            >
              {graphics.logoUrl ? (
                <img
                  src={graphics.logoUrl}
                  alt="Station logo"
                  className="h-5 w-auto max-w-[72px] object-contain"
                />
              ) : (
                <span className="h-2 w-2 rounded-full bg-[#E31B23] shrink-0" />
              )}
              <span
                className="font-bold tracking-tight text-white whitespace-nowrap"
                style={{ fontSize: `${compact ? 10 : graphics.logoSize}px` }}
              >
                {graphics.logoText || 'JAGROTO Digital'}
              </span>
            </div>
          )}

          {/* 2, 3, 4. Date, Time & Day (Asia/Dhaka live ticking) */}
          <DhakaClockOverlays
            graphics={graphics}
            compact={compact}
            tickerClearance={tickerClearance}
            draggable={draggable}
            selectedElement={selectedElement}
            onStartDrag={handleStartDrag}
          />

          {/* 5. Custom Text Overlay */}
          {vis.customText && graphics.customText.trim() && (
            <div
              onPointerDown={(e) => handleStartDrag('customText', e)}
              style={{
                ...getPositionStyle(graphics.customBox.position, tickerClearance),
                ...buildBoxCss(graphics.customBox, compact),
              }}
              className={`absolute z-20 rounded backdrop-blur-sm whitespace-nowrap font-semibold transition-opacity duration-200 ${
                draggable ? 'pointer-events-auto cursor-move touch-none' : 'pointer-events-none'
              } ${draggable && selectedElement === 'customText' ? 'ring-2 ring-[#D4AF37]' : ''}`}
            >
              {graphics.customText}
            </div>
          )}

          {/* 6. Breaking News Banner */}
          {vis.breakingBanner && (
            <div
              onPointerDown={(e) => handleStartDrag('breaking', e)}
              style={{
                ...getPositionStyle(graphics.breakingPosition, tickerClearance),
                width: '92%',
                maxWidth: '92%',
              }}
              className={`absolute z-20 ${animClass} ${
                draggable ? 'pointer-events-auto cursor-move touch-none' : 'pointer-events-none'
              } ${draggable && selectedElement === 'breaking' ? 'ring-2 ring-[#D4AF37] rounded' : ''}`}
            >
              <div className="flex items-stretch overflow-hidden rounded border border-[#E31B23]/80 shadow-lg">
                <div className="flex items-center bg-[#E31B23] px-3 py-1.5 text-white font-bold text-[10px] sm:text-xs whitespace-nowrap shrink-0">
                  {graphics.breakingLabel || 'ব্রেকিং নিউজ'}
                </div>
                <div
                  className="flex-1 flex items-center px-3 py-1.5 font-semibold text-[10px] sm:text-sm truncate"
                  style={{
                    backgroundColor: hexToRgba(graphics.bgColor, 94),
                    color: graphics.textColor,
                  }}
                >
                  {graphics.breakingText}
                </div>
              </div>
            </div>
          )}

          {/* 7. Headline Bar */}
          {vis.headlineBar && (
            <div
              onPointerDown={(e) => handleStartDrag('headline', e)}
              style={{
                ...getPositionStyle(
                  graphics.headlinePosition,
                  tickerClearance + (vis.breakingBanner ? (compact ? 26 : 42) : 0)
                ),
                width: '92%',
                maxWidth: '92%',
              }}
              className={`absolute z-15 ${animClass} ${
                draggable ? 'pointer-events-auto cursor-move touch-none' : 'pointer-events-none'
              } ${draggable && selectedElement === 'headline' ? 'ring-2 ring-[#D4AF37] rounded' : ''}`}
            >
              <div
                className="rounded px-3.5 py-2 border border-white/15 shadow-lg backdrop-blur-sm"
                style={{
                  backgroundColor: hexToRgba(graphics.bgColor, 90),
                  color: graphics.textColor,
                }}
              >
                <div
                  className="font-semibold truncate"
                  style={{ fontSize: `${compact ? 10 : graphics.fontSize}px` }}
                >
                  {graphics.headlineText}
                </div>
              </div>
            </div>
          )}

          {/* 8, 9, 10, 11. Lower Third (with independent Presenter Name / Designation / Location toggles) */}
          {vis.lowerThird && hasLowerThirdContent && (
            <div
              onPointerDown={(e) => handleStartDrag('lowerThird', e)}
              style={{
                ...getPositionStyle(graphics.lowerThirdPosition, bannerClearance),
                maxWidth: '82%',
              }}
              className={`absolute z-20 ${animClass} ${
                draggable ? 'pointer-events-auto cursor-move touch-none' : 'pointer-events-none'
              } ${draggable && selectedElement === 'lowerThird' ? 'ring-2 ring-[#D4AF37] rounded-md' : ''}`}
            >
              <div
                className={`overflow-hidden ${lowerThirdTemplateClasses[graphics.lowerThirdTemplate]}`}
                style={{
                  backgroundColor:
                    graphics.lowerThirdTemplate === 'minimal-glass'
                      ? hexToRgba(graphics.bgColor, 65)
                      : hexToRgba(graphics.bgColor, 92),
                }}
              >
                <div
                  className="h-0.5 w-full"
                  style={{
                    backgroundColor:
                      graphics.lowerThirdTemplate === 'breaking-slate'
                        ? '#E31B23'
                        : graphics.accentColor,
                  }}
                />
                <div className={compact ? 'px-2.5 py-1.5' : 'px-4 py-2.5'}>
                  {vis.presenterName && graphics.presenterName.trim() && (
                    <div
                      className="font-bold leading-snug truncate"
                      style={{
                        color: graphics.textColor,
                        fontSize: `${compact ? 11 : Math.max(14, graphics.fontSize + 2)}px`,
                      }}
                    >
                      {graphics.presenterName}
                    </div>
                  )}

                  {((vis.presenterDesignation && graphics.designation.trim()) ||
                    (vis.locationTag && graphics.location.trim())) && (
                    <div className={`${compact ? 'text-[9px]' : 'text-xs'} flex items-center gap-1.5 truncate mt-0.5`}>
                      {vis.presenterDesignation && graphics.designation.trim() && (
                        <span style={{ color: graphics.accentColor }}>{graphics.designation}</span>
                      )}
                      {vis.presenterDesignation &&
                        graphics.designation.trim() &&
                        vis.locationTag &&
                        graphics.location.trim() && (
                          <span aria-hidden="true" className="text-[#AAB6C5]">·</span>
                        )}
                      {vis.locationTag && graphics.location.trim() && (
                        <span className="text-[#AAB6C5]">{graphics.location}</span>
                      )}
                    </div>
                  )}

                  {!compact && graphics.subtitle.trim() && graphics.lowerThirdTemplate !== 'classic-bar' && (
                    <div className="text-[11px] text-[#AAB6C5]/90 truncate mt-0.5">
                      {graphics.subtitle}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Standalone Location Tag when Lower Third container is OFF */}
          {!vis.lowerThird && vis.locationTag && graphics.location.trim() && (
            <div
              style={{
                bottom: `calc(3% + ${bannerClearance}px)`,
                left: '3%',
              }}
              className="pointer-events-none absolute z-20 rounded bg-[#0B1120]/85 border border-[#D4AF37]/40 px-2.5 py-1 text-xs text-white backdrop-blur-sm"
            >
              {graphics.location}
            </div>
          )}

          {/* 12. Enhanced Scrolling News Ticker */}
          {vis.newsTicker && tickerCombinedText.trim() && (
            <div
              className="pointer-events-none absolute bottom-0 left-0 right-0 z-25 flex items-stretch overflow-hidden border-t border-white/15"
              style={{
                height: `${compact ? 24 : graphics.tickerHeight}px`,
                backgroundColor: hexToRgba(graphics.tickerBgColor, 95),
              }}
            >
              <div
                className="flex items-center px-2.5 sm:px-3.5 text-[10px] sm:text-xs font-bold text-[#0B1120] whitespace-nowrap shrink-0 z-10"
                style={{ backgroundColor: graphics.tickerAccentColor }}
              >
                {graphics.tickerLabel || 'শিরোনাম'}
              </div>
              <div className="relative flex-1 overflow-hidden flex items-center">
                <span
                  className={`${
                    graphics.tickerDirection === 'ltr' ? 'ticker-scroll-ltr' : 'ticker-scroll-rtl'
                  } ${graphics.tickerPaused ? 'ticker-paused' : ''} font-medium`}
                  style={{
                    color: graphics.tickerTextColor,
                    fontSize: `${compact ? 10 : graphics.tickerFontSize}px`,
                    animationDuration: `${Math.max(8, graphics.tickerSpeed)}s`,
                  }}
                >
                  {tickerCombinedText}
                </span>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

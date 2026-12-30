import React from 'react';

interface BrandWordmarkProps {
  compact?: boolean;
  className?: string;
}

export const BrandWordmark: React.FC<BrandWordmarkProps> = ({ compact = false, className = '' }) => {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width={compact ? 28 : 34}
        height={compact ? 28 : 34}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="14" fill="#111C2E" stroke="#D4AF37" strokeWidth="2.5" />
        <path
          d="M25 18H43V24H37V39C37 45.6274 31.6274 51 25 51C19.5 51 15 47.2 13.7 42L19.6 40.5C20.2 43.1 22.4 45 25 45C28.3137 45 31 42.3137 31 39V24H25V18Z"
          fill="#FFFFFF"
        />
        <circle cx="23.5" cy="31.5" r="4" fill="#E31B23" />
      </svg>
      <div className="flex flex-col leading-none">
        <span className="font-bold tracking-tight text-white text-[17px]">
          JAGROTO <span className="text-[#D4AF37] font-semibold">Digital</span>
        </span>
      </div>
    </div>
  );
};

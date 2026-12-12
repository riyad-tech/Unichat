'use client';

import { useId } from 'react';

interface UniChatLogoProps {
  size?: number;
  variant?: 'brand' | 'super_admin' | 'university_admin' | 'teacher';
  className?: string;
}

const VARIANT_COLORS: Record<NonNullable<UniChatLogoProps['variant']>, [string, string]> = {
  brand: ['#2563EB', '#1D4ED8'],
  super_admin: ['#4F46E5', '#3730A3'],
  university_admin: ['#2563EB', '#1D4ED8'],
  teacher: ['#059669', '#047857'],
};

export function UniChatLogo({ size = 36, variant = 'brand', className }: UniChatLogoProps) {
  const gradId = useId();
  const [from, to] = VARIANT_COLORS[variant];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={gradId} x1="6" y1="3" x2="34" y2="37" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={from} />
          <stop offset="100%" stopColor={to} />
        </linearGradient>
      </defs>

      <path
        d="M14 3H26C32.075 3 37 7.925 37 14V25C37 31.075 32.075 36 26 36H14.6C11.4 36 7.85 37.3 5.15 38.2C4.15 38.55 3.3 37.65 3.7 36.68C4.7 34.25 5.25 31.85 4.85 29.45C3.65 27.6 3 25.4 3 23V14C3 7.925 7.925 3 14 3Z"
        fill={`url(#${gradId})`}
      />
      <path
        d="M14 4.25H26C31.385 4.25 35.75 8.615 35.75 14V25C35.75 30.385 31.385 34.75 26 34.75H14.6C11.6 34.75 8.4 35.85 5.75 36.8C6.45 34.65 6.65 32.2 6.05 29.15L5.98 28.82L5.78 28.54C4.78 27.02 4.25 25.1 4.25 23V14C4.25 8.615 8.615 4.25 14 4.25Z"
        stroke="white"
        strokeOpacity="0.18"
        strokeWidth="1"
      />
      <path
        d="M20 11.2L31.4 16.35L20 21.5L8.6 16.35L20 11.2Z"
        fill="white"
        stroke="white"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M13 19.6V24.2C13 26.15 16.134 27.75 20 27.75C23.866 27.75 27 26.15 27 24.2V19.6L20 22.85L13 19.6Z"
        fill="white"
        fillOpacity="0.94"
      />
      <path d="M29.8 17.3V23.4" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="29.8" cy="24.5" r="1.3" fill="white" />
    </svg>
  );
}

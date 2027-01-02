"use client";

import React, { useId } from "react";

interface CekreksDiamondIconProps {
  className?: string;
}

/**
 * Faceted diamond icon rendered in Cekreks brand gradient (#ff4d6d -> #d946ef -> #8b5cf6).
 */
export default function CekreksDiamondIcon({
  className = "w-4 h-4",
}: CekreksDiamondIconProps) {
  const gradId = useId();

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="2" y1="3" x2="22" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ff4d6d" />
          <stop offset="50%" stopColor="#d946ef" />
          <stop offset="100%" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <path
        d="M6.5 3.5H17.5L22 9.5L12 21L2 9.5L6.5 3.5Z"
        fill={`url(#${gradId})`}
        fillOpacity="0.22"
        stroke={`url(#${gradId})`}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M2 9.5H22M6.5 3.5L9 9.5L12 21M17.5 3.5L15 9.5L12 21M9 9.5L12 3.5L15 9.5"
        stroke={`url(#${gradId})`}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

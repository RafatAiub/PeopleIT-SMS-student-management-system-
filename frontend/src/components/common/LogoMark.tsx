import React from 'react';

/**
 * Brand mark: three ascending bars (growth/data + a nod to a campus skyline)
 * on a flat brand-red tile, with a small "pulse" dot above the tallest bar.
 * Self-contained (own background), so it reads cleanly on dark and light
 * surfaces down to ~20px. White on #e5241d passes 4.57:1.
 */
export const LogoMark: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} role="img" aria-label="PeopleNIT SMS">
    <rect width="32" height="32" rx="9" fill="#E5241D" />
    <rect x="7" y="17" width="4" height="8" rx="1.5" fill="white" />
    <rect x="14" y="12" width="4" height="13" rx="1.5" fill="white" />
    <rect x="21" y="8" width="4" height="17" rx="1.5" fill="white" />
    <circle cx="23" cy="5" r="1.8" fill="white" fillOpacity="0.9" />
  </svg>
);

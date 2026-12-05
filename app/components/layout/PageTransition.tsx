'use client';

import { usePathname } from 'next/navigation';

interface PageTransitionProps {
  children: React.ReactNode;
}

export function PageTransition({ children }: PageTransitionProps) {
  const pathname = usePathname();

  return (
    <div
      key={pathname}
      // Opacity only: sliding every page up 8px on each sidebar click made
      // the whole content area visibly jump. A short CSS fade marks the
      // page change without shipping framer-motion in the global shell.
      className="animate-in fade-in duration-150"
    >
      {children}
    </div>
  );
}

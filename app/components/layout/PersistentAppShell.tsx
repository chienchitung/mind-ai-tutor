'use client';

import type { ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { usesAppShell } from '@/lib/app-shell';

const AppLayout = dynamic(() => import('./AppLayout').then((m) => m.AppLayout));
const CommandMenu = dynamic(
  () => import('@/components/global/CommandMenu').then((m) => m.CommandMenu),
  { ssr: false }
);

export function PersistentAppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  if (!usesAppShell(pathname)) return children;

  return (
    <>
      <AppLayout>{children}</AppLayout>
      <CommandMenu />
    </>
  );
}

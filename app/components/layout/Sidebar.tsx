'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import {
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  ChevronLeft,
  Gamepad2,
  GraduationCap,
  LayoutDashboard,
  MessageSquare,
  PanelLeft,
  Radio,
  Search,
  Timer,
  ShieldCheck,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/app/contexts/LanguageContext';
import { useTranslation } from '@/lib/translations';
import { BrandLogo } from './BrandLogo';
import { AccountMenu } from './AccountMenu';

interface SidebarProps {
  className?: string;
  onCollapseChange?: (collapsed: boolean) => void;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  user: User | null;
  isAdmin: boolean;
}

interface NavItem {
  name: string;
  href: string;
  icon: typeof LayoutDashboard;
}

interface NavGroup {
  label?: string;
  items: NavItem[];
}

// user/isAdmin are fetched once by AppLayout and passed down as props
// (see its own module-level cache, which avoids the "系統管理" nav item
// flashing away and back on every navigation) - shared with AppTopbar's
// mobile account menu so mounting both doesn't double the Supabase round trip.
export function Sidebar({
  className,
  onCollapseChange,
  isOpen = false,
  onOpenChange,
  user,
  isAdmin,
}: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { language } = useLanguage();
  const { t } = useTranslation(language);
  const pathname = usePathname();
  // The link just clicked, highlighted right away. usePathname only changes
  // once the next page has rendered, and a heavy page (AI quiz) kept the old
  // item highlighted until then - the highlight then cross-faded between two
  // items mid-stall, which read as the sidebar jittering.
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  useEffect(() => { setPendingHref(null); }, [pathname]);

  useEffect(() => {
    setIsCollapsed(className?.includes('w-[70px]') ?? false);
  }, [className]);

  const navigation = useMemo<NavGroup[]>(() => {
    const groups: NavGroup[] = [
      {
        items: [{ name: t('dashboard'), href: '/dashboard', icon: LayoutDashboard }],
      },
      {
        label: language === 'zh-TW' ? '備課內容' : 'Content',
        items: [
          { name: t('lessons'), href: '/lessons', icon: BookOpen },
          { name: t('digital_games'), href: '/digital-games', icon: Gamepad2 },
          { name: t('ai_quiz'), href: '/ai-quiz', icon: Wand2 },
        ],
      },
      {
        label: language === 'zh-TW' ? '課堂執行' : 'Live Class',
        items: [
          { name: t('live_session'), href: '/live/sessions', icon: Radio },
          { name: t('classroom_tools'), href: '/classroom-tools', icon: Timer },
        ],
      },
      {
        label: language === 'zh-TW' ? '班級與學生' : 'Roster',
        items: [
          { name: language === 'zh-TW' ? '班級管理' : 'Classes', href: '/classrooms', icon: GraduationCap },
          { name: t('students'), href: '/students', icon: Users },
        ],
      },
      {
        label: language === 'zh-TW' ? '成效與互動' : 'Insights',
        items: [
          { name: t('reports'), href: '/reports', icon: BarChart3 },
          { name: t('feedback'), href: '/feedback', icon: MessageSquare },
          { name: t('activities'), href: '/activities', icon: Bell },
          { name: t('events'), href: '/events', icon: Calendar },
        ],
      },
    ];

    if (isAdmin) {
      groups.push({
        label: language === 'zh-TW' ? '系統' : 'System',
        items: [{
          name: language === 'zh-TW' ? '系統管理' : 'Administration',
          href: '/admin',
          icon: ShieldCheck,
        }],
      });
    }

    return groups;
  }, [isAdmin, language, t]);

  const openCommandMenu = () => {
    onOpenChange?.(false);
    window.dispatchEvent(new CustomEvent('mindai:open-command-menu'));
  };

  const handleCollapse = () => {
    const next = !isCollapsed;
    setIsCollapsed(next);
    onCollapseChange?.(next);
  };

  return (
    <>
      <aside
        className={cn(
          // inset-y-0 alone already stretches this fixed element to the real
          // visible viewport. Adding h-screen (height: 100vh) on top of that
          // is redundant on desktop but actively wrong on mobile Safari:
          // 100vh is measured against the toolbar-collapsed viewport, taller
          // than what's visible while the address bar is showing, so the
          // account/Settings section at the bottom of this drawer rendered
          // below the visible fold with no way to scroll to it.
          'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-border/80 bg-card transition-[width,transform] duration-300',
          isCollapsed ? 'w-[70px]' : 'w-64',
          isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
          className,
        )}
        data-tour="sidebar"
      >
        <div className={cn('flex h-16 items-center border-b border-border/70 px-3', isCollapsed ? 'justify-center' : 'justify-between')}>
          {!isCollapsed && (
            <Link href="/dashboard" className="flex min-w-0 flex-1 items-center" aria-label="MindAiTutor">
              <BrandLogo />
            </Link>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="hidden shrink-0 md:inline-flex"
            onClick={handleCollapse}
            aria-label={isCollapsed ? t('expand_sidebar') : t('collapse_sidebar')}
          >
            {isCollapsed ? <PanelLeft className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto shrink-0 md:hidden"
            onClick={() => onOpenChange?.(false)}
            aria-label={language === 'zh-TW' ? '關閉導覽選單' : 'Close navigation'}
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="px-3 pt-3">
          <button
            type="button"
            onClick={openCommandMenu}
            title={language === 'zh-TW' ? '快速搜尋與跳轉 (⌘K)' : 'Quick search (⌘K)'}
            className={cn(
              'flex h-9 w-full items-center rounded-xl border border-border/80 bg-muted/40 px-3 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
              isCollapsed ? 'justify-center px-0' : 'justify-between',
            )}
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 shrink-0" />
              {!isCollapsed && (
                <span className="truncate">
                  {language === 'zh-TW' ? '快速跳轉…' : 'Quick jump…'}
                </span>
              )}
            </span>
            {!isCollapsed && (
              <kbd className="rounded border border-border/80 bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                ⌘K
              </kbd>
            )}
          </button>
        </div>

        <ScrollArea className="flex-1">
          <nav className="space-y-4 p-3 py-3">
            {navigation.map((group, groupIndex) => (
              <div key={group.label || groupIndex}>
                {group.label && !isCollapsed && (
                  <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    {group.label}
                  </p>
                )}
                <div className="space-y-1">
                  {group.items.map((item) => {
                    // The live-session item links to /live/sessions, but the
                    // whole /live/* flow (creating one, the presenter
                    // workspace) belongs to it too - a plain prefix match on
                    // its own href would miss /live/new and /live/[id]/present.
                    const active = pendingHref
                      ? pendingHref === item.href
                      : item.href === '/live/sessions'
                        ? pathname.startsWith('/live')
                        : pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={(event) => {
                          // Modified clicks open a new tab, and a cancelled click
                          // (unsaved-changes guard) keeps this page: neither moves
                          // the highlight.
                          if (!event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0) {
                            setPendingHref(item.href);
                          }
                          onOpenChange?.(false);
                        }}
                        title={isCollapsed ? item.name : undefined}
                        className={cn(
                          // No colour transition: the active highlight should move
                          // in one step, not fade between two items.
                          'group flex h-10 items-center rounded-xl px-3 text-sm font-medium',
                          active
                            ? 'bg-foreground text-background'
                            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                          isCollapsed && 'justify-center px-0',
                        )}
                      >
                        <item.icon className={cn('h-[18px] w-[18px] shrink-0', !isCollapsed && 'mr-3')} />
                        {!isCollapsed && <span className="truncate">{item.name}</span>}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </ScrollArea>

        {/* Hidden on mobile - the account menu lives in AppTopbar's
            top-right corner there instead (see its own comment). Desktop
            keeps it here at the bottom of the persistent sidebar. The
            "icon" variant's trigger isn't full-width like "row"'s is, so
            centering it when collapsed needs a flex wrapper rather than
            relying on the (inline-flex) button's own auto margins. */}
        <div className={cn('hidden border-t border-border/70 p-3 md:block', isCollapsed && 'md:flex md:justify-center')}>
          <AccountMenu user={user} variant={isCollapsed ? 'icon' : 'row'} />
        </div>
      </aside>

      {isOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/35 backdrop-blur-[1px] md:hidden"
          onClick={() => onOpenChange?.(false)}
          aria-label={language === 'zh-TW' ? '關閉導覽選單' : 'Close navigation'}
        />
      )}
    </>
  );
}

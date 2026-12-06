'use client';

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import {
  Calculator,
  BarChart3,
  Settings,
  Home,
  BookOpen,
  Gamepad2,
  GraduationCap,
  Radio,
  Users,
  Calendar,
  Bell,
  CreditCard,
  Mic,
  Timer,
  Wand2,
  UserPlus,
  Palette,
} from "lucide-react";
import { useLanguage } from "@/app/contexts/LanguageContext";
import { useTranslation } from "@/lib/translations";
import { confirmAppNavigation } from '@/lib/navigation-guard';

interface NavItem {
  icon: React.ElementType;
  name: string;
  path: string;
  keywords: string;
}

export function CommandMenu() {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const { language } = useLanguage();
  const { t } = useTranslation(language);

  // Setup keyboard shortcut to open command menu
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const isMetaK = e.key === "k" && (e.metaKey || e.ctrlKey);
      if (!isMetaK && e.key !== "/") return;
      if (e.key === "/") {
        const target = e.target;
        const isEditableTarget = target instanceof HTMLElement && (
          target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable
        );
        // Plain "/" is a real character everywhere text gets typed; only
        // treat it as the command-menu shortcut outside of those fields.
        if (isEditableTarget) return;
      }
      e.preventDefault();
      setOpen((open) => !open);
    };

    document.addEventListener("keydown", down);
    const openFromTopbar = () => setOpen(true);
    window.addEventListener('mindai:open-command-menu', openFromTopbar);
    return () => {
      document.removeEventListener("keydown", down);
      window.removeEventListener('mindai:open-command-menu', openFromTopbar);
    };
  }, []);

  const runCommand = React.useCallback((command: () => void) => {
    setOpen(false);
    if (confirmAppNavigation()) command();
  }, []);

  // Navigation items aligned with the workflow-grouped sidebar
  const navItems: NavItem[] = [
    {
      icon: Home,
      name: t('dashboard'),
      path: "/dashboard",
      keywords: "home main dashboard overview analytics charts 儀表板 首頁",
    },
    {
      icon: BookOpen,
      name: t('lessons'),
      path: "/lessons",
      keywords: "courses curriculum teaching learning excel genially 課程 教材",
    },
    {
      icon: Gamepad2,
      name: t('digital_games'),
      path: "/digital-games",
      keywords: "games interactive learning education digital 數位遊戲 遊戲",
    },
    {
      icon: Wand2,
      name: t('ai_quiz'),
      path: "/ai-quiz",
      keywords: "quiz questions assessment test ai artificial intelligence gemini 出題 測驗",
    },
    {
      icon: Radio,
      name: t('live_session'),
      path: "/live/sessions",
      keywords: "live classroom poll qa presentation 即時課堂 投票 提問 簡報",
    },
    {
      icon: Mic,
      name: language === 'zh-TW' ? '課堂錄音紀錄' : 'Lecture recordings',
      path: "/live/recordings",
      keywords: "recordings audio transcript lecture notes 錄音 逐字稿 課堂錄音",
    },
    {
      icon: Timer,
      name: t('classroom_tools'),
      path: "/classroom-tools",
      keywords: "timer countdown clock group team random draw order presentation 計時 抽籤 分組",
    },
    {
      icon: GraduationCap,
      name: language === 'zh-TW' ? '班級管理' : 'Classes',
      path: "/classrooms",
      keywords: "classes classrooms cohorts roster assignments 班級 分班 派發",
    },
    {
      icon: Users,
      name: t('students'),
      path: "/students",
      keywords: "learners pupils education users 學生 名冊",
    },
    {
      icon: BarChart3,
      name: t('reports'),
      path: "/reports",
      keywords: "statistics data charts metrics progress insights reporting 報表 分析",
    },
    {
      icon: Bell,
      name: t('activities'),
      path: "/activities",
      keywords: "activities notifications alerts feed updates 活動 通知",
    },
    {
      icon: Calendar,
      name: t('events'),
      path: "/events",
      keywords: "events activities calendar schedule 行事曆 事件",
    },
    {
      icon: Settings,
      name: t('settings'),
      path: "/settings",
      keywords: "preferences appearance configuration theme language font 設定",
    },
    {
      icon: CreditCard,
      name: language === 'zh-TW' ? '方案與用量 (AI 點數)' : 'Plan & usage (AI credits)',
      path: "/settings?tab=billing",
      keywords: "billing plan subscription ai points credits usage quota 方案 訂閱 用量 點數 明細",
    },
  ];

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title={t('command_menu')}
    >
      <CommandInput placeholder={`${t('search')}...`} />
      <CommandList>
        <CommandEmpty>{t('no_results_found')}</CommandEmpty>

        <CommandGroup heading={t('navigation')}>
          {navItems.map((item) => (
            <CommandItem
              key={item.path}
              value={`${item.name} ${item.keywords}`}
              onSelect={() => runCommand(() => router.push(item.path))}
            >
              <item.icon className="mr-2 h-4 w-4" />
              <span>{item.name}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading={t('quick_actions')}>
          <CommandItem
            value="start live session 開啟即時課堂"
            onSelect={() => runCommand(() => router.push("/live/new"))}
          >
            <Radio className="mr-2 h-4 w-4" />
            <span>{language === 'zh-TW' ? '開啟新的即時課堂' : 'Start a new live session'}</span>
          </CommandItem>
          <CommandItem
            value="generate ai quiz create questions AI 出題 產生測驗"
            onSelect={() => runCommand(() => router.push("/ai-quiz"))}
          >
            <Wand2 className="mr-2 h-4 w-4" />
            <span>{language === 'zh-TW' ? '開始 AI 出題' : 'Generate an AI quiz'}</span>
          </CommandItem>
          <CommandItem
            value="add student 新增學生"
            onSelect={() => runCommand(() => router.push("/students/new"))}
          >
            <UserPlus className="mr-2 h-4 w-4" />
            <span>{language === 'zh-TW' ? '新增學生' : 'Add a new student'}</span>
          </CommandItem>
          <CommandItem
            value="open canva 開啟 canva 簡報 設計 slides design"
            onSelect={() => runCommand(() => window.open("https://www.canva.com", "_blank"))}
          >
            <Palette className="mr-2 h-4 w-4" />
            <span>{language === 'zh-TW' ? '開啟 Canva' : 'Open Canva'}</span>
          </CommandItem>
          <CommandItem
            onSelect={() => runCommand(() => window.open("https://www.genial.ly", "_blank"))}
          >
            <Calculator className="mr-2 h-4 w-4" />
            <span>{t('open_genially')}</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

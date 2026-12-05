'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { useLanguage } from '@/app/contexts/LanguageContext';
import { liveSurveyPath } from '@/lib/live-survey';
import { supabase } from '@/lib/supabase';

export function LiveSurveyLinks({ code }: { code: string }) {
  const { language } = useLanguage();
  const [surveys, setSurveys] = useState<{ id: string; title: string }[]>([]);

  useEffect(() => {
    const request = new AbortController();
    let pending = false;
    async function load() {
      if (pending || document.visibilityState === 'hidden') return;
      pending = true;
      try {
        const { data, error } = await supabase()
          .rpc('get_open_live_class_surveys', { p_code: code }).abortSignal(request.signal);
        if (!error && !request.signal.aborted) setSurveys(data ?? []);
      } catch {
        // Survey discovery is optional and must not interrupt class participation.
      } finally {
        pending = false;
      }
    }
    void load();
    const timer = setInterval(() => void load(), 20000);
    document.addEventListener('visibilitychange', load);
    return () => {
      request.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [code]);

  if (!surveys.length) return null;
  return (
    <nav aria-label={language === 'zh-TW' ? '開放填答的課堂問卷' : 'Open classroom surveys'} className="w-full space-y-2 rounded-xl border bg-card p-4 text-left">
      <p className="flex items-center gap-2 text-sm font-medium">
        <ClipboardList className="h-4 w-4" aria-hidden="true" />{language === 'zh-TW' ? '課堂問卷' : 'Classroom surveys'}
      </p>
      {surveys.map(survey => <Link key={survey.id} href={liveSurveyPath(code, survey.id)}
        className="block break-words py-1 text-sm text-primary underline underline-offset-4">{survey.title}</Link>)}
    </nav>
  );
}

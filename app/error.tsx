'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled page error:', error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 py-16 text-center">
      <div className="max-w-md space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          頁面載入時發生錯誤
        </h1>
        <p className="text-sm text-muted-foreground">
          抱歉，這個畫面暫時無法正常顯示。你可以先嘗試重新載入，或返回首頁繼續操作。
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Button onClick={reset}>重新嘗試</Button>
          <Button variant="outline" asChild>
            <Link href="/dashboard">返回儀表板</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

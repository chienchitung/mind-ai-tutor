'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled global error:', error);
  }, [error]);

  return (
    <html lang="zh-TW">
      <body className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center text-slate-900">
        <div className="max-w-md space-y-4">
          <h1 className="text-2xl font-semibold">系統發生預期外的錯誤</h1>
          <p className="text-sm text-slate-600">
            請重新嘗試載入頁面；若問題持續發生，請重新整理瀏覽器或稍後再試。
          </p>
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            重新載入
          </button>
        </div>
      </body>
    </html>
  );
}

import Link from 'next/link';

export default function GameNotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center text-slate-900">
      <div className="max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-medium text-slate-500">404</p>
        <h1 className="text-xl font-semibold">找不到這個遊戲或關卡</h1>
        <p className="text-sm text-slate-600">
          請確認老師提供的連結是否正確，或遊戲是否仍在開放中。
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            回到遊戲首頁
          </Link>
        </div>
      </div>
    </main>
  );
}

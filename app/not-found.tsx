import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 py-16 text-center">
      <div className="max-w-md space-y-4">
        <p className="text-sm font-medium text-muted-foreground">404</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          找不到這個頁面
        </h1>
        <p className="text-sm text-muted-foreground">
          網址可能已變更、內容已移除，或目前沒有存取權限。
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Button asChild>
            <Link href="/dashboard">返回儀表板</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">回到首頁</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

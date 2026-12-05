import { getServerClient } from '@/lib/supabase-server';
import { AiPointUsage, type AiPointBalance, type AiPointUsageEntry } from './AiPointUsage';

const pageSize = 25;

export default async function AiPointsPage({ searchParams }: {
  searchParams: Promise<{ before?: string }>;
}) {
  const { before } = await searchParams;
  const cursor = Number(before);
  const hasCursor = typeof before === 'string' && Number.isSafeInteger(cursor) && cursor > 0;
  const client = await getServerClient();

  let historyQuery = client.from('ai_point_usage_history')
    .select('id,feature,points,balance_after,created_at')
    .order('id', { ascending: false })
    .limit(pageSize + 1);
  if (hasCursor) historyQuery = historyQuery.lt('id', cursor);

  const [history, summary] = await Promise.all([historyQuery, client.rpc('get_ai_points_balance')]);
  const entries: AiPointUsageEntry[] = history.data ?? [];
  const balance: AiPointBalance | null = summary.data?.[0] ?? null;

  return (
    <AiPointUsage
      balance={balance}
      entries={entries.slice(0, pageSize)}
      historyUnavailable={Boolean(history.error)}
      olderThan={entries.length > pageSize ? entries[pageSize - 1].id : undefined}
      before={hasCursor ? cursor : undefined}
    />
  );
}

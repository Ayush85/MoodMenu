import AnalyticsView from "@/components/admin/analytics/AnalyticsView";
import { parseRange } from "@/modules/visitor-analytics/domain/period";

export default async function AdminOverviewPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { range } = await searchParams;
  return <AnalyticsView initialRange={parseRange(range)} />;
}

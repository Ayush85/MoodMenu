import AnalyticsView from "@/components/admin/analytics/AnalyticsView";
import { parseRange } from "@/modules/visitor-analytics/domain/period";

export default async function AdminRestaurantPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ range?: string }>;
}) {
  const { id } = await params;
  const { range } = await searchParams;
  return <AnalyticsView key={id} restaurantId={id} initialRange={parseRange(range)} />;
}

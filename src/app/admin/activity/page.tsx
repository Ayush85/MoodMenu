import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import ActivityList from "@/components/admin/analytics/ActivityList";

export default async function AdminActivityPage({ searchParams }: { searchParams: Promise<{ restaurant?: string }> }) {
  const { restaurant } = await searchParams;
  return (
    <div className="page-shell">
      {restaurant && (
        <Link href={`/admin/restaurants/${restaurant}`} className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
        </Link>
      )}
      <h1 className="page-title mb-5 sm:mb-6">Activity</h1>
      <div className="surface-card p-4 sm:p-6">
        <ActivityList restaurantId={restaurant} />
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useToast } from "@/components/Toast";
import ConfirmModal from "@/components/ConfirmModal";

interface Restaurant {
  id: string;
  name: string;
  slug: string;
  city: string;
  createdAt: string;
  isSuspended: boolean;
  owner: { name: string; email: string };
  _count: { categories: number; moodRules: number };
  categories: { _count: { items: number } }[];
}

export default function AdminRestaurantsPage() {
  const { toast } = useToast();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmAction, setConfirmAction] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);

  function fetchRestaurants() {
    fetch("/api/admin/restaurants")
      .then((res) => res.json())
      .then((data) => {
        setRestaurants(data);
        setLoading(false);
      });
  }

  useEffect(() => {
    fetchRestaurants();
  }, []);

  async function toggleSuspended(restaurantId: string, isSuspended: boolean) {
    const res = await fetch("/api/admin/restaurants", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restaurantId, isSuspended }),
    });
    if (res.ok) {
      toast(isSuspended ? "Restaurant suspended" : "Restaurant reactivated");
      fetchRestaurants();
    } else {
      toast("Failed to update restaurant", "error");
    }
  }

  function deleteRestaurant(restaurantId: string, name: string) {
    setConfirmAction({
      title: "Delete Restaurant",
      message: `Delete "${name}"? This will remove all its menu items, mood rules, and tables.`,
      onConfirm: async () => {
        await fetch("/api/admin/restaurants", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ restaurantId }),
        });
        setConfirmAction(null);
        toast("Restaurant deleted");
        fetchRestaurants();
      },
    });
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-500" />
      </div>
    );
  }

  return (
    <div className="page-shell">
      <h1 className="page-title mb-6 sm:mb-8">All Restaurants</h1>

      {restaurants.length === 0 ? (
        <div className="surface-card p-12 text-center text-gray-500">
          No restaurants created yet
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {restaurants.map((r) => {
            const totalItems = r.categories.reduce((acc, c) => acc + c._count.items, 0);
            return (
              <div
                key={r.id}
                className={`surface-card p-4 sm:p-6 flex flex-col ${r.isSuspended ? "opacity-70 ring-1 ring-red-200" : ""}`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-gray-900">{r.name}</h3>
                      {r.isSuspended && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 uppercase tracking-wide">
                          Suspended
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-500">{r.city}</p>
                  </div>
                  <Link
                    href={`/menu/${r.slug}`}
                    target="_blank"
                    className="text-xs text-orange-500 hover:text-orange-600 font-mono"
                  >
                    /menu/{r.slug}
                  </Link>
                </div>

                <div className="flex-1">
                  <div className="flex items-center gap-1 text-sm text-gray-500 mb-1">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                    {r.owner.name} ({r.owner.email})
                  </div>
                  <div className="flex gap-4 text-xs text-gray-400 mt-2">
                    <span>{r._count.categories} categories</span>
                    <span>{totalItems} items</span>
                    <span>{r._count.moodRules} mood rules</span>
                  </div>
                </div>

                <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100">
                  <span className="text-xs text-gray-400">
                    {new Date(r.createdAt).toLocaleDateString()}
                  </span>
                  <div className="flex items-center gap-3">
                    <Link href={`/admin/restaurants/${r.id}`} className="text-sm font-medium text-gray-700 hover:text-gray-900">
                      Stats
                    </Link>
                    <button
                      onClick={() => toggleSuspended(r.id, !r.isSuspended)}
                      className={`text-sm font-medium ${
                        r.isSuspended
                          ? "text-green-600 hover:text-green-700"
                          : "text-amber-600 hover:text-amber-700"
                      }`}
                    >
                      {r.isSuspended ? "Reactivate" : "Suspend"}
                    </button>
                    <button
                      onClick={() => deleteRestaurant(r.id, r.name)}
                      className="text-sm text-red-500 hover:text-red-600 font-medium"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {confirmAction && (
        <ConfirmModal
          title={confirmAction.title}
          message={confirmAction.message}
          onConfirm={confirmAction.onConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </div>
  );
}

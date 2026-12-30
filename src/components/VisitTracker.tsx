"use client";

import { useEffect } from "react";
import { startVisit } from "@/lib/visit-tracker";

interface Props {
  slug: string;
  tableNumber?: number | null;
  tableToken?: string | null;
}

/** Counts a guest's visit once the page has settled. Renders nothing. */
export default function VisitTracker({ slug, tableNumber = null, tableToken = null }: Props) {
  useEffect(() => {
    let stop = () => {};
    const begin = () => { stop = startVisit({ slug, tableNumber, tableToken }); };
    const timer = setTimeout(begin, 800);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [slug, tableNumber, tableToken]);

  return null;
}

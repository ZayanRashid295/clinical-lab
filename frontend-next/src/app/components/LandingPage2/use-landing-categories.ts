"use client";

import { useEffect, useState } from "react";
import {
  CATEGORIES,
  categoryPath,
  productPath,
  type ExamTrack,
} from "./landing-v2-data";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";

export interface LandingNavProduct {
  id: string;
  label: string;
  /** Null when the product has no page of its own yet. */
  href: string | null;
}

export interface LandingNavCategory {
  id: string;
  label: string;
  /** Landing pages this category stands for, used to highlight the current one. */
  tracks: ExamTrack[];
  href: string | null;
  products: LandingNavProduct[];
}

interface PublicCategory {
  id: string;
  name: string;
  products?: Array<{ id: string; name: string }>;
}

/** Categories are named freely by admins ("FCPS-1/ MDMS-1"), so pages are matched by exam name. */
function tracksForCategory(name: string): ExamTrack[] {
  const tracks: ExamTrack[] = [];
  if (/fcps/i.test(name)) tracks.push("fcps");
  if (/jcat|mdms/i.test(name)) tracks.push("jcat");
  return tracks;
}

function toNavCategory(category: PublicCategory): LandingNavCategory {
  const tracks = tracksForCategory(category.name);
  const track = tracks[0];
  return {
    id: category.id,
    label: category.name,
    tracks,
    href: track ? categoryPath(track) : null,
    products: (category.products ?? []).map((product) => ({
      id: product.id,
      label: product.name,
      href: track && /medicine.*allied/i.test(product.name) ? productPath(track) : null,
    })),
  };
}

/** Shown only when the list cannot be loaded, so the menu is never missing. */
const FALLBACK: LandingNavCategory[] = Object.values(CATEGORIES).map((category) => ({
  id: category.slug,
  label: category.navLabel,
  tracks: [category.slug],
  href: categoryPath(category.slug),
  products: category.products.map((product) => ({
    id: `${category.slug}-${product.slug}`,
    label: product.label,
    href: productPath(category.slug, product.slug),
  })),
}));

let cached: LandingNavCategory[] | null = null;

async function loadCategories(): Promise<LandingNavCategory[]> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:43817";
  const response = await fetch(`${baseUrl}/categories/public`, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Categories request failed: ${response.status}`);
  cached = ((await response.json()) as PublicCategory[]).map(toNavCategory);
  return cached;
}

/** Active categories and products from Content Management, for the landing menu. */
export function useLandingCategories(): LandingNavCategory[] {
  const [categories, setCategories] = useState<LandingNavCategory[]>([]);

  useEffect(() => {
    if (cached) {
      setCategories(cached);
      return;
    }
    let cancelled = false;
    loadCategories()
      .then((loaded) => {
        if (!cancelled) setCategories(loaded);
      })
      .catch((error) => {
        console.error("Could not load landing categories:", error);
        if (!cancelled) setCategories(FALLBACK);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useAutoRefresh(() => loadCategories().then(setCategories), { every: 300_000 });

  return categories;
}

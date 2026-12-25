"use client";

import { useEffect, useState } from "react";
import {
  CATEGORIES,
  categoryPath,
  productPath,
  type ExamTrack,
} from "./landing-v2-data";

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

/** Categories are named freely by admins ("FCPS-1/ MDMS"), so pages are matched by exam name. */
function tracksForCategory(name: string): ExamTrack[] {
  const tracks: ExamTrack[] = [];
  if (/fcps/i.test(name)) tracks.push("fcps");
  if (/jcat|mdms/i.test(name)) tracks.push("jcat");
  return tracks;
}

/** The product pages the site already has for an exam. */
function existingPages(track: ExamTrack): LandingNavProduct[] {
  return CATEGORIES[track].products.map((product) => ({
    id: `${track}-${product.slug}`,
    label: product.label,
    href: productPath(track, product.slug),
  }));
}

function toNavCategory(category: PublicCategory): LandingNavCategory {
  const tracks = tracksForCategory(category.name);
  const track = tracks[0];
  const products = category.products ?? [];
  return {
    id: category.id,
    label: category.name,
    tracks,
    href: track ? categoryPath(track) : null,
    // A category without products of its own (MDMS) still offers its existing pages.
    products:
      products.length === 0 && track
        ? existingPages(track)
        : products.map((product) => ({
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
  products: existingPages(category.slug),
}));

let cached: LandingNavCategory[] | null = null;

/** Active categories and products from Content Management, for the landing menu. */
export function useLandingCategories(): LandingNavCategory[] {
  const [categories, setCategories] = useState<LandingNavCategory[]>([]);

  useEffect(() => {
    if (cached) {
      setCategories(cached);
      return;
    }
    let cancelled = false;
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:43817";
    fetch(`${baseUrl}/categories/public`, { signal: AbortSignal.timeout(8000) })
      .then((response) => {
        if (!response.ok) throw new Error(`Categories request failed: ${response.status}`);
        return response.json() as Promise<PublicCategory[]>;
      })
      .then((data) => {
        cached = data.map(toNavCategory);
        if (!cancelled) setCategories(cached);
      })
      .catch((error) => {
        console.error("Could not load landing categories:", error);
        if (!cancelled) setCategories(FALLBACK);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return categories;
}

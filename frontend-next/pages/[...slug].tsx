import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import { Construction, ArrowLeft, Home } from "lucide-react";
import MenuSystem from "@/shared/components/MenuSystem";
import { authService } from "@/shared/services/auth.service";
import { useLanguage } from "@/shared/contexts/LanguageContext";
import { getMenuItemsForRole, MenuItem } from "@/app/types/menu";
import type { ContentRegistry } from "@/app/types/dashboard";

/**
 * Catch-all for menu paths without a dedicated `pages/*.tsx` file.
 * The full `content.registry` is lazy-loaded so this route does not compile ~3k modules up front.
 */
export default function CatchAllPage() {
  const router = useRouter();
  const [contentRegistry, setContentRegistry] = useState<ContentRegistry | null>(null);
  const [bootstrapped, setBootstrapped] = useState(false);
  const [menuItem, setMenuItem] = useState<MenuItem | null>(null);
  const { slug } = router.query;
  const { t } = useLanguage();

  const findMenuItemByPath = useCallback(
    (items: MenuItem[], path: string): MenuItem | null => {
      for (const item of items) {
        // An entry sharing its group's path (e.g. Community → Discussions) names the page.
        if (item.submenu) {
          const found = findMenuItemByPath(item.submenu, path);
          if (found) return found;
        }
        if (item.path === path) {
          return item;
        }
      }
      return null;
    },
    []
  );

  useEffect(() => {
    if (!authService.isAuthenticated()) {
      void router.replace("/");
      return;
    }
    let cancelled = false;
    void import("@/app/config/content.registry").then((m) => {
      if (!cancelled) {
        setContentRegistry(m.appContentRegistry);
        setBootstrapped(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    if (!slug || !contentRegistry) return;
    const currentPath = `/${Array.isArray(slug) ? slug.join("/") : slug}`;
    const currentUser = authService.getCurrentUser();
    if (!currentUser) return;
    const menuItems = getMenuItemsForRole(currentUser.roles || []);
    setMenuItem(findMenuItemByPath(menuItems, currentPath));
  }, [slug, contentRegistry, findMenuItemByPath]);

  if (!bootstrapped || !contentRegistry) {
    return (
      <div className="min-h-screen bg-gray-100 dark:bg-gray-950 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto"></div>
          <p className="mt-4 text-sm text-muted-foreground">Loading…</p>
        </div>
      </div>
    );
  }

  const currentPath = slug
    ? `/${Array.isArray(slug) ? slug.join("/") : slug}`
    : "/";

  /** Detail pages such as /discussions/<id> are named after their parent page. */
  const parentPath = `/${currentPath.split("/")[1]}`;

  const hasContentRegistry =
    !!contentRegistry.content[currentPath];

  const pageTitle =
    (menuItem?.label ? t(menuItem.label) : "") ||
    (hasContentRegistry
      ? titleFromPath(currentPath)
      : contentRegistry.content[parentPath]
        ? titleFromPath(parentPath)
        : "Page Under Construction");
  const fullTitle = pageTitle === "UScorly" ? pageTitle : `${pageTitle} - UScorly`;
  const menuId =
    menuItem?.id || (hasContentRegistry ? currentPath : "under-construction");

  return (
    <>
      <Head>
        <title>{fullTitle}</title>
        <meta
          name="description"
          content={
            menuItem || hasContentRegistry
              ? fullTitle
              : `${pageTitle} page is under construction`
          }
        />
      </Head>

      <MenuSystem
        contentRegistry={contentRegistry}
        applicationTitle="UScorly"
        customContent={
          menuId === "under-construction"
            ? {
                [menuId]: () => (
                  <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
                    <div className="text-center">
                      <div className="mx-auto flex items-center justify-center w-24 h-24 bg-yellow-100 rounded-full mb-8">
                        <Construction size={48} className="text-yellow-600" />
                      </div>

                      <h1 className="text-4xl font-bold text-gray-900 mb-4">
                        {pageTitle}
                      </h1>
                      <p className="text-xl text-gray-600 mb-8">
                        This page is currently under construction
                      </p>

                      <div className="bg-blue-50 rounded-lg p-6 mb-8 text-left max-w-2xl mx-auto">
                        <h3 className="text-lg font-semibold text-blue-900 mb-3">
                          Page Information
                        </h3>
                        <div className="space-y-2 text-sm text-blue-800">
                          <div className="flex justify-between">
                            <span className="font-medium">Route:</span>
                            <span className="font-mono bg-blue-100 px-2 py-1 rounded">
                              {currentPath}
                            </span>
                          </div>
                          {menuItem && (
                            <>
                              <div className="flex justify-between">
                                <span className="font-medium">Menu Item:</span>
                                <span>{menuItem.label}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="font-medium">Icon:</span>
                                <span>{menuItem.icon}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="font-medium">Roles:</span>
                                <span>{menuItem.roles.join(", ")}</span>
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="bg-white rounded-lg shadow-sm border p-6 mb-8 text-left max-w-2xl mx-auto">
                        <h3 className="text-lg font-semibold text-gray-900 mb-3">
                          Coming Soon
                        </h3>
                        <ul className="space-y-2 text-sm text-gray-600">
                          <li className="flex items-center gap-2">
                            <span className="w-2 h-2 bg-primary-500 rounded-full"></span>
                            Comprehensive data management interface
                          </li>
                          <li className="flex items-center gap-2">
                            <span className="w-2 h-2 bg-primary-500 rounded-full"></span>
                            Advanced filtering and search capabilities
                          </li>
                          <li className="flex items-center gap-2">
                            <span className="w-2 h-2 bg-primary-500 rounded-full"></span>
                            Real-time statistics and analytics
                          </li>
                          <li className="flex items-center gap-2">
                            <span className="w-2 h-2 bg-primary-500 rounded-full"></span>
                            Export and reporting functionality
                          </li>
                          <li className="flex items-center gap-2">
                            <span className="w-2 h-2 bg-primary-500 rounded-full"></span>
                            Mobile-responsive design
                          </li>
                        </ul>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-4 justify-center">
                        <button
                          type="button"
                          onClick={() => router.back()}
                          className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
                        >
                          <ArrowLeft size={16} />
                          Go Back
                        </button>
                        <button
                          type="button"
                          onClick={() => void router.push("/dashboard")}
                          className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700 transition-colors"
                        >
                          <Home size={16} />
                          Go to Dashboard
                        </button>
                      </div>

                      <div className="mt-12 text-sm text-gray-500">
                        <p>
                          This is a dynamic catch-all page that handles routes
                          defined in the menu configuration but not yet
                          implemented as specific pages.
                        </p>
                      </div>
                    </div>
                  </div>
                ),
              }
            : {}
        }
      />
    </>
  );
}

/** "/study-planner" -> "Study Planner": tab title for pages that have no menu entry. */
function titleFromPath(path: string): string {
  const last = path.split("/").filter(Boolean).pop() ?? "";
  const words = last.split(/[-_]+/).filter(Boolean);
  if (words.length === 0) return "UScorly";
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

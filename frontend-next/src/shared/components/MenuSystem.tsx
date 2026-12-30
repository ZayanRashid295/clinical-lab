import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/router";
import { authService, USER_CHANGED_EVENT } from "../services/auth.service";
import { getMenuItemsForRole, MenuItem } from "../../app/types/menu";
import { MenuSystemProps } from "../../app/types/ui";
import { User } from "../../app/types/core";
import AdaptiveLayout from "./Layout/AdaptiveLayout";
import ContentRenderer from "./Content/ContentRenderer";
import { APP_DISPLAY_NAME } from "../../app/config/brand";

/** Registry keys are pathnames only. Router `routeChangeComplete` passes `?query` which would break lookups and fall back to parent paths (e.g. `/ai-simulation`). */
function pathWithoutQueryAndHash(path: string): string {
  if (!path) return "/";
  let s = path;
  const q = s.indexOf("?");
  if (q !== -1) s = s.slice(0, q);
  const h = s.indexOf("#");
  if (h !== -1) s = s.slice(0, h);
  return s || "/";
}

const MenuSystem: React.FC<MenuSystemProps> = ({
  children,
  customDashboard,
  customMenuItems,
  onMenuChange,
  applicationTitle = APP_DISPLAY_NAME,
  customContent = {},
  contentRegistry,
}) => {
  const router = useRouter();
  const [activeMenu, setActiveMenu] = useState("dashboard");
  const [expandedMenus, setExpandedMenus] = useState<string[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  // Initialize currentPath from router or window location
  const [currentPath, setCurrentPath] = useState<string>(
    typeof window !== "undefined" ? window.location.pathname : ""
  );

  useEffect(() => {
    const currentUser = authService.getCurrentUser();
    if (currentUser) {
      setUser(currentUser);
      
      // Extract roles - handle both string array and object array formats
      let userRoles: string[] = [];
      if (currentUser.roles) {
        if (Array.isArray(currentUser.roles)) {
          userRoles = currentUser.roles.map((role: any) => 
            typeof role === 'string' ? role : role.role?.name || role.name || role
          ).filter(Boolean);
        }
      }
      
      const filteredMenuItems =
        customMenuItems || getMenuItemsForRole(userRoles);
      
      setMenuItems(filteredMenuItems);
    }
  }, [customMenuItems]);

  // Show a changed name in the menu right away
  useEffect(() => {
    const refresh = () => setUser(authService.getCurrentUser());
    window.addEventListener(USER_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(USER_CHANGED_EVENT, refresh);
  }, []);

  // Sync activeMenu with current route
  useEffect(() => {
    // Only run if we have menu items
    if (menuItems.length === 0) return;

    const findMenuIdByPath = (
      items: MenuItem[],
      path: string
    ): string | null => {
      for (const item of items) {
        // A child sharing its group's path (e.g. Billing → Plans) is the more specific match.
        if (item.submenu) {
          const subId = findMenuIdByPath(item.submenu, path);
          if (subId) return subId;
        }
        if (item.path === path) {
          return item.id;
        }
      }
      return null;
    };

    const syncMenuWithPath = (path?: string) => {
      const raw = path || window.location.pathname;
      const currentPathValue = pathWithoutQueryAndHash(raw);
      setCurrentPath(currentPathValue);
      // Detail pages without their own menu entry highlight their parent page.
      const PARENT_ROUTES: Array<[string, string]> = [
        ["/test-results/", "/previous-tests"],
        ["/test-analysis/", "/previous-tests"],
        ["/test-session/", "/previous-tests"],
        ["/discussions/", "/discussions"],
        ["/study-groups/", "/study-groups"],
        ["/feedback/", "/feedback"],
        ["/pricing", "/billing"],
      ];
      const parentPath = PARENT_ROUTES.find(([prefix]) => currentPathValue.startsWith(prefix))?.[1];
      const menuId =
        findMenuIdByPath(menuItems, currentPathValue) ||
        (parentPath ? findMenuIdByPath(menuItems, parentPath) : null);

      if (menuId && menuId !== activeMenu) {
        setActiveMenu(menuId);

        // Auto-expand parent menu if it's a submenu item
        const parentItem = menuItems.find((item) =>
          item.submenu?.some((sub) => sub.id === menuId)
        );
        if (parentItem && !expandedMenus.includes(parentItem.id)) {
          setExpandedMenus((prev) => [...prev, parentItem.id]);
        }
      } else if (!menuId) {
        // Root shows the dashboard; pages outside this role's menu highlight nothing.
        setActiveMenu(currentPathValue === "/" ? "dashboard" : "");
      }
    };

    // Initial sync
    syncMenuWithPath();

    // Listen for Next.js router route changes
    const handleRouteChange = (url: string) => {
      syncMenuWithPath(url);
    };

    // Listen for browser back/forward navigation
    const handlePopState = () => {
      syncMenuWithPath();
    };

    // Subscribe to Next.js router events
    router.events.on("routeChangeComplete", handleRouteChange);
    window.addEventListener("popstate", handlePopState);

    return () => {
      router.events.off("routeChangeComplete", handleRouteChange);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [menuItems, activeMenu, expandedMenus, router]);

  const handleMenuChange = (menuId: string) => {
    // Close mobile menu when item selected
    setIsMobileMenuOpen(false);

    // Find the menu item and its path/action
    const findMenuItem = (items: MenuItem[], id: string): MenuItem | null => {
      for (const item of items) {
        if (item.id === id) {
          return item;
        }
        if (item.submenu) {
          const subItem = findMenuItem(item.submenu, id);
          if (subItem) return subItem;
        }
      }
      return null;
    };

    const menuItem = findMenuItem(menuItems, menuId);
    
    // Handle custom actions
    if (menuItem?.action === "open-subscription-modal") {
      // Dispatch custom event to open subscription modal
      const event = new CustomEvent("open-subscription-modal", { bubbles: true });
      window.dispatchEvent(event);
      if (onMenuChange) {
        onMenuChange(menuId);
      }
      return;
    }

    const menuPath = menuItem?.path;
    if (menuPath && menuPath !== "#") {
      // Update the active menu immediately
      setActiveMenu(menuId);
      setCurrentPath(menuPath);

      // Use Next.js router for navigation to ensure proper route handling
      router.push(menuPath, undefined, { shallow: false });
    } else {
      // Only set activeMenu directly if no path found (shouldn't happen normally)
      setActiveMenu(menuId);
    }

    if (onMenuChange) {
      onMenuChange(menuId);
    }
  };

  const toggleMenu = (menuId: string) => {
    setExpandedMenus((prev) =>
      prev.includes(menuId)
        ? prev.filter((id) => id !== menuId)
        : [...prev, menuId]
    );
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
      router.replace("/landing-page");
    } catch (error) {
      console.error("Logout failed:", error);
      router.replace("/landing-page");
    }
  };

  // Get the content registry to use
  const registry = useMemo(() => {
    return contentRegistry;
  }, [contentRegistry]);

  // Function to get the appropriate page content based on current path
  const getPageContent = useCallback(() => {
    // Determine the effective path (use router pathname as fallback; never include ?query)
    const effectivePath = pathWithoutQueryAndHash(
      currentPath ||
        (typeof window !== "undefined" ? window.location.pathname : "/")
    );
    
    // Handle dashboard routes specially
    if (effectivePath === "/" || effectivePath === "/dashboard") {
      if (customDashboard) {
        const CustomDashboard = customDashboard;
        return <CustomDashboard />;
      }
      
      // Use ContentRenderer which handles both content and dashboards properly
      // It checks content first, then dashboards, then defaultContent
      return (
        <ContentRenderer
          path={effectivePath === "/dashboard" ? "/" : effectivePath}
          contentConfig={registry?.content || {}}
          dashboards={registry?.dashboards || {}}
          customContent={customContent}
          defaultContent={registry?.defaultContent}
        >
          {children}
        </ContentRenderer>
      );
    }

    // Check if there's custom content for the current active menu ID first
    if (customContent[activeMenu]) {
      const CustomComponent = customContent[activeMenu];
      return <CustomComponent />;
    }

    // Use the ContentRenderer for all other paths
    return (
      <ContentRenderer
        path={effectivePath}
        contentConfig={registry?.content || {}}
        dashboards={registry?.dashboards || {}}
        customContent={customContent}
        defaultContent={registry?.defaultContent}
      >
        {children}
      </ContentRenderer>
    );
  }, [
    currentPath,
    customDashboard,
    customContent,
    registry,
    children,
    activeMenu,
  ]);

  const renderContent = useCallback(() => {
    return getPageContent();
  }, [getPageContent]);

  return (
    <AdaptiveLayout
        menuItems={menuItems}
        activeMenu={activeMenu}
        expandedMenus={expandedMenus}
        user={user}
        applicationTitle={applicationTitle}
        onMenuChange={handleMenuChange}
        onToggleMenu={toggleMenu}
        isSidebarCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        onLogout={handleLogout}
      >
        {/* Keyed by path: the active menu is only known after the first render, and would rebuild the page. */}
        <div key={pathWithoutQueryAndHash(currentPath)} className="h-full min-h-0 flex flex-col">
          {renderContent()}
        </div>
      </AdaptiveLayout>
  );
};

export default MenuSystem;

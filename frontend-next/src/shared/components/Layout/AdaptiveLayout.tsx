import React, { useState, useEffect, useCallback, useMemo } from "react";
import { MenuItem } from "../../../app/types/menu";
import { useUIConfigContext } from "../../contexts/UIConfigContext";
import { useResponsiveLayout } from "../../hooks/useResponsiveLayout";
import { useLanguage } from "../../contexts/LanguageContext";
import {
  LayoutHeaderLeadingContext,
  type HeaderLeadingContent,
} from "../../contexts/LayoutHeaderLeadingContext";
import Sidebar from "../Navigation/Sidebar";
import HorizontalMenu from "../Navigation/HorizontalMenu";
import Header, { HeaderUserMenu } from "./Header";

interface AdaptiveLayoutProps {
  children: React.ReactNode;
  menuItems: MenuItem[];
  activeMenu: string;
  expandedMenus: string[];
  user: any;
  applicationTitle: string;
  onMenuChange: (menuId: string) => void;
  onToggleMenu: (menuId: string) => void;
  isSidebarCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onLogout?: () => void;
}

const AdaptiveLayout: React.FC<AdaptiveLayoutProps> = ({
  children,
  menuItems,
  activeMenu,
  expandedMenus,
  user,
  applicationTitle,
  onMenuChange,
  onToggleMenu,
  isSidebarCollapsed = false,
  onToggleCollapse,
  onLogout,
}) => {
  const { config } = useUIConfigContext();
  const { isRTL } = useLanguage();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showLayoutSwitchNotification, setShowLayoutSwitchNotification] =
    useState(false);
  const [headerLeadingContent, setHeaderLeadingContent] =
    useState<HeaderLeadingContent | null>(null);
  const setLeadingContent = useCallback(
    (node: HeaderLeadingContent | null) => {
      // Functional update so a stored render function is not mistaken for a React state updater.
      setHeaderLeadingContent(() => node);
    },
    []
  );
  const headerLeadingContextValue = useMemo(
    () => ({ setLeadingContent }),
    [setLeadingContent]
  );

  // Width of the page's scrollbar, so the top bar's right edge lines up with the content.
  const mainRef = React.useRef<HTMLElement>(null);
  const [mainGutter, setMainGutter] = useState(0);
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const update = () => setMainGutter(el.offsetWidth - el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  });

  // Use responsive layout hook to determine if we should switch to vertical mode
  const { shouldUseVerticalLayout, isMobile, isTablet } = useResponsiveLayout(
    config.menuLayout
  );

  // Determine the actual layout to use
  // If user prefers horizontal but screen is too small, switch to vertical
  const isHorizontalLayout =
    config.menuLayout === "horizontal" && !shouldUseVerticalLayout;

  // Show notification when layout switches automatically
  useEffect(() => {
    if (config.menuLayout === "horizontal" && shouldUseVerticalLayout) {
      setShowLayoutSwitchNotification(true);
      const timer = setTimeout(() => {
        setShowLayoutSwitchNotification(false);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [shouldUseVerticalLayout, config.menuLayout]);

  // Close mobile menu when switching layouts or when responsive layout changes
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [config.menuLayout, shouldUseVerticalLayout]);

  const handleMobileMenuToggle = () => {
    setIsMobileMenuOpen(!isMobileMenuOpen);
  };

  if (isHorizontalLayout) {
    return (
      <LayoutHeaderLeadingContext.Provider value={headerLeadingContextValue}>
      <div className="medprep-app-shell medprep-app-ui flex flex-col h-screen bg-[color:var(--app-bg)] text-[color:var(--app-text)]">
        {/* Layout Switch Notification */}
        {showLayoutSwitchNotification && (
          <div className="fixed top-4 right-4 z-50 bg-primary-600 text-white px-4 py-2 rounded-lg shadow-lg transition-all duration-300 ease-in-out">
            <div className="flex items-center space-x-2">
              <span className="text-sm font-medium">
                Layout switched to vertical for better mobile experience
              </span>
              <button
                onClick={() => setShowLayoutSwitchNotification(false)}
                className="text-white hover:text-gray-200 ml-2"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Top navbar: menu, notifications and user menu in one bar */}
        <HorizontalMenu
          menuItems={menuItems}
          activeMenu={activeMenu}
          applicationTitle={applicationTitle}
          onMenuChange={onMenuChange}
          trailing={<HeaderUserMenu user={user} onLogout={onLogout} onBar />}
          endInset={mainGutter}
        />

        {/* Page-specific header content (only when a page provides it) */}
        {headerLeadingContent ? (
          <div className="shrink-0 border-b border-[color:var(--app-border)] bg-[color:var(--app-surface)] px-4 py-2">
            {typeof headerLeadingContent === "function"
              ? (headerLeadingContent as () => React.ReactNode)()
              : headerLeadingContent}
          </div>
        ) : null}

        {/* Main Content */}
        <main
          ref={mainRef}
          className="medprep-app-ui flex min-h-0 flex-1 flex-col overflow-y-auto p-2.5 bg-[color:var(--app-surface)] text-[color:var(--app-text)]"
        >
          {children}
        </main>
      </div>
      </LayoutHeaderLeadingContext.Provider>
    );
  }

  // Vertical Layout (existing sidebar layout)
  return (
    <LayoutHeaderLeadingContext.Provider value={headerLeadingContextValue}>
    <div
      className={`medprep-app-shell medprep-app-ui flex h-screen bg-[color:var(--app-bg)] text-[color:var(--app-text)] ${
        isRTL ? "flex-row-reverse" : ""
      }`}
    >
      {/* Layout Switch Notification */}
      {showLayoutSwitchNotification && (
        <div className="fixed top-4 right-4 z-50 bg-primary-600 text-white px-4 py-2 rounded-lg shadow-lg transition-all duration-300 ease-in-out">
          <div className="flex items-center space-x-2">
            <span className="text-sm font-medium">
              Layout switched to vertical for better mobile experience
            </span>
            <button
              onClick={() => setShowLayoutSwitchNotification(false)}
              className="text-white hover:text-gray-200 ml-2"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Desktop Sidebar - Show on desktop or when forced to vertical mode */}
      <div className={`${isMobile ? "hidden" : "block"}`}>
        <Sidebar
          menuItems={menuItems}
          activeMenu={activeMenu}
          expandedMenus={expandedMenus}
          user={user}
          applicationTitle={applicationTitle}
          onMenuChange={onMenuChange}
          onToggleMenu={onToggleMenu}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={onToggleCollapse}
        />
      </div>

      {/* Mobile Sidebar Overlay */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-black bg-opacity-50"
            onClick={handleMobileMenuToggle}
          />
          <div
            className={`fixed top-0 h-full w-64 z-50 ${
              isRTL ? "right-0" : "left-0"
            }`}
          >
            <Sidebar
              menuItems={menuItems}
              activeMenu={activeMenu}
              expandedMenus={expandedMenus}
              user={user}
              applicationTitle={applicationTitle}
              onMenuChange={onMenuChange}
              onToggleMenu={onToggleMenu}
            />
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <Header
          user={user}
          leadingContent={headerLeadingContent}
          isSidebarCollapsed={isSidebarCollapsed}
          onLogout={onLogout || (() => {})}
          onMobileMenuToggle={handleMobileMenuToggle}
          onSidebarToggle={onToggleCollapse}
        />

        {/* Content Area */}
        <main className="medprep-app-ui flex min-h-0 flex-1 flex-col overflow-y-auto p-2.5 bg-[color:var(--app-surface)] text-[color:var(--app-text)]">
          {children}
        </main>
      </div>
    </div>
    </LayoutHeaderLeadingContext.Provider>
  );
};

export default AdaptiveLayout;

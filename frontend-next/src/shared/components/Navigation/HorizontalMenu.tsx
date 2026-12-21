import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ChevronDown, Cross, Home, MoreHorizontal } from "lucide-react";
import { MenuItem } from "../../../app/types/menu";
import { NAV_SIDEBAR_SECTIONS } from "../../../app/config/navSections.config";
import { iconMap } from "../Common/IconMap";
import { useLanguage } from "../../contexts/LanguageContext";

interface HorizontalMenuProps {
  menuItems: MenuItem[];
  activeMenu: string;
  applicationTitle: string;
  onMenuChange: (menuId: string) => void;
  /** Right-hand side of the bar (notifications + user menu). */
  trailing?: React.ReactNode;
  /** Extra right padding so the bar's right edge lines up with page content (scrollbar width). */
  endInset?: number;
}

const MORE_ID = "__more__";
const ITEM_GAP = 2; // px, matches gap-0.5

const itemClass = (state: "page" | "section" | "open" | "idle") =>
  `flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors [&_svg]:stroke-[1.75] ${
    state === "page"
      ? "bg-[color:var(--color-primary-600)] text-white"
      : state === "section" || state === "open"
        ? "bg-[color:var(--sidebar-item-active)] text-[color:var(--sidebar-fg)]"
        : "text-[color:var(--sidebar-fg)] hover:bg-[color:var(--sidebar-item-hover)]"
  }`;

/**
 * Top navbar ("Navbar on the top" layout). Same items, order and colours as the
 * sidebar. Items that don't fit move into a "More" menu, so nothing is cut off.
 */
const HorizontalMenu: React.FC<HorizontalMenuProps> = ({
  menuItems,
  activeMenu,
  applicationTitle,
  onMenuChange,
  trailing,
  endInset = 0,
}) => {
  const { t, isRTL } = useLanguage();
  const [openId, setOpenId] = useState<string | null>(null);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0 });
  const [visibleCount, setVisibleCount] = useState<number>(Infinity);
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Same items and order as the sidebar sections.
  const items = useMemo(() => {
    const byId = new Map(menuItems.map((m) => [m.id, m]));
    const ordered: MenuItem[] = [];
    for (const section of NAV_SIDEBAR_SECTIONS) {
      for (const id of section.menuItemIds as readonly string[]) {
        const item = byId.get(id);
        if (item) ordered.push(item);
      }
    }
    return ordered;
  }, [menuItems]);

  const isActive = (item: MenuItem) =>
    activeMenu === item.id ||
    (item.submenu?.some((s) => s.id === activeMenu) ?? false);

  // Fit as many items as the bar allows; the rest go into "More".
  const recompute = useCallback(() => {
    const container = containerRef.current;
    const measure = measureRef.current;
    if (!container || !measure) return;
    const widths = Array.from(measure.children).map(
      (el) => (el as HTMLElement).offsetWidth
    );
    const moreWidth = widths.pop() ?? 0;
    const available = container.clientWidth;
    const total = widths.reduce((a, w) => a + w + ITEM_GAP, 0);
    if (total <= available) {
      setVisibleCount(widths.length);
      return;
    }
    let used = moreWidth;
    let count = 0;
    for (const w of widths) {
      if (used + w + ITEM_GAP > available) break;
      used += w + ITEM_GAP;
      count++;
    }
    setVisibleCount(count);
  }, []);

  useLayoutEffect(() => {
    recompute();
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(recompute);
    ro.observe(container);
    return () => ro.disconnect();
  }, [items, recompute]);

  const visible = items.slice(0, visibleCount);
  const overflow = items.slice(visibleCount);

  const closeDropdown = useCallback(() => setOpenId(null), []);

  useEffect(() => {
    if (!openId) return;
    // pointerdown in the capture phase: other menus (e.g. the user menu) cancel
    // the mouse events that follow, which left two menus open at once.
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (dropdownRef.current?.contains(target)) return;
      if (triggerRefs.current[openId]?.contains(target)) return;
      closeDropdown();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeDropdown();
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", closeDropdown);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", closeDropdown);
    };
  }, [openId, closeDropdown]);

  const toggleDropdown = (id: string, width: number) => {
    if (openId === id) return closeDropdown();
    const rect = triggerRefs.current[id]?.getBoundingClientRect();
    if (rect) {
      const anchor = isRTL ? rect.right - width : rect.left;
      const left = Math.min(Math.max(8, anchor), window.innerWidth - width - 8);
      setDropdownPos({ top: rect.bottom + 6, left });
    }
    setOpenId(id);
  };

  const go = (id: string) => {
    closeDropdown();
    onMenuChange(id);
  };

  const renderItemContent = (item: MenuItem, open: boolean) => {
    const Icon = iconMap[item.icon] || Home;
    return (
      <>
        <Icon size={17} />
        <span>{t(item.label)}</span>
        {item.navBadge === "ai" && (
          <span className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ring-1 ring-[color:var(--color-primary-400)]/50">
            {t("nav.badgeAi")}
          </span>
        )}
        {!!item.submenu?.length && (
          <ChevronDown
            size={14}
            className={`opacity-70 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          />
        )}
      </>
    );
  };

  const overflowActive = overflow.some(isActive);
  const openItem = items.find((i) => i.id === openId);
  const menuRow = (sub: MenuItem, indent = false) => {
    const SubIcon = iconMap[sub.icon] || Home;
    const subActive = activeMenu === sub.id;
    return (
      <button
        key={sub.id}
        type="button"
        role="menuitem"
        onClick={() => go(sub.id)}
        className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-start text-sm transition-colors ${
          indent ? "ps-5" : ""
        } ${
          subActive
            ? "bg-[rgba(var(--color-primary-500-rgb),0.12)] font-medium text-[color:var(--color-primary-600)]"
            : "hover:bg-[color:var(--app-elevated)]"
        }`}
      >
        <SubIcon size={16} className="shrink-0 opacity-80" />
        <span className="truncate">{t(sub.label)}</span>
      </button>
    );
  };

  return (
    <nav
      dir={isRTL ? "rtl" : "ltr"}
      className="relative z-40 shrink-0 bg-[color:var(--sidebar-bg)] text-[color:var(--sidebar-fg)]"
    >
      <div
        className="flex h-14 items-center gap-4 px-[2.625rem]"
        style={endInset ? { paddingInlineEnd: `calc(2.625rem + ${endInset}px)` } : undefined}
      >
        {/* Brand */}
        <button
          type="button"
          onClick={() => go("dashboard")}
          className="flex shrink-0 items-center gap-2.5 rounded-lg"
          aria-label={`${applicationTitle} - go to dashboard`}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[color:var(--color-primary-500)] text-white">
            <Cross className="h-4 w-4" strokeWidth={2.4} aria-hidden />
          </span>
          <span className="text-base font-bold leading-none">{applicationTitle}</span>
        </button>

        {/* Menu items */}
        <div ref={containerRef} className="relative flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden">
          {visible.map((item) => {
            const active = isActive(item);
            const hasSubmenu = !!item.submenu?.length;
            const open = openId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                ref={(el) => {
                  triggerRefs.current[item.id] = el;
                }}
                onClick={() =>
                  hasSubmenu ? toggleDropdown(item.id, 240) : go(item.id)
                }
                aria-haspopup={hasSubmenu ? "menu" : undefined}
                aria-expanded={hasSubmenu ? open : undefined}
                aria-current={active && !hasSubmenu ? "page" : undefined}
                className={itemClass(
                  active && !hasSubmenu ? "page" : active ? "section" : open ? "open" : "idle"
                )}
              >
                {renderItemContent(item, open)}
              </button>
            );
          })}

          {overflow.length > 0 && (
            <button
              type="button"
              ref={(el) => {
                triggerRefs.current[MORE_ID] = el;
              }}
              onClick={() => toggleDropdown(MORE_ID, 260)}
              aria-haspopup="menu"
              aria-expanded={openId === MORE_ID}
              className={itemClass(
                overflowActive ? "section" : openId === MORE_ID ? "open" : "idle"
              )}
            >
              <MoreHorizontal size={17} />
              <span>More</span>
              <ChevronDown
                size={14}
                className={`opacity-70 transition-transform duration-200 ${
                  openId === MORE_ID ? "rotate-180" : ""
                }`}
              />
            </button>
          )}

          {/* Hidden copy used only to measure item widths */}
          <div
            ref={measureRef}
            aria-hidden
            className="pointer-events-none invisible absolute start-0 top-0 flex gap-0.5"
          >
            {items.map((item) => (
              <span key={item.id} className={itemClass("idle")}>
                {renderItemContent(item, false)}
              </span>
            ))}
            <span className={itemClass("idle")}>
              <MoreHorizontal size={17} />
              <span>More</span>
              <ChevronDown size={14} />
            </span>
          </div>
        </div>

        {trailing && <div className="shrink-0">{trailing}</div>}
      </div>

      {/* Submenu of a bar item */}
      {openItem?.submenu?.length ? (
        <div
          ref={dropdownRef}
          role="menu"
          style={{ top: dropdownPos.top, left: dropdownPos.left }}
          className="fixed z-50 w-60 rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)] p-1.5 text-[color:var(--app-text)] shadow-lg"
        >
          {openItem.submenu.map((sub) => menuRow(sub))}
        </div>
      ) : null}

      {/* "More" menu: items that don't fit in the bar */}
      {openId === MORE_ID && overflow.length > 0 ? (
        <div
          ref={dropdownRef}
          role="menu"
          style={{ top: dropdownPos.top, left: dropdownPos.left }}
          className="fixed z-50 max-h-[calc(100vh-5rem)] w-[260px] overflow-y-auto rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)] p-1.5 text-[color:var(--app-text)] shadow-lg"
        >
          {overflow.map((item, i) =>
            item.submenu?.length ? (
              <div
                key={item.id}
                className={i > 0 ? "mt-1 border-t border-[color:var(--app-border)] pt-1" : ""}
              >
                <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--app-muted)]">
                  {t(item.label)}
                </p>
                {item.submenu.map((sub) => menuRow(sub, true))}
              </div>
            ) : (
              <div
                key={item.id}
                className={
                  i > 0 && overflow[i - 1].submenu?.length
                    ? "mt-1 border-t border-[color:var(--app-border)] pt-1"
                    : ""
                }
              >
                {menuRow(item)}
              </div>
            )
          )}
        </div>
      ) : null}
    </nav>
  );
};

export default HorizontalMenu;

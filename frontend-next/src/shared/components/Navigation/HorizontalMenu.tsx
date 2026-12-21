import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Cross, Home } from "lucide-react";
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
}

/**
 * Top navbar ("Navbar on the top" layout). Same items, order and colours as the
 * sidebar; items that don't fit scroll sideways with arrow buttons.
 */
const HorizontalMenu: React.FC<HorizontalMenuProps> = ({
  menuItems,
  activeMenu,
  applicationTitle,
  onMenuChange,
  trailing,
}) => {
  const { t, isRTL } = useLanguage();
  const [openId, setOpenId] = useState<string | null>(null);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0 });
  const [canScroll, setCanScroll] = useState({ left: false, right: false });
  const scrollRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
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

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    setCanScroll({ left: pos > 2, right: pos < max - 2 });
  }, []);

  useLayoutEffect(() => {
    updateScrollState();
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items, updateScrollState]);

  // Keep the active item in view.
  useEffect(() => {
    const active = items.find(isActive);
    const btn = active ? itemRefs.current[active.id] : null;
    btn?.scrollIntoView({ block: "nearest", inline: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMenu, items]);

  const closeDropdown = useCallback(() => setOpenId(null), []);

  useEffect(() => {
    if (!openId) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (dropdownRef.current?.contains(target)) return;
      if (itemRefs.current[openId]?.contains(target)) return;
      closeDropdown();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeDropdown();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", closeDropdown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", closeDropdown);
    };
  }, [openId, closeDropdown]);

  const handleItemClick = (item: MenuItem) => {
    if (item.submenu?.length) {
      if (openId === item.id) return closeDropdown();
      const rect = itemRefs.current[item.id]?.getBoundingClientRect();
      if (rect) {
        const width = 240;
        const left = Math.min(rect.left, window.innerWidth - width - 8);
        setDropdownPos({ top: rect.bottom + 6, left: Math.max(8, left) });
      }
      setOpenId(item.id);
    } else {
      closeDropdown();
      onMenuChange(item.id);
    }
  };

  const scrollBy = (dir: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    closeDropdown();
    el.scrollBy({ left: dir * el.clientWidth * 0.6 * (isRTL ? -1 : 1), behavior: "smooth" });
  };

  const openItem = items.find((i) => i.id === openId);

  const arrowClass =
    "flex h-7 w-7 items-center justify-center rounded-full bg-[color:var(--sidebar-bg)] text-[color:var(--sidebar-fg)] shadow-md ring-1 ring-[color:var(--sidebar-border)] hover:bg-[color:var(--sidebar-item-hover)] transition-colors";
  // Solid behind the arrow, fading out over the items so nothing shows through it.
  const fade = (side: "start" | "end") => {
    const toRight = (side === "start") !== isRTL;
    return `pointer-events-none absolute inset-y-0 z-10 flex w-14 items-center ${
      side === "start" ? "start-0 justify-start" : "end-0 justify-end"
    } from-[color:var(--sidebar-bg)] from-40% to-transparent ${
      toRight ? "bg-gradient-to-r" : "bg-gradient-to-l"
    }`;
  };

  return (
    <nav
      dir={isRTL ? "rtl" : "ltr"}
      className="relative z-40 shrink-0 border-b bg-[color:var(--sidebar-bg)] text-[color:var(--sidebar-fg)] border-[color:var(--sidebar-border)] shadow-sm"
    >
      <div className="flex h-14 items-center gap-3 px-4">
        {/* Brand */}
        <div className="flex shrink-0 items-center gap-2.5 pe-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[color:var(--color-primary-500)] text-white shadow-sm">
            <Cross className="h-4 w-4" strokeWidth={2.4} aria-hidden />
          </div>
          <span className="text-base font-bold leading-none">{applicationTitle}</span>
        </div>

        <div className="h-6 w-px shrink-0 bg-[color:var(--sidebar-border)]" aria-hidden />

        {/* Menu items */}
        <div className="relative min-w-0 flex-1">
          {canScroll.left && (
            <div className={fade("start")}>
              <button
                type="button"
                onClick={() => scrollBy(-1)}
                className={`${arrowClass} pointer-events-auto`}
                aria-label="Scroll menu back"
              >
                {isRTL ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
              </button>
            </div>
          )}
          <div
            ref={scrollRef}
            onScroll={() => {
              updateScrollState();
              if (openId) closeDropdown();
            }}
            className="flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {items.map((item) => {
              const Icon = iconMap[item.icon] || Home;
              const active = isActive(item);
              const hasSubmenu = !!item.submenu?.length;
              const open = openId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  ref={(el) => {
                    itemRefs.current[item.id] = el;
                  }}
                  onClick={() => handleItemClick(item)}
                  aria-haspopup={hasSubmenu ? "menu" : undefined}
                  aria-expanded={hasSubmenu ? open : undefined}
                  aria-current={active && !hasSubmenu ? "page" : undefined}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors [&_svg]:stroke-[1.75] ${
                    active && !hasSubmenu
                      ? "bg-[color:var(--color-primary-600)] text-white shadow-sm"
                      : active || open
                        ? "bg-[color:var(--sidebar-item-active)] text-[color:var(--sidebar-fg)]"
                        : "text-[color:var(--sidebar-fg)]/95 hover:bg-[color:var(--sidebar-item-hover)]"
                  }`}
                >
                  <Icon size={17} />
                  <span>{t(item.label)}</span>
                  {item.navBadge === "ai" && (
                    <span className="rounded-full bg-[color:var(--color-primary-400)]/20 px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-[color:var(--color-primary-400)]/40">
                      {t("nav.badgeAi")}
                    </span>
                  )}
                  {hasSubmenu && (
                    <ChevronDown
                      size={14}
                      className={`text-[color:var(--sidebar-muted)] transition-transform duration-200 ${
                        open ? "rotate-180" : ""
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
          {canScroll.right && (
            <div className={fade("end")}>
              <button
                type="button"
                onClick={() => scrollBy(1)}
                className={`${arrowClass} pointer-events-auto`}
                aria-label="Scroll menu forward"
              >
                {isRTL ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
              </button>
            </div>
          )}
        </div>

        {trailing && <div className="shrink-0 ps-1">{trailing}</div>}
      </div>

      {/* Submenu */}
      {openItem?.submenu?.length ? (
        <div
          ref={dropdownRef}
          role="menu"
          style={{ top: dropdownPos.top, left: dropdownPos.left }}
          className="fixed z-50 w-60 overflow-hidden rounded-xl border border-[color:var(--app-border)] bg-[color:var(--app-surface)] p-1.5 text-[color:var(--app-text)] shadow-xl"
        >
          {openItem.submenu.map((sub) => {
            const SubIcon = iconMap[sub.icon] || Home;
            const subActive = activeMenu === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  closeDropdown();
                  onMenuChange(sub.id);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-start text-sm transition-colors ${
                  subActive
                    ? "bg-[rgba(var(--color-primary-500-rgb),0.12)] font-medium text-[color:var(--color-primary-600)]"
                    : "hover:bg-[color:var(--app-elevated)]"
                }`}
              >
                <SubIcon size={16} className="shrink-0 opacity-80" />
                <span className="truncate">{t(sub.label)}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </nav>
  );
};

export default HorizontalMenu;

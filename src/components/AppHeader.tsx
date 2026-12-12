import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Avatar } from '@heroui/react';
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  Calculator,
  ChevronDown,
  Code2,
  FlaskConical,
  Library,
  LogOut,
  Menu,
  PlugZap,
  Settings,
  X,
} from 'lucide-react';
import type { User } from '@firebase/auth';
import type { AppRoute } from './HomePage';
import { KestrelLogo } from './KestrelLogo';
import { RecentSignalsMenu } from './RecentSignalsMenu';
import type { DeepSignalResult } from '../types/trading';

type MenuGroup = 'products' | 'docs' | 'resources' | 'account';
type SectionGroup = Exclude<MenuGroup, 'account'>;

interface MenuItem {
  label: string;
  icon: React.ReactNode;
  route?: AppRoute;
  action?: 'settings' | 'mt5' | 'signOut';
}

interface AppHeaderProps {
  route: AppRoute;
  user: User | null;
  signals: DeepSignalResult[];
  mt5Connected: boolean;
  neonConnected: boolean;
  onNavigate: (route: AppRoute) => void;
  onSelectSignal: (signal: DeepSignalResult) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenSettings: () => void;
  onOpenMt5: () => void;
}

const PRODUCTS: MenuItem[] = [
  { label: 'Signal Desk', icon: <Activity />, route: 'desk' },
  { label: 'Risk & Sizer', icon: <Calculator />, route: 'risk' },
  { label: 'Journal', icon: <BookOpen />, route: 'journal' },
  { label: 'Backtest', icon: <FlaskConical />, route: 'backtest' },
];

const DOCS: MenuItem[] = [
  { label: 'RAG Knowledge Base', icon: <Library />, route: 'knowledge' },
  { label: 'Architecture Blueprints', icon: <Code2 />, route: 'deliverables' },
];

const NAV_ITEMS: Record<SectionGroup, MenuItem[]> = {
  products: PRODUCTS,
  docs: DOCS,
  resources: [
    { label: 'Settings', icon: <Settings />, action: 'settings' },
    { label: 'MT5 Terminal', icon: <PlugZap />, action: 'mt5' },
  ],
};

const SECTION_LABELS: Record<SectionGroup, string> = {
  products: 'Products',
  docs: 'Docs',
  resources: 'Resources',
};

const ACTIVE_NAV_DOT_ID = 'kestrel-active-nav-dot';

export const AppHeader: React.FC<AppHeaderProps> = ({
  route,
  user,
  signals,
  mt5Connected,
  neonConnected,
  onNavigate,
  onSelectSignal,
  onSignIn,
  onSignOut,
  onOpenSettings,
  onOpenMt5,
}) => {
  const prefersReduced = useReducedMotion();
  const [activeMenu, setActiveMenu] = useState<MenuGroup | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSection, setMobileSection] = useState<SectionGroup | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const mobileToggleRef = useRef<HTMLButtonElement | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerRefs = useRef<Record<MenuGroup, HTMLButtonElement | null>>({
    products: null,
    docs: null,
    resources: null,
    account: null,
  });

  const clearHoverTimer = useCallback(() => {
    if (hoverTimer.current) {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
  }, []);

  const closeMenus = useCallback(() => {
    clearHoverTimer();
    setActiveMenu(null);
    setMobileOpen(false);
    setMobileSection(null);
  }, [clearHoverTimer]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 16);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    closeMenus();
  }, [route, closeMenus]);

  useEffect(() => {
    if (!activeMenu && !mobileOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !navRef.current?.contains(event.target)) {
        closeMenus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [activeMenu, mobileOpen, closeMenus]);

  useEffect(() => {
    if (!activeMenu && !mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      const currentMenu = activeMenu;
      const wasMobileOpen = mobileOpen;
      closeMenus();
      if (currentMenu) triggerRefs.current[currentMenu]?.focus();
      else if (wasMobileOpen) mobileToggleRef.current?.focus();
      else triggerRefs.current.products?.focus();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeMenu, mobileOpen, closeMenus]);

  useEffect(() => () => clearHoverTimer(), [clearHoverTimer]);

  const isProductsActive = PRODUCTS.some((item) => item.route === route);
  const isDocsActive = DOCS.some((item) => item.route === route);

  const navigateTo = (nextRoute: AppRoute) => {
    closeMenus();
    onNavigate(nextRoute);
  };

  const openAction = (action: MenuItem['action']) => {
    closeMenus();
    if (action === 'settings') onOpenSettings();
    if (action === 'mt5') onOpenMt5();
    if (action === 'signOut') onSignOut();
  };

  const toggleMenu = (group: MenuGroup) => {
    clearHoverTimer();
    setActiveMenu((current) => current === group ? null : group);
    setMobileOpen(false);
  };

  const openMenuOnHover = (group: MenuGroup) => {
    if (!window.matchMedia('(min-width: 900px)').matches) return;
    clearHoverTimer();
    hoverTimer.current = setTimeout(() => setActiveMenu(group), 120);
  };

  const closeMenuOnHover = () => {
    if (!window.matchMedia('(min-width: 900px)').matches) return;
    clearHoverTimer();
    hoverTimer.current = setTimeout(() => setActiveMenu(null), 120);
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') || []
    );
    if (!items.length) return;
    event.preventDefault();
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? items.length - 1
        : event.key === 'ArrowDown'
          ? (currentIndex + 1) % items.length
          : (currentIndex <= 0 ? items.length - 1 : currentIndex - 1);
    items[nextIndex]?.focus();
  };

  const isRouteActive = (item: MenuItem) => item.route === route;

  const renderMenuItem = (item: MenuItem) => (
    <button
      key={item.label}
      type="button"
      role="menuitem"
      className="k-nav-panel-item"
      aria-current={isRouteActive(item) ? 'page' : undefined}
      onClick={() => item.route ? navigateTo(item.route) : openAction(item.action)}
    >
      <span className="k-nav-item-icon" aria-hidden="true">{item.icon}</span>
      <span>{item.label}</span>
      {isRouteActive(item) && <span className="k-nav-item-current" aria-label="Current page" />}
    </button>
  );

  const renderDesktopMenu = (group: SectionGroup, active: boolean) => {
    const open = activeMenu === group;
    const panelId = `k-nav-${group}-menu`;
    return (
      <div
        key={group}
        className={`k-nav-dropdown ${group === 'resources' ? 'k-nav-dropdown--right' : ''}`}
        onMouseEnter={() => openMenuOnHover(group)}
        onMouseLeave={closeMenuOnHover}
      >
        <button
          ref={(element) => { triggerRefs.current[group] = element; }}
          type="button"
          className={`k-nav-link ${open || active ? 'is-active' : ''}`}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => toggleMenu(group)}
          onFocus={() => clearHoverTimer()}
        >
          <span>{SECTION_LABELS[group]}</span>
          <ChevronDown className={`k-nav-chevron ${open ? 'is-open' : ''}`} aria-hidden="true" />
          {active && (
            <motion.span
              className="k-nav-active-dot"
              layoutId={prefersReduced ? undefined : ACTIVE_NAV_DOT_ID}
              initial={false}
              animate={{ opacity: 1 }}
              transition={{ opacity: { duration: 0.15 }, layout: { duration: 0.18 } }}
            />
          )}
        </button>
        <AnimatePresence>
          {open && (
            <motion.div
              ref={menuRef}
              id={panelId}
              role="menu"
              aria-label={`${SECTION_LABELS[group]} menu`}
              className="k-nav-panel-wrap"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onMouseEnter={clearHoverTimer}
              onMouseLeave={closeMenuOnHover}
              onKeyDown={handleMenuKeyDown}
            >
              <div className="k-nav-panel">
                {NAV_ITEMS[group].map(renderMenuItem)}
                {group === 'resources' && (
                  <div className="k-nav-panel-status" role="none">
                    <span><i className={`k-nav-status-dot ${mt5Connected ? 'is-connected' : ''}`} />MT5 {mt5Connected ? 'Connected' : 'Offline'}</span>
                    <span><i className={`k-nav-status-dot ${neonConnected ? 'is-connected' : ''}`} />Neon {neonConnected ? 'Connected' : 'Offline'}</span>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  const renderMobileSection = (group: SectionGroup) => {
    const expanded = mobileSection === group;
    const sectionId = `k-nav-mobile-${group}`;
    return (
      <section className="k-nav-mobile-section" key={group}>
        <button
          type="button"
          className="k-nav-mobile-heading"
          aria-expanded={expanded}
          aria-controls={sectionId}
          onClick={() => setMobileSection((current) => current === group ? null : group)}
        >
          <span>{SECTION_LABELS[group]}</span>
          <ChevronDown className={`k-nav-chevron ${expanded ? 'is-open' : ''}`} aria-hidden="true" />
        </button>
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              id={sectionId}
              className="k-nav-mobile-items"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={prefersReduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {NAV_ITEMS[group].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className="k-nav-mobile-item"
                  aria-current={isRouteActive(item) ? 'page' : undefined}
                  onClick={() => item.route ? navigateTo(item.route) : openAction(item.action)}
                >
                  <span className="k-nav-item-icon" aria-hidden="true">{item.icon}</span>
                  <span>{item.label}</span>
                  {isRouteActive(item) && <span className="k-nav-item-current" aria-label="Current page" />}
                </button>
              ))}
              {group === 'resources' && (
                <div className="k-nav-mobile-status">
                  <span><i className={`k-nav-status-dot ${mt5Connected ? 'is-connected' : ''}`} />MT5 {mt5Connected ? 'Connected' : 'Offline'}</span>
                  <span><i className={`k-nav-status-dot ${neonConnected ? 'is-connected' : ''}`} />Neon {neonConnected ? 'Connected' : 'Offline'}</span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    );
  };

  const initials = (user?.displayName || user?.email || 'U').slice(0, 1).toUpperCase();
  const userLabel = user?.displayName || user?.email || 'Account';

  return (
    <motion.header
      ref={navRef}
      className="k-nav"
      data-scrolled={scrolled}
    >
      <div className="k-nav-bar">
        <a
          href="/"
          className="k-nav-brand"
          aria-label="Kestrel Desk home"
          onClick={(event) => {
            event.preventDefault();
            navigateTo('home');
          }}
        >
          <KestrelLogo size="sm" />
        </a>

        <nav aria-label="Main" className="k-nav-center">
          {renderDesktopMenu('products', isProductsActive)}
          {renderDesktopMenu('docs', isDocsActive)}
          {renderDesktopMenu('resources', false)}
          <a
            href="#enterprise"
            className="k-nav-link"
            onClick={() => closeMenus()}
          >
            Enterprise
            {/* TODO: Point Enterprise to a contact or pricing page once available. */}
          </a>
        </nav>

        <div className="k-nav-right">
          <div className="k-nav-statuses" aria-label="Connection status">
            <span title={`MT5 ${mt5Connected ? 'connected' : 'offline'}`} aria-label={`MT5 ${mt5Connected ? 'connected' : 'offline'}`}>
              <i className={`k-nav-status-dot ${mt5Connected ? 'is-connected' : ''}`} />
            </span>
            <span title={`Neon ${neonConnected ? 'connected' : 'offline'}`} aria-label={`Neon ${neonConnected ? 'connected' : 'offline'}`}>
              <i className={`k-nav-status-dot ${neonConnected ? 'is-connected' : ''}`} />
            </span>
          </div>

          <RecentSignalsMenu
            signals={signals}
            route={route}
            onSelect={onSelectSignal}
            onViewAll={() => navigateTo('desk')}
          />

          {user && (
            <div className="k-nav-dropdown k-nav-dropdown--right k-nav-account">
              <button
                ref={(element) => { triggerRefs.current.account = element; }}
                type="button"
                className="k-nav-avatar-trigger"
                aria-label={`Open account menu for ${userLabel}`}
                aria-haspopup="menu"
                aria-expanded={activeMenu === 'account'}
                aria-controls="k-nav-account-menu"
                onClick={() => toggleMenu('account')}
              >
                <Avatar size="sm" color="accent">
                  <Avatar.Fallback>{initials}</Avatar.Fallback>
                </Avatar>
                <ChevronDown className={`k-nav-chevron ${activeMenu === 'account' ? 'is-open' : ''}`} aria-hidden="true" />
              </button>
              <AnimatePresence>
                {activeMenu === 'account' && (
                  <motion.div
                    ref={menuRef}
                    id="k-nav-account-menu"
                    role="menu"
                    aria-label="Account menu"
                    className="k-nav-panel-wrap"
                    initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                    exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    onKeyDown={handleMenuKeyDown}
                  >
                    <div className="k-nav-panel">
                      <div className="k-nav-account-label" role="none">{userLabel}</div>
                      <button type="button" role="menuitem" className="k-nav-panel-item" onClick={() => openAction('signOut')}>
                        <span className="k-nav-item-icon" aria-hidden="true"><LogOut /></span>
                        Sign out
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <button
            type="button"
            className="k-nav-cta"
            onClick={() => user ? navigateTo('desk') : onSignIn()}
          >
            {user ? 'Open Desk' : 'Get started'}
          </button>

          <button
            ref={mobileToggleRef}
            type="button"
            className="k-nav-mobile-toggle"
            aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileOpen}
            aria-controls="k-nav-mobile-drawer"
            onClick={() => {
              clearHoverTimer();
              setActiveMenu(null);
              setMobileSection(null);
              setMobileOpen((open) => !open);
            }}
          >
            {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {mobileOpen && (
          <motion.div
            id="k-nav-mobile-drawer"
            className="k-nav-mobile"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            layout={!prefersReduced}
          >
            {renderMobileSection('products')}
            {renderMobileSection('docs')}
            {renderMobileSection('resources')}
            <a href="#enterprise" className="k-nav-mobile-heading" onClick={() => closeMenus()}>
              Enterprise <ArrowUpRight aria-hidden="true" />
            </a>
            {user && (
              <button type="button" className="k-nav-mobile-item" onClick={() => openAction('signOut')}>
                <span className="k-nav-item-icon" aria-hidden="true"><LogOut /></span>
                Sign out · {userLabel}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
};

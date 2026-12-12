import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { DeepSignalResult } from '../types/trading';
import type { AppRoute } from './HomePage';
import { SignalGrid } from './SignalGrid';

interface RecentSignalsProps {
  signals: DeepSignalResult[];
  route: AppRoute;
  onSelect: (signal: DeepSignalResult) => void;
  onViewAll: () => void;
}

const SIGNALS_PANEL_ID = 'k-nav-recent-signals';

export const RecentSignalsMenu: React.FC<RecentSignalsProps> = ({
  signals,
  route,
  onSelect,
  onViewAll,
}) => {
  const prefersReduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  useEffect(() => {
    close(false);
  }, [route, close]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLButtonElement>('.k-signal-panel-close')?.focus();
    });
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (containerRef.current?.contains(event.target) || panelRef.current?.contains(event.target)) return;
      close();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, close]);

  const selectSignal = (signal: DeepSignalResult) => {
    close(false);
    onSelect(signal);
  };
  const viewAll = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    close(false);
    onViewAll();
  };

  const panel = typeof document !== 'undefined'
    ? createPortal(
      <AnimatePresence>
        {open && (
          <motion.div
            className="k-signal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(event) => {
              if (event.target === event.currentTarget) close();
            }}
          >
            <motion.section
              ref={panelRef}
              id={SIGNALS_PANEL_ID}
              className="k-signal-panel"
              role="region"
              aria-label="Recent signals"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
              animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              onClick={(event) => event.stopPropagation()}
            >
              <header className="k-signal-panel-header">
                <div>
                  <h2>Recent signals</h2>
                  <p>{signals.length} total signals</p>
                </div>
                <div className="k-signal-panel-actions">
                  <a href="/desk" className="k-signal-view-all" onClick={viewAll}>View all</a>
                  <button
                    type="button"
                    className="k-signal-panel-close"
                    aria-label="Close recent signals"
                    onClick={() => close()}
                  >
                    <X aria-hidden="true" />
                  </button>
                </div>
              </header>
              <SignalGrid signals={signals} onSelect={selectSignal} />
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body
    )
    : null;

  return (
    <div ref={containerRef} className="k-recent-signals-menu">
      <button
        ref={triggerRef}
        type="button"
        className="k-nav-signals-trigger"
        aria-label={`Recent signals, ${signals.length} items`}
        aria-expanded={open}
        aria-controls={SIGNALS_PANEL_ID}
        onClick={() => setOpen((current) => !current)}
      >
        <Activity aria-hidden="true" />
        <span className="k-nav-signals-label">Signals</span>
        <span className="k-nav-signals-count" aria-hidden="true">{signals.length}</span>
      </button>
      {panel}
    </div>
  );
};

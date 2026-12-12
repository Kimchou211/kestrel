import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { DeepSignalResult } from '../types/trading';
import { RecentSignalCard } from './SignalCard';

interface SignalGridProps {
  signals: DeepSignalResult[];
  onSelect: (signal: DeepSignalResult) => void;
}

type PageItem = number | 'start-ellipsis' | 'end-ellipsis';

const PAGE_SIZE = 12;

const getPageItems = (currentPage: number, totalPages: number): PageItem[] => {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  if (currentPage <= 3) {
    return [1, 2, 3, 4, 'end-ellipsis', totalPages];
  }
  if (currentPage >= totalPages - 2) {
    return [1, 'start-ellipsis', totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, 'start-ellipsis', currentPage - 1, currentPage, currentPage + 1, 'end-ellipsis', totalPages];
};

export const SignalGrid: React.FC<SignalGridProps> = ({ signals, onSelect }) => {
  const prefersReduced = useReducedMotion();
  const [page, setPage] = useState(1);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const totalPages = Math.ceil(signals.length / PAGE_SIZE);
  const startIndex = (page - 1) * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, signals.length);
  const pageSignals = signals.slice(startIndex, endIndex);

  useEffect(() => {
    setPage(1);
  }, [signals]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [page]);

  if (signals.length === 0) {
    return (
      <div className="k-signal-grid-empty">
        <Inbox aria-hidden="true" />
        <p>No analysis history yet.</p>
      </div>
    );
  }

  const goToPage = (nextPage: number) => {
    setPage(Math.max(1, Math.min(nextPage, totalPages)));
  };

  return (
    <div className="k-signal-grid-layout">
      <div className="k-signal-grid-scroll" ref={scrollRef}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={page}
            className="k-signal-grid"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{
              duration: 0.2,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            {pageSignals.map((signal, index) => (
              <motion.div
                key={signal.id}
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
                animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                transition={{
                  duration: 0.2,
                  delay: prefersReduced ? 0 : index * 0.035,
                  ease: [0.16, 1, 0.3, 1],
                }}
              >
                <RecentSignalCard signal={signal} onSelect={onSelect} />
              </motion.div>
            ))}
          </motion.div>
        </AnimatePresence>
      </div>

      <footer className="k-signal-grid-footer">
        <p className="k-signal-grid-range">
          Showing <strong>{startIndex + 1}</strong> to <strong>{endIndex}</strong> of <strong>{signals.length}</strong>
        </p>
        <nav className="k-signal-pagination" aria-label="Recent signal pages">
          <button
            type="button"
            className="k-signal-page-button"
            aria-label="Previous page"
            disabled={page === 1}
            onClick={() => goToPage(page - 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          {getPageItems(page, totalPages).map((item) => typeof item === 'number' ? (
            <button
              key={item}
              type="button"
              className={`k-signal-page-button ${page === item ? 'is-current' : ''}`}
              aria-label={`Page ${item}`}
              aria-current={page === item ? 'page' : undefined}
              onClick={() => goToPage(item)}
            >
              {item}
            </button>
          ) : (
            <span className="k-signal-page-ellipsis" key={item} aria-hidden="true">…</span>
          ))}
          <button
            type="button"
            className="k-signal-page-button"
            aria-label="Next page"
            disabled={page === totalPages}
            onClick={() => goToPage(page + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </nav>
      </footer>
    </div>
  );
};

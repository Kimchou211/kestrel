import React, { useEffect, useState } from 'react';
import { Button, Card, Chip, Skeleton, Tooltip, toast } from '@heroui/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Ban,
  BellRing,
  BookPlus,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { DeepSignalResult } from '../types/trading';
import { SYMBOL_SPECS_CLIENT } from '../data/symbols';

interface RecentSignalCardProps {
  signal: DeepSignalResult;
  onSelect: (signal: DeepSignalResult) => void;
}

const timeframeDetails = (timeframe: string): { value: number; unit: string } | undefined => {
  const match = timeframe.trim().match(/^(?:(\d+(?:\.\d+)?)([mhdw])|([mhdw])(\d+(?:\.\d+)?))$/i);
  if (!match) return undefined;
  return match[1]
    ? { value: Number(match[1]), unit: match[2].toLowerCase() }
    : { value: Number(match[4]), unit: match[3].toLowerCase() };
};

const timeframeMinutes = (timeframe: string): number | undefined => {
  const details = timeframeDetails(timeframe);
  if (!details) return undefined;
  const multiplier = details.unit === 'm' ? 1 : details.unit === 'h' ? 60 : details.unit === 'd' ? 1440 : 10080;
  return details.value * multiplier;
};

const displayTimeframe = (timeframe: string): string => {
  const details = timeframeDetails(timeframe);
  return details ? `${details.value}${details.unit}` : timeframe;
};

const styleBadge = (signal: DeepSignalResult) => {
  const minutes = timeframeMinutes(signal.primaryTimeframe);
  const label = minutes === undefined
    ? signal.style.toUpperCase()
    : minutes >= 240
      ? 'SWING'
      : minutes >= 15 && minutes <= 60
        ? 'INTRADAY'
        : signal.style.toUpperCase();
  const timeframe = displayTimeframe(signal.primaryTimeframe).toUpperCase();
  return `${label}${timeframe ? ` (${timeframe})` : ''}`;
};

const formatSignalPrice = (symbol: string, value: number): string | null => {
  if (!Number.isFinite(value)) return null;
  const precision = symbol.toUpperCase() === 'BTCUSDT'
    ? 2
    : SYMBOL_SPECS_CLIENT[symbol]?.digits;
  return new Intl.NumberFormat('en-US', {
    ...(precision === undefined
      ? { maximumFractionDigits: 8 }
      : { minimumFractionDigits: precision, maximumFractionDigits: precision }),
  }).format(value);
};

const formatSignalDate = (value: string): { date: string; time: string } | null => {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const formattedDate = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
  const formattedTime = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
  }).format(date);
  return { date: formattedDate, time: formattedTime };
};

const signalOutcome = (signal: DeepSignalResult) => {
  switch (signal.status) {
    case 'HIT_TP':
      return { label: 'TP Hit', className: 'is-tp' };
    case 'HIT_SL':
      return { label: 'SL Hit', className: 'is-sl' };
    case 'INVALIDATED':
      return { label: 'Invalidated', className: 'is-invalidated' };
    case 'ACTIVE':
      return { label: 'Running', className: 'is-running' };
    default:
      return null;
  }
};

const SignalCoin: React.FC<{ symbol: string }> = ({ symbol }) => {
  const isGold = symbol.toUpperCase().startsWith('XAU');
  const isBitcoin = symbol.toUpperCase().startsWith('BTC');
  const glyph = isGold ? 'Au' : isBitcoin ? '₿' : symbol.slice(0, 1).toUpperCase();
  return (
    <svg
      className={`k-signal-coin ${isGold ? 'is-gold' : isBitcoin ? 'is-bitcoin' : ''}`}
      viewBox="0 0 40 40"
      aria-hidden="true"
    >
      <circle cx="20" cy="20" r="18.5" />
      <circle className="k-signal-coin-inner" cx="20" cy="20" r="14" />
      <text x="20" y="24">{glyph}</text>
    </svg>
  );
};

export const RecentSignalCard: React.FC<RecentSignalCardProps> = ({ signal, onSelect }) => {
  const prefersReduced = useReducedMotion();
  const cautions = Array.isArray(signal.cautionTags)
    ? signal.cautionTags.filter((caution) => caution.trim().length > 0)
    : [];
  const [cautionsExpanded, setCautionsExpanded] = useState(cautions.length <= 2);

  useEffect(() => {
    setCautionsExpanded(cautions.length <= 2);
  }, [signal.id, cautions.length]);

  const isBuy = signal.direction === 'BUY';
  const isSell = signal.direction === 'SELL';
  const directionLabel = isBuy ? 'BUY' : isSell ? 'SELL' : 'NO TRADE';
  const directionClass = isBuy ? 'is-buy' : isSell ? 'is-sell' : 'is-neutral';
  const source = signal.llmModel || signal.llmProvider;
  const sourceLabel = source?.toLowerCase() === 'desk' ? 'DESK' : source;
  const timeframe = displayTimeframe(signal.primaryTimeframe);
  const timeframeInMinutes = timeframeMinutes(signal.primaryTimeframe);
  const outcome = signalOutcome(signal);
  const entry = formatSignalPrice(signal.symbol, signal.entry);
  const target1 = formatSignalPrice(signal.symbol, signal.takeProfit1);
  const target2 = formatSignalPrice(signal.symbol, signal.takeProfit2);
  const stop = formatSignalPrice(signal.symbol, signal.stopLoss);
  const openedAt = formatSignalDate(signal.createdAt);
  const articleLabel = [
    `${signal.symbol} ${directionLabel}`,
    signal.primaryTimeframe,
    outcome?.label,
  ].filter(Boolean).join(', ');

  return (
    <article
      className={`k-signal-card ${isBuy ? 'k-signal-card--buy' : isSell ? 'k-signal-card--sell' : ''}`}
      aria-label={articleLabel}
    >
      <button
        type="button"
        className="k-signal-card-select"
        aria-label={`Open ${articleLabel}`}
        onClick={() => onSelect(signal)}
      />
      <div className="k-signal-card-content">
        <div className="k-signal-card-heading">
          <div className="k-signal-asset">
            <SignalCoin symbol={signal.symbol} />
            <div className="k-signal-asset-copy">
              <h3>{signal.symbol}</h3>
              {signal.primaryTimeframe && (
                <p>{timeframe}</p>
              )}
            </div>
          </div>
          {signal.style && (
            <span className={`k-signal-style ${timeframeInMinutes !== undefined && timeframeInMinutes >= 240 ? 'is-swing' : ''}`}>
              {styleBadge(signal)}
            </span>
          )}
        </div>

        <div className="k-signal-direction">
          <span className={`k-signal-direction-pill ${directionClass}`}>
            <i aria-hidden="true" />
            {directionLabel}
          </span>
          {sourceLabel && (
            <span className={`k-signal-source ${sourceLabel === 'DESK' ? 'is-desk' : ''}`}>
              {sourceLabel}
            </span>
          )}
        </div>

        {(entry || target1 || target2 || stop) && (
          <div className="k-signal-price-list">
            {entry && (
              <div className="k-signal-price-row">
                <span>Entry</span>
                <strong>{entry}</strong>
              </div>
            )}
            {(target1 || target2) && (
              <div className="k-signal-price-row">
                <span>Target</span>
                <strong className="is-target">
                  {target1 && <span>TP1 {target1}</span>}
                  {target2 && <span>TP2 {target2}</span>}
                </strong>
              </div>
            )}
            {stop && (
              <div className="k-signal-price-row">
                <span>Stop</span>
                <strong className="is-stop">{stop}</strong>
              </div>
            )}
          </div>
        )}

        {cautions.length > 0 && (
          <div className="k-signal-cautions">
            <button
              type="button"
              className="k-signal-cautions-toggle"
              aria-expanded={cautionsExpanded}
              onClick={(event) => {
                event.stopPropagation();
                setCautionsExpanded((expanded) => !expanded);
              }}
            >
              {cautionsExpanded ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
              {cautionsExpanded ? 'Hide' : 'Show'} {cautions.length} cautions
            </button>
            <AnimatePresence initial={false}>
              {cautionsExpanded && (
                <motion.div
                  className={`k-signal-caution-list ${cautions.length > 2 ? 'is-long' : ''}`}
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  animate={prefersReduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  layout={!prefersReduced}
                >
                  {(cautions.length > 2 && !cautionsExpanded ? cautions.slice(0, 2) : cautions).map((caution, index) => (
                    <p className="k-signal-caution" key={`${signal.id}-caution-${index}`}>
                      <i aria-hidden="true" />
                      <span>{caution}</span>
                    </p>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
            {cautions.length > 2 && !cautionsExpanded && (
              <div className="k-signal-caution-preview" aria-hidden="true">
                {cautions.slice(0, 2).map((caution, index) => (
                  <span key={`${signal.id}-preview-${index}`}>{caution}</span>
                ))}
              </div>
            )}
          </div>
        )}

        {(openedAt || signal.status === 'ACTIVE') && (
          <div className="k-signal-timestamps">
            {openedAt && (
              <div className="k-signal-time-row">
                <span>Opened</span>
                <strong>{openedAt.date} · {openedAt.time} <span>UTC</span></strong>
              </div>
            )}
            {signal.status === 'ACTIVE' && (
              <div className="k-signal-time-row">
                <span>Closed</span>
                <strong className="k-signal-open-state"><i aria-hidden="true" />Open</strong>
              </div>
            )}
          </div>
        )}

        {outcome && (
          <div className="k-signal-card-footer">
            <span className={`k-signal-outcome ${outcome.className}`}>{outcome.label}</span>
          </div>
        )}
      </div>
    </article>
  );
};

interface SignalCardProps {
  signal: DeepSignalResult | null;
  loading: boolean;
  strictMode: boolean;
  onSendToCalculator: (signal: DeepSignalResult) => void;
  onLogToJournal: (signal: DeepSignalResult) => void;
  onDispatchAlert: (signal: DeepSignalResult) => void;
  alertStatus: string | null;
}

export const SignalTicketPanel: React.FC<SignalCardProps> = ({
  signal,
  loading,
  strictMode,
  onSendToCalculator,
  onLogToJournal,
  onDispatchAlert,
  alertStatus,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!alertStatus) return;
    if (alertStatus.toLowerCase().includes('delivered')) {
      toast.success(alertStatus);
    } else if (alertStatus.toLowerCase().includes('failed')) {
      toast.danger(alertStatus);
    } else {
      toast.info(alertStatus);
    }
  }, [alertStatus]);

  const copyPrice = async (key: string, val: number) => {
    await navigator.clipboard.writeText(String(val));
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  if (loading) {
    return (
      <Card className="hero-card h-full">
        <Card.Content className="flex h-full flex-col justify-between gap-5 p-6">
        <div className="space-y-4">
          <Skeleton className="h-3 w-40 rounded" />
          <Skeleton className="h-9 w-44 rounded-lg" />
          <div className="grid grid-cols-2 gap-3 pt-2">
            <Skeleton className="h-16 rounded-xl" />
            <Skeleton className="h-16 rounded-xl" />
          </div>
          <div className="space-y-2.5 pt-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-11 rounded-lg" />
            ))}
          </div>
        </div>
        <Skeleton className="mt-1 h-10 rounded-lg" />
        </Card.Content>
      </Card>
    );
  }

  if (!signal) {
    return (
      <Card className="hero-card h-full">
        <Card.Content className="flex h-full flex-col items-center justify-center p-6 text-center">
        <ShieldCheck className="h-9 w-9 text-emerald-400/70" />
        <Card.Title className="mt-4 text-base">
          Desk Signal Ticket Ready
        </Card.Title>
        <p className="mt-2 text-xs leading-relaxed text-slate-400 max-w-xs">
          Click <span className="text-slate-200 font-medium">Run Deep Analysis</span> to evaluate 3 timeframes across ICT structure, BBMA Oma Ally sequence, Order Flow, and Session liquidity.
        </p>
        <Chip size="sm" variant="soft" className="mt-5">
          {strictMode ? 'Strict Gate Active: >= 72% Confidence & >= 1:1.8 R:R' : 'Strict Gate Disabled'}
        </Chip>
        </Card.Content>
      </Card>
    );
  }

  const isBuy = signal.direction === 'BUY';
  const isSell = signal.direction === 'SELL';
  const isNoTrade = signal.direction === 'NO_TRADE';

  const priceRows = [
    { key: 'entry', label: 'Entry Price', value: signal.entry, tone: 'text-white' },
    { key: 'sl', label: `Stop Loss (${signal.pipStop} pips)`, value: signal.stopLoss, tone: 'text-rose-400' },
    { key: 'tp1', label: 'Target 1 (Structural)', value: signal.takeProfit1, tone: 'text-emerald-400' },
    { key: 'tp2', label: 'Target 2 (Full Draw)', value: signal.takeProfit2, tone: 'text-emerald-300' },
    { key: 'inv', label: 'Hard Invalidation', value: signal.invalidation, tone: 'text-accent' },
  ];

  return (
    <Card className="hero-card h-full overflow-hidden">
      <Card.Content className="space-y-5 p-5">
        {/* Top Metadata + Direction */}
        <div className="space-y-2.5 border-b border-white/[0.07] pb-4">
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              <strong className="text-slate-100 font-semibold">{signal.symbol}</strong> · {signal.primaryTimeframe} · {signal.style}
            </span>
            <span className="text-right">
              {signal.session} · {signal.primaryStrategy || 'Strategy not specified'}
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            Live MT5 reference: {Number.isFinite(signal.referencePrice) ? signal.referencePrice : 'Unavailable'}
          </div>

          <div className="flex items-center justify-between gap-3">
            <Chip
              variant="soft"
              color={isBuy ? 'success' : isSell ? 'danger' : 'default'}
              className="text-sm font-semibold"
            >
              {isBuy && <ArrowUpRight className="h-4 w-4" />}
              {isSell && <ArrowDownRight className="h-4 w-4" />}
              {isNoTrade && <Ban className="h-4 w-4" />}
              <span>{isBuy ? 'BUY Desk' : isSell ? 'SELL Desk' : 'NO TRADE'}</span>
            </Chip>

            {signal.highConviction && !isNoTrade ? (
              <Chip size="sm" variant="soft" color="accent" className="font-semibold">
                <CheckCircle2 className="h-4 w-4" />
                High Conviction Setup
              </Chip>
            ) : (
              <Chip size="sm" variant="soft" className="max-w-[160px] truncate text-xs" title={signal.convictionLabel}>
                {signal.convictionLabel}
              </Chip>
            )}
          </div>
        </div>

        {/* Confidence & R:R Metrics */}
        <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
          <Card className="hero-card">
          <Card.Content className="px-4 py-3">
            <div className="text-[11px] font-sans text-slate-400">Confidence</div>
            <div className={`mt-0.5 text-2xl font-bold ${signal.confidence >= 72 ? 'text-accent' : 'text-slate-400'}`}>
              {signal.confidence}%
            </div>
          </Card.Content>
          </Card>
          <Card className="hero-card">
          <Card.Content className="px-4 py-3">
            <div className="text-[11px] font-sans text-slate-400">Risk : Reward</div>
            <div className="mt-0.5 text-2xl font-bold text-white">
              {isNoTrade ? '—' : `1:${signal.riskReward}`}
            </div>
          </Card.Content>
          </Card>
        </div>

        {/* Execution Price Ladder */}
        {isNoTrade ? (
          <div className="rounded-xl border border-white/[0.1] bg-white/[0.025] px-3.5 py-3 text-xs text-slate-300">
            No actionable entry, stop, or target levels are published.
            {signal.executionValidationMessage && (
              <div className="mt-1 text-[11px] text-slate-400">{signal.executionValidationMessage}</div>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            {priceRows.map((row) => (
              <Tooltip key={row.key} delay={0}>
                <Button
                  variant="tertiary"
                  className="group w-full justify-between border border-white/[0.08] px-3.5 py-2.5 text-xs"
                  onPress={() => copyPrice(row.key, row.value)}
                  aria-label={`${row.label}: ${row.value}. Copy price`}
                >
                  <span className="text-slate-400">{row.label}</span>
                  <span className="inline-flex items-center gap-2 font-mono font-semibold tabular-nums">
                    <span className={row.tone}>{row.value}</span>
                    {copiedKey === row.key ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3 text-slate-600 group-hover:text-slate-300 transition-colors" />
                    )}
                  </span>
                </Button>
                <Tooltip.Content showArrow><Tooltip.Arrow />Copy price level</Tooltip.Content>
              </Tooltip>
            ))}
          </div>
        )}

        {/* Caution / Contradiction Highlights */}
        {(signal.cautionTags.length > 0 || signal.contradictions.length > 0) && (
          <div className="space-y-2 pt-1">
            {signal.cautionTags.length > 0 && (
              <div className="rounded-lg border border-accent/20 bg-accent/[0.05] px-3.5 py-2.5 text-[11px] text-slate-300">
                <div className="flex items-center gap-1.5 font-semibold text-accent mb-1">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>Caution</span>
                </div>
                <div>{signal.cautionTags.join(' · ')}</div>
              </div>
            )}

            {signal.contradictions.length > 0 && (
              <div className="rounded-lg border border-rose-500/25 bg-rose-500/[0.06] px-3.5 py-2.5 text-[11px] text-rose-200/90">
                <div className="flex items-center gap-1.5 font-semibold text-rose-300 mb-1">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>Contradiction Flagged</span>
                </div>
                <div>{signal.contradictions[0]}</div>
              </div>
            )}
          </div>
        )}
      </Card.Content>

      {/* Action Footer */}
      <Card.Footer className="flex-col items-stretch gap-2.5 border-t border-white/[0.08] p-4">
        {alertStatus && (
          <Chip size="sm" variant="soft" color={alertStatus.toLowerCase().includes('fail') ? 'danger' : 'default'} className="justify-center">
            {alertStatus}
          </Chip>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" onPress={() => onSendToCalculator(signal)}>
            <Calculator className="h-3.5 w-3.5 text-sky-400" />
            Size Risk
          </Button>
          <Button variant="secondary" size="sm" onPress={() => onDispatchAlert(signal)}>
            <BellRing className="h-3.5 w-3.5 text-accent" />
            Push Alert
          </Button>
        </div>
        {!isNoTrade && (
          <Button onPress={() => onLogToJournal(signal)} className="desk-cta w-full">
            <BookPlus className="h-3.5 w-3.5" />
            Log Setup to Journal
          </Button>
        )}
      </Card.Footer>
    </Card>
  );
};

export const SignalDeepBreakdown: React.FC<{ signal: DeepSignalResult | null }> = ({ signal }) => {
  if (!signal) return null;

  return (
    <Card className="hero-card divide-y divide-white/[0.08] overflow-hidden">
      <Card.Content className="space-y-2 border-b border-white/[0.08] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Institutional Thesis & Multi-Timeframe Rationale
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            {signal.llmModel ? `${signal.llmModel} · ` : ''}
            {new Date(signal.createdAt).toLocaleString()}
          </span>
        </div>
        <p className="text-xs text-slate-400">
          MT5 reference price at analysis: <span className="font-mono text-slate-200">
            {Number.isFinite(signal.referencePrice) ? signal.referencePrice : 'Unavailable'}
          </span>
        </p>
        <p className="text-sm leading-relaxed text-slate-200">{signal.executiveThesis}</p>
        <p className="text-xs text-slate-400">
          Selected playbook: <Chip size="sm" variant="soft" color="accent">{signal.primaryStrategy || 'Not specified'}</Chip>
          {signal.direction === 'NO_TRADE' && signal.primaryStrategy === 'NONE'
            ? ' · No valid setup confirmed'
            : ''}
        </p>
      </Card.Content>

      {/* Multi-Timeframe Matrix */}
      <Card.Content className="space-y-3 border-b border-white/[0.08] p-6">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          3-Timeframe Confluence Matrix ({signal.timeframesAnalyzed.join(' · ')})
        </h4>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.07] text-slate-400">
                <th className="py-2.5 pr-4 font-medium">TF</th>
                <th className="py-2.5 pr-4 font-medium">Desk Role</th>
                <th className="py-2.5 pr-4 font-medium">Bias</th>
                <th className="py-2.5 pr-4 font-medium">ICT Structure</th>
                <th className="py-2.5 pr-4 font-medium">BBMA Sequence</th>
                <th className="py-2.5 font-medium">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-slate-300">
              {signal.timeframeBreakdown.map((tf) => (
                <tr key={tf.timeframe} className="hover:bg-white/[0.02]">
                  <td className="py-3 pr-4 font-mono font-semibold text-white">{tf.timeframe}</td>
                  <td className="py-3 pr-4 text-slate-400">{tf.role}</td>
                  <td
                    className={`py-3 pr-4 font-semibold ${
                      tf.bias === 'Bullish'
                        ? 'text-emerald-400'
                        : tf.bias === 'Bearish'
                        ? 'text-rose-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {tf.bias}
                  </td>
                  <td className="py-3 pr-4">{tf.ictState}</td>
                  <td className="py-3 pr-4">{tf.bbmaStage}</td>
                  <td className="py-3 text-slate-400">{tf.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card.Content>

      {/* Hairline-Divided 3-Column Deep Audit */}
      <Card.Content className="grid grid-cols-1 divide-y divide-white/[0.08] text-xs lg:grid-cols-3 lg:divide-x lg:divide-y-0">
        <div className="space-y-2.5 p-6">
          <h4 className="font-semibold uppercase tracking-wider text-slate-400">ICT Institutional Audit</h4>
          <dl className="space-y-1.5 text-slate-300 leading-relaxed">
            <div><dt className="inline text-slate-500">Liquidity Draw: </dt><dd className="inline">{signal.ictAnalysis.liquidityDraw}</dd></div>
            <div><dt className="inline text-slate-500">Sweep: </dt><dd className="inline">{signal.ictAnalysis.sweepDetected}</dd></div>
            <div><dt className="inline text-slate-500">Displacement: </dt><dd className="inline">{signal.ictAnalysis.displacement}</dd></div>
            <div><dt className="inline text-slate-500">MSS / BOS: </dt><dd className="inline">{signal.ictAnalysis.mssOrBos}</dd></div>
            <div><dt className="inline text-slate-500">Active Array: </dt><dd className="inline">{signal.ictAnalysis.activeArray}</dd></div>
            <div><dt className="inline text-slate-500">OTE Zone: </dt><dd className="inline">{signal.ictAnalysis.oteZone}</dd></div>
            <div><dt className="inline text-slate-500">Inducement: </dt><dd className="inline">{signal.ictAnalysis.inducementStatus}</dd></div>
            <div><dt className="inline text-slate-500">Range Zone: </dt><dd className="inline">{signal.ictAnalysis.premiumDiscount}</dd></div>
          </dl>
        </div>

        <div className="p-6 space-y-2.5">
          <h4 className="font-semibold uppercase tracking-wider text-slate-400">BBMA Oma Ally Sequence</h4>
          <dl className="space-y-1.5 text-slate-300 leading-relaxed">
            <div><dt className="inline text-slate-500">Stage: </dt><dd className="inline font-medium text-white">{signal.bbmaAnalysis.currentStage}</dd></div>
            <div><dt className="inline text-slate-500">Sequence: </dt><dd className="inline">{signal.bbmaAnalysis.sequenceProgress}</dd></div>
            <div><dt className="inline text-slate-500">MA5 / MA10: </dt><dd className="inline">{signal.bbmaAnalysis.ma5Ma10Alignment}</dd></div>
            <div><dt className="inline text-slate-500">Mid BB (20): </dt><dd className="inline">{signal.bbmaAnalysis.midBbPosition}</dd></div>
            <div><dt className="inline text-slate-500">Momentum: </dt><dd className="inline">{signal.bbmaAnalysis.momentumState}</dd></div>
          </dl>
          <div className="pt-3 border-t border-white/[0.06] space-y-1">
            <h5 className="font-semibold uppercase tracking-wider text-slate-400">Order Flow & Key Levels</h5>
            <p className="text-slate-300">{signal.orderFlow.bias} · {signal.orderFlow.absorptionSignal}</p>
            <p className="font-mono text-[11px] text-slate-400">{signal.orderFlow.keyLevels.join(' · ')}</p>
          </div>
        </div>

        <div className="p-6 space-y-3">
          <div>
            <h4 className="font-semibold uppercase tracking-wider text-slate-400">Invalidation & Alternative Scenario</h4>
            <p className="mt-1.5 text-slate-300 leading-relaxed">
              <span className="text-accent font-medium">Invalidation: </span>
              {signal.invalidationReason}
            </p>
            <p className="mt-2 text-slate-400 leading-relaxed">
              <span className="text-slate-200 font-medium">Alternative Scenario: </span>
              {signal.alternativeScenario}
            </p>
          </div>
          {signal.contradictions.length > 0 && (
            <div className="pt-3 border-t border-white/[0.06]">
              <h5 className="font-semibold uppercase tracking-wider text-rose-400">All Contradictions</h5>
              <ul className="mt-1.5 space-y-1 text-slate-300">
                {signal.contradictions.map((c, idx) => (
                  <li key={idx}>• {c}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="pt-3 border-t border-white/[0.06]">
            <h5 className="font-semibold uppercase tracking-wider text-slate-400">Self-Learning Calibration</h5>
            <p className="mt-1 text-slate-400 leading-relaxed">{signal.selfLearningApplied}</p>
          </div>
        </div>
      </Card.Content>
    </Card>
  );
};

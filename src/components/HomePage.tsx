import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button, Card, Chip, Label, ProgressBar } from '@heroui/react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calculator,
  Check,
  Cpu,
  Database,
  FileCode2,
  FlaskConical,
  Library,
  PlugZap,
  Power,
  Radar,
  Scale,
  Send,
  Sparkles,
} from 'lucide-react';
import type { ConfigStatus, LlmProviderStatus } from '../types/trading';
import { KestrelLogo } from './KestrelLogo';

export type AppRoute = 'home' | 'desk' | 'risk' | 'journal' | 'backtest' | 'knowledge' | 'deliverables';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
  onOpenMt5Modal: () => void;
  mt5Connected: boolean;
  neonConnected: boolean;
  providers: LlmProviderStatus[];
  configStatus: ConfigStatus | null;
  liveWatchlist: {
    symbol: string;
    bid: number;
    digits: number;
    changePct: number;
    session: string;
  }[];
}

const PIPELINE_STAGES = [
  {
    id: 'wake',
    num: '01',
    label: 'Wake',
    headline: 'Connection check',
    summary: 'Confirm the terminal bridge and data services are available before requesting an analysis.',
    telemetry: 'Bridge · Database · Runtime',
    icon: <Power className="h-4 w-4" />,
  },
  {
    id: 'scan',
    num: '02',
    label: 'Scan',
    headline: 'Market structure scan',
    summary: 'Review the selected instrument and timeframe data for relevant market structure.',
    telemetry: 'Candles · Timeframes · Context',
    icon: <Radar className="h-4 w-4" />,
  },
  {
    id: 'debate',
    num: '03',
    label: 'Debate',
    headline: 'Strategy and AI review',
    summary: 'Evaluate the chosen strategy context and available AI analysis for agreement or risk.',
    telemetry: 'ICT · BBMA · AI review',
    icon: <Scale className="h-4 w-4" />,
  },
  {
    id: 'published',
    num: '04',
    label: 'Review',
    headline: 'Analysis outcome',
    summary: 'Review the returned analysis in the Signal Desk. No setup is assumed in advance.',
    telemetry: 'Signal Desk · Analysis history',
    icon: <Send className="h-4 w-4" />,
  },
] as const;

const METHODOLOGY = [
  { title: 'ICT', detail: 'Market structure, liquidity, and institutional price context.' },
  { title: 'BBMA', detail: 'Momentum and moving-average context for setup review.' },
  { title: 'Order Flow', detail: 'Additional market context for the analysis decision.' },
  { title: 'Multi-timeframe', detail: 'Higher- and lower-timeframe context stays visible together.' },
];

export const HomePage: React.FC<HomePageProps> = ({
  onNavigate,
  onOpenMt5Modal,
  mt5Connected,
  neonConnected,
  providers,
  configStatus,
  liveWatchlist,
}) => {
  const prefersReduced = useReducedMotion();
  const [activeStageIdx, setActiveStageIdx] = useState(0);
  const [pausedDemo, setPausedDemo] = useState(false);

  useEffect(() => {
    if (pausedDemo) return;
    const timer = setInterval(() => {
      setActiveStageIdx((prev) => (prev + 1) % PIPELINE_STAGES.length);
    }, 3200);
    return () => clearInterval(timer);
  }, [pausedDemo]);

  const activeStage = PIPELINE_STAGES[activeStageIdx];
  const readyProviders = providers.filter((provider) => provider.configured).length;
  const previewInstrument = liveWatchlist[0];
  const workspaces: {
    route: AppRoute;
    title: string;
    subtitle: string;
    meta: string;
    icon: React.ReactNode;
  }[] = [
    { route: 'desk', title: 'Signal Desk', subtitle: 'Market chart, analysis controls, and signal ticket.', meta: 'Analysis', icon: <Activity className="h-4 w-4" /> },
    { route: 'risk', title: 'Risk Sizer', subtitle: 'Calculate position size and exposure.', meta: 'Risk', icon: <Calculator className="h-4 w-4" /> },
    { route: 'journal', title: 'Trading Journal', subtitle: 'Review recorded executions and lessons.', meta: 'Records', icon: <BookOpen className="h-4 w-4" /> },
    { route: 'backtest', title: 'Backtest', subtitle: 'Run historical strategy simulations.', meta: 'Simulation', icon: <FlaskConical className="h-4 w-4" /> },
    { route: 'knowledge', title: 'Knowledge Base', subtitle: 'Browse the strategy reference modules.', meta: 'Research', icon: <Library className="h-4 w-4" /> },
    { route: 'deliverables', title: 'Architecture & Code', subtitle: 'Open technical references and deliverables.', meta: 'Reference', icon: <FileCode2 className="h-4 w-4" /> },
  ];

  const statusCards = [
    {
      title: 'MT5 Terminal',
      status: mt5Connected ? 'Connected' : 'Not connected',
      detail: mt5Connected
        ? 'Bridge available'
        : configStatus?.mt5.reason || 'Status unavailable',
      icon: <PlugZap className="h-4 w-4" />,
      color: mt5Connected ? 'text-accent' : 'text-slate-400',
      action: onOpenMt5Modal,
      actionLabel: mt5Connected ? 'Manage' : 'Connect',
      state: mt5Connected ? 'accent' as const : 'default' as const,
    },
    {
      title: 'Neon Database',
      status: neonConnected ? 'Connected' : 'Not connected',
      detail: neonConnected
        ? 'Persistence available'
        : configStatus?.neon.reason || 'Status unavailable',
      icon: <Database className="h-4 w-4" />,
      color: neonConnected ? 'text-accent' : 'text-slate-400',
      action: undefined,
      actionLabel: '',
      state: neonConnected ? 'accent' as const : 'default' as const,
    },
    {
      title: 'AI Providers',
      status: providers.length ? `${readyProviders} / ${providers.length} ready` : 'Unavailable',
      detail: providers.length ? 'Configured providers' : 'No provider status available',
      icon: <Cpu className="h-4 w-4" />,
      color: readyProviders > 0 ? 'text-accent' : 'text-slate-400',
      action: undefined,
      actionLabel: '',
      state: readyProviders > 0 ? 'accent' as const : 'default' as const,
    },
    {
      title: 'Market Watchlist',
      status: `${liveWatchlist.length} instruments`,
      detail: liveWatchlist.length ? 'Latest available snapshot' : 'No market data available',
      icon: <Radar className="h-4 w-4" />,
      color: liveWatchlist.length ? 'text-accent' : 'text-slate-400',
      action: undefined,
      actionLabel: '',
      state: liveWatchlist.length ? 'accent' as const : 'default' as const,
    },
  ];

  return (
    <div className="desk-canvas min-h-full px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1440px] space-y-8">
        <section className="home-hero grid items-center gap-8 rounded-3xl px-1 py-6 sm:px-4 sm:py-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 max-w-2xl"
          >
            <div className="mb-4">
              <KestrelLogo size="md" />
            </div>
            <Chip color={mt5Connected ? 'accent' : 'default'} variant="soft" className="mb-5">
              <span className="desk-status-dot" />
              {mt5Connected ? 'Live session connected' : 'Awaiting live connection'}
            </Chip>
            <div className="desk-eyebrow">Operational overview</div>
            <h1 className="mt-3 max-w-2xl font-display text-4xl font-semibold leading-[1.08] tracking-[-0.04em] text-white sm:text-5xl lg:text-6xl">
              Good to see you <span className="hero-gradient-text">at the desk.</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-6 text-slate-400 sm:text-base">
              System health, market context, and your trading workspaces.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button size="lg" onPress={() => onNavigate('desk')} className="desk-cta">
                Open Signal Desk <ArrowRight className="h-4 w-4" />
              </Button>
              <Button size="lg" variant="secondary" onPress={onOpenMt5Modal}>
                <PlugZap className="h-4 w-4" />
                {mt5Connected ? 'Manage MT5' : 'Connect MT5'}
              </Button>
            </div>
          </motion.div>

          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10"
          >
            <Card className="hero-preview overflow-hidden rounded-2xl">
              <Card.Header className="flex-row items-center justify-between border-b border-white/[0.08] px-5 py-4">
                <div>
                  <Card.Title className="text-sm">Signal Desk</Card.Title>
                  <Card.Description className="mt-1 text-xs">Live workspace preview</Card.Description>
                </div>
                <Chip size="sm" variant="soft" color={mt5Connected ? 'accent' : 'default'}>
                  {mt5Connected ? 'MT5 connected' : 'MT5 offline'}
                </Chip>
              </Card.Header>
              <Card.Content className="grid gap-4 p-5 sm:grid-cols-[1.05fr_0.95fr]">
                <div className="rounded-xl border border-white/[0.08] bg-black/10 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="desk-eyebrow">Market snapshot</span>
                    <Radar className="h-4 w-4 text-accent" />
                  </div>
                  {previewInstrument ? (
                    <>
                      <div className="mt-5 text-xs text-slate-400">{previewInstrument.symbol} · {previewInstrument.session}</div>
                      <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
                        {previewInstrument.bid.toFixed(previewInstrument.digits)}
                      </div>
                      <div className={`mt-2 font-mono text-xs tabular-nums ${previewInstrument.changePct >= 0 ? 'text-accent' : 'text-slate-400'}`}>
                        {previewInstrument.changePct >= 0 ? '+' : ''}{previewInstrument.changePct}%
                      </div>
                    </>
                  ) : (
                    <div className="mt-5 rounded-lg border border-dashed border-white/[0.1] px-3 py-6 text-center text-xs text-slate-500">
                      No market snapshot available.
                    </div>
                  )}
                  <Button
                    variant="tertiary"
                    size="sm"
                    className="mt-4 w-full justify-between"
                    onPress={() => onNavigate('desk')}
                  >
                    Open live chart <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-black/10 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="desk-eyebrow">Signal ticket</span>
                    <Chip size="sm" variant="soft">Awaiting analysis</Chip>
                  </div>
                  <div className="mt-5 rounded-lg border border-dashed border-white/[0.1] px-3 py-6 text-center">
                    <Sparkles className="mx-auto h-5 w-5 text-accent" />
                    <p className="mt-2 text-xs font-medium text-slate-200">No published setup</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                      Run a live analysis to review verified entry and risk levels.
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-4 w-full"
                    onPress={() => onNavigate('desk')}
                  >
                    Go to analysis
                  </Button>
                </div>
              </Card.Content>
            </Card>
          </motion.div>
        </section>

        <section aria-label="Live market watchlist" className="watchlist-strip grid grid-cols-2 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.015] sm:grid-cols-4">
          {liveWatchlist.slice(0, 4).length ? liveWatchlist.slice(0, 4).map((item) => (
            <motion.div
              key={item.symbol}
              layout={!prefersReduced}
              className="min-w-0 px-4 py-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200">{item.symbol}</span>
                <span className={`font-mono text-[10px] tabular-nums ${item.changePct >= 0 ? 'text-accent' : 'text-slate-400'}`}>
                  {item.changePct >= 0 ? '+' : ''}{item.changePct}%
                </span>
              </div>
              <div className="mt-1 font-mono text-sm font-medium tabular-nums text-white">
                {item.bid.toFixed(item.digits)}
              </div>
            </motion.div>
          )) : (
            <div className="col-span-2 px-4 py-3 text-xs text-slate-500 sm:col-span-4">
              Live symbols will appear when market data is available.
            </div>
          )}
        </section>

        <section aria-label="System status" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {statusCards.map((card, index) => (
            <motion.div
              key={card.title}
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: Math.min(index, 5) * 0.05 }}
              whileHover={prefersReduced ? undefined : { y: -2 }}
            >
              <Card className="hero-card min-h-28">
                <Card.Content className="flex h-full items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className={card.color}>{card.icon}</span>
                      {card.title}
                    </div>
                    <div className={`mt-2 text-base font-semibold ${card.color}`}>{card.status}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{card.detail}</div>
                  </div>
                  {card.action && (
                    <Button size="sm" variant="secondary" onPress={card.action} className="shrink-0">
                      {card.actionLabel}
                    </Button>
                  )}
                  {!card.action && <Chip size="sm" variant="soft" color={card.state}>{card.state === 'accent' ? 'Available' : 'Status'}</Chip>}
                </Card.Content>
              </Card>
            </motion.div>
          ))}
        </section>

        <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <Card className="hero-card overflow-hidden xl:col-span-8">
            <Card.Header className="flex-row items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
              <div>
                <div className="desk-eyebrow">Market context</div>
                <Card.Title className="mt-1 text-sm">Watchlist snapshot</Card.Title>
              </div>
              <Button variant="tertiary" size="sm" onPress={() => onNavigate('desk')}>
                Open desk <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </Card.Header>
            {liveWatchlist.length ? (
              <div className="table-scroll">
                <table className="desk-table w-full min-w-[560px] text-left text-xs">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-3 font-semibold">Instrument</th>
                      <th className="px-5 py-3 text-right font-semibold">Bid</th>
                      <th className="px-5 py-3 text-right font-semibold">Change</th>
                      <th className="px-5 py-3 text-right font-semibold">Session</th>
                      <th className="px-5 py-3" />
                    </tr>
                  </thead>
                  <tbody>
                    {liveWatchlist.slice(0, 7).map((item) => (
                      <tr key={item.symbol}>
                        <td className="px-5 py-3.5">
                          <span className="font-semibold text-slate-100">{item.symbol}</span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-200">
                          {item.bid.toFixed(item.digits)}
                        </td>
                        <td className={`px-5 py-3.5 text-right font-mono tabular-nums ${item.changePct >= 0 ? 'text-accent' : 'text-slate-400'}`}>
                          {item.changePct >= 0 ? '+' : ''}{item.changePct}%
                        </td>
                        <td className="px-5 py-3.5 text-right text-slate-400">{item.session}</td>
                        <td className="px-5 py-3.5 text-right">
                          <Button variant="tertiary" size="sm" onPress={() => onNavigate('desk')}>
                            Analyze
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Card.Content className="px-5 py-10 text-center">
                <Radar className="mx-auto h-6 w-6 text-slate-600" />
                <p className="mt-2 text-xs text-slate-400">Market data is not available yet.</p>
                <Button variant="tertiary" size="sm" onPress={onOpenMt5Modal} className="mt-3">
                  Check MT5 connection
                </Button>
              </Card.Content>
            )}
          </Card>

          <Card className="hero-card xl:col-span-4">
            <Card.Header className="border-b border-white/[0.08] px-5 py-4">
              <div className="desk-eyebrow">Provider availability</div>
              <Card.Title className="mt-1 text-sm">AI runtime</Card.Title>
            </Card.Header>
            {providers.length ? (
              <Card.Content className="divide-y divide-white/[0.08] px-5">
                {providers.map((provider) => (
                  <div key={provider.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-slate-200">{provider.label}</div>
                      <div className="mt-0.5 truncate font-mono text-[10px] text-slate-500">{provider.model}</div>
                      <div className="mt-0.5 truncate text-[10px] text-slate-500">
                        {provider.reason || (provider.configured ? 'Ready' : `missing ${provider.envKeyHint}`)}
                      </div>
                    </div>
                    <Chip
                      size="sm"
                      variant="soft"
                      color={provider.configured ? 'accent' : 'default'}
                      className="shrink-0"
                    >
                      {provider.configured ? 'Ready' : 'Not configured'}
                    </Chip>
                  </div>
                ))}
              </Card.Content>
            ) : (
              <Card.Content className="px-5 py-8 text-center text-xs text-slate-500">
                Provider status is unavailable.
              </Card.Content>
            )}
          </Card>
        </section>

        <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <Card className="hero-card overflow-hidden xl:col-span-8">
            <Card.Header className="flex-row flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
              <div>
                <div className="desk-eyebrow">Analysis workflow</div>
                <Card.Title className="mt-1 text-sm">From market data to reviewed outcome</Card.Title>
              </div>
              <Button variant="secondary" size="sm" onPress={() => onNavigate('desk')}>
                Run analysis <ArrowRight className="h-3 w-3" />
              </Button>
            </Card.Header>
            <div onMouseEnter={() => setPausedDemo(true)} onMouseLeave={() => setPausedDemo(false)}>
              <div className="grid grid-cols-2 gap-3 p-4 lg:grid-cols-4">
                {PIPELINE_STAGES.map((stage, index) => {
                  const isSelected = index === activeStageIdx;
                  const isPassed = index < activeStageIdx;
                  return (
                    <motion.div key={stage.id} layout={!prefersReduced}>
                      <Card className={`hero-card h-full ${isSelected ? 'pipeline-step-active' : ''}`}>
                        <Button
                          variant="tertiary"
                          className="h-full min-h-24 w-full justify-start whitespace-normal p-3 text-left"
                          aria-pressed={isSelected}
                          onPress={() => setActiveStageIdx(index)}
                        >
                          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${isSelected ? 'border-accent/40 bg-accent/10 text-accent' : isPassed ? 'border-accent/20 bg-accent/[0.06] text-accent' : 'border-white/[0.08] bg-white/[0.025] text-slate-400'}`}>
                            {isPassed ? <Check className="h-4 w-4" /> : stage.icon}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-mono text-[10px] text-slate-500">{stage.num} · {stage.label}</span>
                            <span className="mt-0.5 block text-xs font-semibold leading-4 text-slate-200">{stage.headline}</span>
                          </span>
                        </Button>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeStage.id}
                  initial={prefersReduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -3 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="grid gap-4 border-t border-white/[0.08] px-5 py-4 sm:grid-cols-[1fr_auto]"
                >
                  <div>
                    <div className="text-xs font-semibold text-accent">{activeStage.num} / {activeStage.label} · {activeStage.headline}</div>
                    <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-400">{activeStage.summary}</p>
                  </div>
                  <Chip size="sm" variant="soft" className="self-center font-mono text-[10px]">
                    {activeStage.id === 'wake' ? `MT5 ${mt5Connected ? 'connected' : 'offline'} · Neon ${neonConnected ? 'connected' : 'offline'}` : activeStage.telemetry}
                  </Chip>
                  <ProgressBar
                    aria-label="Workflow progress"
                    value={((activeStageIdx + 1) / PIPELINE_STAGES.length) * 100}
                    className="sm:col-span-2"
                  >
                    <Label className="sr-only">Workflow progress</Label>
                    <ProgressBar.Track><ProgressBar.Fill /></ProgressBar.Track>
                  </ProgressBar>
                </motion.div>
              </AnimatePresence>
            </div>
          </Card>

          <Card className="hero-card xl:col-span-4">
            <Card.Header className="px-5 py-4">
              <div className="desk-eyebrow">Methodology</div>
              <Card.Title className="mt-1 text-sm">Analysis framework</Card.Title>
            </Card.Header>
            <Card.Content className="grid gap-2 p-4 pt-0 sm:grid-cols-2 xl:grid-cols-1">
              {METHODOLOGY.map((item, index) => (
                <motion.div
                  key={item.title}
                  layout={!prefersReduced}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3"
                  initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(index, 5) * 0.05 }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{item.title}</span>
                    <Chip size="sm" variant="soft" color="accent">Framework</Chip>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{item.detail}</p>
                </motion.div>
              ))}
            </Card.Content>
          </Card>
        </section>

        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <div className="desk-eyebrow">Workspaces</div>
              <h2 className="mt-1 text-sm font-semibold text-white">Continue your workflow</h2>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {workspaces.map((workspace, index) => (
              <motion.div
                key={workspace.route}
                initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: Math.min(index, 5) * 0.05 }}
                whileHover={prefersReduced ? undefined : { y: -2, scale: 1.01 }}
                whileTap={prefersReduced ? undefined : { scale: 0.99 }}
              >
                <Card className="hero-card h-full">
                  <Button
                    variant="tertiary"
                    className="group h-full min-h-36 w-full justify-start whitespace-normal p-4 text-left"
                    onPress={() => onNavigate(workspace.route)}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
                      {workspace.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-sm font-semibold text-slate-100">
                        {workspace.title}
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-slate-400">{workspace.subtitle}</span>
                      <Chip size="sm" variant="soft" color="accent" className="mt-3">{workspace.meta}</Chip>
                    </span>
                  </Button>
                </Card>
              </motion.div>
            ))}
          </div>
        </section>

        <footer className="border-t border-white/[0.08] pt-6">
          <div className="grid gap-6 sm:grid-cols-3">
            <div>
              <div className="font-display text-sm font-semibold text-white">Kestrel Desk</div>
              <p className="mt-2 max-w-xs text-xs leading-relaxed text-slate-500">
                Institutional AI Trading Analysis Desk
              </p>
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-300">Workspaces</div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500">
                {workspaces.slice(0, 3).map((workspace) => (
                  <button key={workspace.route} type="button" className="hover:text-white" onClick={() => onNavigate(workspace.route)}>
                    {workspace.title}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-300">System</div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Chip size="sm" variant="soft" color={mt5Connected ? 'accent' : 'default'}>MT5 {mt5Connected ? 'Connected' : 'Offline'}</Chip>
                <Chip size="sm" variant="soft" color={neonConnected ? 'accent' : 'default'}>Neon {neonConnected ? 'Connected' : 'Offline'}</Chip>
              </div>
            </div>
          </div>
          <div className="mt-6 border-t border-white/[0.06] py-4 text-center text-[11px] text-slate-600">
            © {new Date().getFullYear()} Kestrel Desk
          </div>
        </footer>
      </div>
    </div>
  );
};

import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from '@firebase/auth';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button, Chip, Toast } from '@heroui/react';
import {
  ChevronRight,
  Cpu,
  PlugZap,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { auth } from './lib/firebase';
import { apiFetch, responseError } from './lib/api';
import {
  applyEnvDefaultsIfUnset,
  loadJournalEntries,
  loadLocalSettings,
  loadLocalSignals,
  loadSignalsFromNeon,
  persistBacktestRun,
  persistSignal,
  removeJournalEntry,
  saveJournalEntry,
  saveLocalSettings,
  type TraderSettings,
} from './lib/persistence';
import { CLIENT_STYLE_TIMEFRAMES, SYMBOL_SPECS_CLIENT } from './data/symbols';
import { HomePage, type AppRoute } from './components/HomePage';
import { AppHeader } from './components/AppHeader';
import { TradingChart } from './components/TradingChart';
import { SignalDeepBreakdown, SignalTicketPanel } from './components/SignalCard';
import { IntelligenceFlow } from './components/IntelligenceFlow';
import { RiskCalculator } from './components/RiskCalculator';
import { JournalView } from './components/JournalView';
import { BacktestView } from './components/BacktestView';
import { DeliverablesView, KnowledgeBaseView } from './components/KnowledgeAndDeliverablesView';
import { SettingsModal } from './components/SettingsModal';
import { Mt5TerminalModal, type Mt5LiveConnectionInfo } from './components/Mt5TerminalModal';
import { useMarketStream } from './hooks/useMarketStream';
import type {
  BacktestSimulationResult,
  CandleBar,
  ConfigStatus,
  DeepSignalResult,
  IntelligenceStage,
  IntelligenceStageUpdate,
  JournalEntryRecord,
  LlmProviderId,
  MarketSnapshot,
  PublicRuntimeConfig,
  TradingStyle,
} from './types/trading';

interface WatchlistItem {
  symbol: string;
  displayName: string;
  bid: number;
  ask: number;
  digits: number;
  spreadPips: number;
  changePct: number;
  session: string;
}

const PATH_TO_ROUTE: Record<string, AppRoute> = {
  '/': 'home',
  '/desk': 'desk',
  '/risk': 'risk',
  '/journal': 'journal',
  '/backtest': 'backtest',
  '/knowledge': 'knowledge',
  '/blueprints': 'deliverables',
};

const ROUTE_TO_PATH: Record<AppRoute, string> = {
  home: '/',
  desk: '/desk',
  risk: '/risk',
  journal: '/journal',
  backtest: '/backtest',
  knowledge: '/knowledge',
  deliverables: '/blueprints',
};

const ROUTE_META: Record<AppRoute, { title: string; subtitle: string }> = {
  home: { title: 'Home', subtitle: '' },
  desk: {
    title: 'Signal Desk',
    subtitle: 'Wake -> Scan -> Debate -> Published BUY/SELL pipeline with live chart annotations and MT5 Path feed.',
  },
  risk: {
    title: 'Risk & Position Sizer',
    subtitle: 'Pip-exact lot sizing calibrated to account balance, stop distance, and institutional R:R rules.',
  },
  journal: {
    title: 'Trading Journal & Analytics',
    subtitle: 'Execution ledger with performance metrics and self-learning calibration.',
  },
  backtest: {
    title: 'Backtest Mode',
    subtitle: 'Historical Strict Mode simulation across multi-timeframe ICT and BBMA setups.',
  },
  knowledge: {
    title: 'RAG Knowledge Base',
    subtitle: 'Full ICT, BBMA Oma Ally, Order Flow, Key Levels, and Session reference rules.',
  },
  deliverables: {
    title: 'Architecture & Code Blueprints',
    subtitle: 'Production project structure, Neon PostgreSQL schema, FastAPI + MT5 code, Next.js UI, and prompts.',
  },
};

const INITIAL_STAGES: Record<IntelligenceStage, IntelligenceStageUpdate | null> = {
  wake: null,
  scan: null,
  debate: null,
  published: null,
};

function getRouteFromLocation(): AppRoute {
  if (typeof window === 'undefined') return 'home';
  return PATH_TO_ROUTE[window.location.pathname] || 'home';
}

function normalizeMt5SymbolSuffix(symbol: string, suffix: string): string {
  const trimmedSuffix = suffix.trim();
  return trimmedSuffix.slice(0, symbol.length).toUpperCase() === symbol.toUpperCase()
    ? trimmedSuffix.slice(symbol.length)
    : trimmedSuffix;
}

function isWatchlistItem(value: unknown): value is WatchlistItem {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.symbol === 'string' &&
    typeof item.displayName === 'string' &&
    typeof item.bid === 'number' &&
    typeof item.ask === 'number' &&
    typeof item.digits === 'number' &&
    typeof item.spreadPips === 'number' &&
    typeof item.changePct === 'number' &&
    typeof item.session === 'string'
  );
}

async function fetchMt5AnalysisSnapshot(
  symbol: string,
  timeframe: string,
  settings: TraderSettings
): Promise<MarketSnapshot> {
  const params = new URLSearchParams({
    style: 'Intraday',
    timeframe,
    terminal_path: settings.mt5TerminalPath,
    suffix: normalizeMt5SymbolSuffix(symbol, settings.mt5SymbolSuffix),
  });
  const response = await apiFetch(`/api/market/${encodeURIComponent(symbol)}?${params.toString()}`);
  if (!response.ok) throw await responseError(response, `Could not load MT5 ${timeframe} market data.`);
  const snapshot = await response.json() as MarketSnapshot;
  if (
    snapshot.mt5TerminalState.mode !== 'MT5_BRIDGE_READY' ||
    snapshot.candles.length < 30
  ) {
    throw new Error(`MT5 did not return enough live ${timeframe} candles for reliable analysis.`);
  }
  return snapshot;
}

class ErrorBoundary extends Component<{ children: React.ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#090B10] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-2xl border border-rose-500/30 bg-[#0E121A] p-6 space-y-3">
            <h1 className="text-lg font-semibold text-rose-400">Desk Runtime Error</h1>
            <p className="text-xs font-mono text-slate-300 break-words">{this.state.error.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-medium text-white hover:bg-slate-700"
            >
              Recover Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const prefersReduced = useReducedMotion();
  const [route, setRoute] = useState<AppRoute>(() => getRouteFromLocation());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mt5ModalOpen, setMt5ModalOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [runtimeConfig, setRuntimeConfig] = useState<PublicRuntimeConfig | null>(null);
  const [configStatus, setConfigStatus] = useState<ConfigStatus | null>(null);
  const [settings, setSettings] = useState<TraderSettings>(() => loadLocalSettings());
  const [mt5Info, setMt5Info] = useState<Mt5LiveConnectionInfo>({ connected: false });
  const mt5AutoConnectStarted = useRef(false);

  const [symbol, setSymbol] = useState('XAUUSD');
  const [style, setStyle] = useState<TradingStyle>('Intraday');
  const [timeframe, setTimeframe] = useState<string>(CLIENT_STYLE_TIMEFRAMES.Intraday[2]);

  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(null);
  const marketStream = useMarketStream({
    enabled: route === 'desk',
    symbol,
    style,
    timeframe,
  });
  const liveTick = marketStream.tick;

  const [activeSignal, setActiveSignal] = useState<DeepSignalResult | null>(() => {
    const cached = loadLocalSignals();
    return cached[0] || null;
  });
  const [recentSignals, setRecentSignals] = useState<DeepSignalResult[]>(() => loadLocalSignals());
  const [journalEntries, setJournalEntries] = useState<JournalEntryRecord[]>([]);

  const [analyzing, setAnalyzing] = useState(false);
  const [stages, setStages] = useState<Record<IntelligenceStage, IntelligenceStageUpdate | null>>(INITIAL_STAGES);
  const [activeStage, setActiveStage] = useState<IntelligenceStage | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [alertStatus, setAlertStatus] = useState<string | null>(null);
  const neonConnected = Boolean(runtimeConfig?.database.neonConnected);

  const navigate = useCallback((nextRoute: AppRoute) => {
    setRoute(nextRoute);
    const targetPath = ROUTE_TO_PATH[nextRoute];
    if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const handlePop = () => setRoute(getRouteFromLocation());
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  // Load public Worker settings and provider availability.
  useEffect(() => {
    let active = true;
    const loadRuntime = async () => {
      try {
        const [publicResponse, statusResponse] = await Promise.all([
          apiFetch('/api/config/public'),
          apiFetch('/api/config/status'),
        ]);
        if (!publicResponse.ok) {
          throw await responseError(publicResponse, 'Could not load Worker configuration.');
        }
        if (!statusResponse.ok) {
          throw await responseError(statusResponse, 'Could not load Worker status.');
        }
        const data: PublicRuntimeConfig = await publicResponse.json();
        const status: ConfigStatus = await statusResponse.json();
        if (!active) return;
        const providers = data.providers.map((provider) => {
          const configured = provider.id === 'selfhost'
            ? status.providers.selfhosted.keySet && status.providers.selfhosted.urlSet
            : status.providers[provider.id].keySet;
          return {
            ...provider,
            configured,
            reason: provider.id === 'selfhost'
              ? status.providers.selfhosted.reason
              : status.providers[provider.id].reason,
          };
        });
        setRuntimeConfig({
          ...data,
          providers,
          database: {
            ...data.database,
            neonConfigured: status.neon.urlSet,
            neonConnected: status.neon.querySucceeded,
          },
        });
        setConfigStatus(status);
        setSettings((prev) => applyEnvDefaultsIfUnset(prev, data));
        setDataError(null);
      } catch (error) {
        if (active) setDataError(error instanceof Error ? error.message : 'Could not load Worker configuration.');
      }
    };
    loadRuntime();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!runtimeConfig || !user || mt5ModalOpen || mt5AutoConnectStarted.current) return;
    if (mt5Info.connected) {
      mt5AutoConnectStarted.current = true;
      return;
    }

    mt5AutoConnectStarted.current = true;
    let active = true;
    let retryTimer: number | undefined;
    const connect = async () => {
      try {
        const response = await apiFetch('/api/mt5/connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ terminal_path: settings.mt5TerminalPath }),
        });
        if (!response.ok) throw await responseError(response, 'MT5 bridge connection failed.');
        const data = await response.json() as Mt5LiveConnectionInfo;
        if (!data.connected) {
          throw new Error(data.error || 'MT5 Bridge did not connect to the terminal.');
        }
        if (active) setMt5Info(data);
      } catch (error) {
        if (!active) return;
        const message = error instanceof Error ? error.message : 'Could not reach MT5 Bridge Agent.';
        setMt5Info({
          connected: false,
          error: `${message} Retrying automatically while the app is open.`,
        });
        retryTimer = window.setTimeout(connect, 10000);
      }
    };

    void connect();
    return () => {
      active = false;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [
    mt5Info.connected,
    mt5ModalOpen,
    runtimeConfig,
    settings.mt5TerminalPath,
    user,
  ]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const [signals, entries] = await Promise.all([
            loadSignalsFromNeon(),
            loadJournalEntries(),
          ]);
          setRecentSignals(signals);
          setActiveSignal((current) => current && signals.some((signal) => signal.id === current.id)
            ? current
            : signals[0] || null);
          setJournalEntries(entries);
          setDataError(null);
        } catch (error) {
          setRecentSignals([]);
          setActiveSignal(null);
          setJournalEntries([]);
          setDataError(error instanceof Error ? error.message : 'Could not load Neon records.');
        }
      } else {
        setRecentSignals([]);
        setActiveSignal(null);
        setJournalEntries([]);
        setMt5Info({ connected: false });
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;
    const loadWatchlist = async () => {
      try {
        const resp = await apiFetch('/api/watchlist');
        if (!resp.ok) throw await responseError(resp, 'Could not load market watchlist.');
        const data: unknown = await resp.json();
        if (
          active &&
          typeof data === 'object' &&
          data !== null &&
          'items' in data &&
          Array.isArray(data.items) &&
          data.items.every(isWatchlistItem)
        ) {
          setWatchlist(data.items);
        }
      } catch (error) {
        if (active) setDataError(error instanceof Error ? error.message : 'Could not load market watchlist.');
      }
    };
    loadWatchlist();
    const t = setInterval(loadWatchlist, 6000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);

  const fetchMarket = useCallback(
    async (sym: string, sty: TradingStyle, tf: string) => {
      try {
        const params = new URLSearchParams({
          style: sty,
          timeframe: tf,
          terminal_path: settings.mt5TerminalPath || '',
          suffix: normalizeMt5SymbolSuffix(sym, settings.mt5SymbolSuffix || ''),
        });
        const resp = await apiFetch(`/api/market/${encodeURIComponent(sym)}?${params.toString()}`);
        if (!resp.ok) throw await responseError(resp, 'Could not refresh market data.');
        const data: MarketSnapshot = await resp.json();
        setSnapshot(data);
        if (data.mt5TerminalState.mode === 'MT5_BRIDGE_READY') {
          setMt5Info((current) => current.connected ? current : {
            connected: true,
            accountServer: data.mt5TerminalState.accountServer,
          });
        } else {
          setMt5Info((current) => current.connected
            ? { connected: false, error: data.marketStatus.reason }
            : current);
        }
      } catch (error) {
        setDataError(error instanceof Error ? error.message : 'Could not refresh market data.');
      }
    },
    [
      settings.mt5TerminalPath,
      settings.mt5SymbolSuffix,
    ]
  );

  useEffect(() => {
    if (route !== 'desk') return;
    fetchMarket(symbol, style, timeframe);
  }, [route, symbol, style, timeframe, fetchMarket]);

  useEffect(() => {
    if (marketStream.status === 'live') {
      setMt5Info((current) => current.connected
        ? current
        : { connected: true, accountServer: marketStream.reason });
    } else if (marketStream.status === 'demo') {
      setMt5Info((current) => current.connected
        ? { connected: false, error: marketStream.reason }
        : current);
    }
  }, [marketStream.status, marketStream.reason]);

  const handleStyleChange = (nextStyle: TradingStyle) => {
    setStyle(nextStyle);
    setTimeframe(CLIENT_STYLE_TIMEFRAMES[nextStyle][2]);
  };

  const journalLessons = useMemo(
    () =>
      journalEntries
        .map((e) =>
          e.lessonsLearned
            ? `${e.symbol} (${e.direction}, ${e.outcome}): ${e.lessonsLearned}`
            : null
        )
        .filter((x): x is string => Boolean(x)),
    [journalEntries]
  );

  // Real 4-stage Wake -> Scan -> Debate -> Published streaming pipeline
  const handleRunAnalysis = async () => {
    if (route !== 'desk') navigate('desk');
    setAnalyzing(true);
    setAnalysisError(null);
    setAlertStatus(null);
    setStages(INITIAL_STAGES);
    setActiveStage('wake');

    try {
      if (!user) {
        throw new Error('Sign in is required for signal analysis. Live market data is available without signing in.');
      }
      if (!mt5Info.connected) {
        throw new Error('Connect MT5 first. Demo/fallback prices are disabled for signal analysis.');
      }
      const liveMt5Snapshots = await Promise.all(
        CLIENT_STYLE_TIMEFRAMES[style].map((tf) =>
          fetchMt5AnalysisSnapshot(symbol, tf, settings)
        )
      );
      const resp = await apiFetch('/api/analyze-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          style,
          strictMode: settings.strictMode,
          llmProvider: settings.llmProvider,
          journalLessons,
          liveMt5Snapshots,
        }),
      });

      if (!resp.ok || !resp.body) {
        throw await responseError(resp, 'Analysis intelligence stream failed.');
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() || '';

        for (const block of blocks) {
          const lines = block.split('\n');
          let eventType = 'message';
          let dataLine = '';
          for (const line of lines) {
            if (line.startsWith('event: ')) eventType = line.slice(7).trim();
            if (line.startsWith('data: ')) dataLine += line.slice(6);
          }
          if (!dataLine) continue;

          const parsed = JSON.parse(dataLine);

          if (eventType === 'stage') {
            const update = parsed as IntelligenceStageUpdate;
            setActiveStage(update.stage);
            setStages((prev) => ({ ...prev, [update.stage]: update }));
          } else if (eventType === 'error') {
            throw new Error(parsed.error || 'Intelligence pipeline error.');
          } else if (eventType === 'result') {
            const signal: DeepSignalResult = parsed.signal;
            if (parsed.snapshot && !mt5Info.connected) setSnapshot(parsed.snapshot);
            setActiveSignal(signal);
            setRecentSignals((prev) => [signal, ...prev.filter((s) => s.id !== signal.id)].slice(0, 12));
            await persistSignal(signal);

            if (
              settings.webPushEnabled &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted' &&
              signal.direction !== 'NO_TRADE'
            ) {
              new Notification(`Kestrel Desk · ${signal.symbol} ${signal.direction}`, {
                body: `${signal.confidence}% Confidence · Entry ${signal.entry} · SL ${signal.stopLoss} · TP1 ${signal.takeProfit1}`,
              });
            }
          }
        }
      }
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Analysis pipeline failed.');
    } finally {
      setAnalyzing(false);
      setActiveStage(null);
    }
  };

  const handleSaveSettings = async (next: TraderSettings) => {
    setSettings(next);
    saveLocalSettings(next);
  };

  const handleSelectLlmProvider = async (llmProvider: LlmProviderId) => {
    await handleSaveSettings({ ...settings, llmProvider });
  };

  const handleToggleStrictMode = async () => {
    await handleSaveSettings({ ...settings, strictMode: !settings.strictMode });
  };

  const handleLogSignalToJournal = async (signal: DeepSignalResult) => {
    if (signal.direction === 'NO_TRADE') return;
    const spec = SYMBOL_SPECS_CLIENT[signal.symbol] || SYMBOL_SPECS_CLIENT.XAUUSD;
    const riskUsd = (settings.accountBalance * settings.riskPerTradePct) / 100;
    const stopPips = Math.max(1, Math.abs(signal.entry - signal.stopLoss) / spec.pipSize);
    const lotSize = Math.max(0.01, Math.round((riskUsd / (stopPips * spec.pipValuePerLot)) * 100) / 100);
    const now = new Date().toISOString();

    const saved = await saveJournalEntry(
      {
        id: `jr_${Date.now()}`,
        signalId: signal.id,
        symbol: signal.symbol,
        direction: signal.direction,
        style: signal.style,
        entryPrice: signal.entry,
        stopLoss: signal.stopLoss,
        takeProfit: signal.takeProfit1,
        lotSize,
        outcome: 'OPEN',
        pnlUsd: 0,
        rMultiple: 0,
        bbmaSequence: signal.bbmaAnalysis.currentStage,
        ictConfluence: `${signal.ictAnalysis.mssOrBos} · ${signal.ictAnalysis.activeArray}`,
        lessonsLearned: '',
        createdAt: now,
        updatedAt: now,
      }
    );

    setJournalEntries((prev) => [saved, ...prev]);
    navigate('journal');
  };

  const handleDispatchAlert = async (signal: DeepSignalResult) => {
    setAlertStatus('Sending alert...');
    try {
      const resp = await apiFetch('/api/alerts/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signal }),
      });
      if (!resp.ok) throw await responseError(resp, 'Alert dispatch failed.');
      const data = await resp.json() as { delivered: boolean; reason?: string };
      setAlertStatus(
        data.delivered
          ? 'Telegram alert delivered.'
          : data.reason || 'Alert formatted, but Telegram Worker secrets are not configured.'
      );
    } catch (err) {
      setAlertStatus(err instanceof Error ? err.message : 'Alert dispatch failed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const activeProviderMeta = runtimeConfig?.providers.find((p) => p.id === settings.llmProvider);
  const isHome = route === 'home';
  const handleSelectRecentSignal = useCallback((signal: DeepSignalResult) => {
    setActiveSignal(signal);
    setSymbol(signal.symbol);
    setStyle(signal.style);
    setTimeframe(signal.primaryTimeframe);
    navigate('desk');
  }, [navigate]);

  return (
    <ErrorBoundary>
      <div className="min-h-screen desk-canvas text-slate-100 flex flex-col">
        <Toast.Provider />
        <AppHeader
          route={route}
          user={user}
          signals={recentSignals}
          mt5Connected={mt5Info.connected}
          neonConnected={neonConnected}
          onNavigate={navigate}
          onSelectSignal={handleSelectRecentSignal}
          onSignOut={handleSignOut}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenMt5={() => setMt5ModalOpen(true)}
        />

        <div className="flex min-h-0 flex-1 pt-[104px] max-[899px]:pt-[88px]">
          <div className="flex min-w-0 flex-1 flex-col">
            <AnimatePresence mode="wait">
          {isHome ? (
            <motion.div
              key="home-page"
              initial={prefersReduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReduced ? undefined : { opacity: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="min-w-0 flex-1"
            >
              <HomePage
                onNavigate={navigate}
                onOpenMt5Modal={() => setMt5ModalOpen(true)}
                mt5Connected={mt5Info.connected}
                neonConnected={neonConnected}
                providers={runtimeConfig?.providers || []}
                configStatus={configStatus}
                liveWatchlist={watchlist}
              />
            </motion.div>
          ) : (
            <motion.div
              key={`workspace-${route}`}
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 flex"
            >
              <main className="flex-1 min-w-0 p-5 lg:p-8 max-w-[1440px] mx-auto w-full space-y-6">
                {dataError && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300"
                  >
                    <span>{dataError}</span>
                    <button
                      type="button"
                      className="font-semibold text-rose-200"
                      onClick={() => setDataError(null)}
                    >
                      Dismiss
                    </button>
                  </div>
                )}
                <div className="border-b border-white/[0.07] pb-4 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <button
                        type="button"
                        onClick={() => navigate('home')}
                        className="hover:text-slate-300 transition-colors"
                      >
                        Home
                      </button>
                      <ChevronRight className="h-3 w-3" />
                      <span className="text-slate-300">{ROUTE_META[route].title}</span>
                    </div>
                    <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
                      {ROUTE_META[route].title}
                    </h1>
                    <p className="mt-0.5 text-xs text-slate-400">{ROUTE_META[route].subtitle}</p>
                  </div>
                  {route === 'desk' && (
                    <Button
                      size="sm"
                      onPress={handleRunAnalysis}
                      isDisabled={analyzing}
                      className="desk-cta whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {analyzing ? 'Running Pipeline...' : 'Run Deep Analysis'}
                    </Button>
                  )}
                </div>

                {route === 'desk' && (
                  <>
                    {watchlist.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                        {watchlist.map((item) => {
                          const active = item.symbol === symbol;
                          const displayPrice = active && liveTick ? liveTick.bid : item.bid;
                          return (
                            <button
                              key={item.symbol}
                              type="button"
                              onClick={() => setSymbol(item.symbol)}
                              className={`text-left rounded-xl border px-3.5 py-2.5 transition-colors ${
                                active
                                  ? 'border-emerald-400/45 desk-layer-2'
                                  : 'desk-layer-1 hover:border-white/15'
                              }`}
                            >
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-white">{item.symbol}</span>
                                <span
                                  className={`font-mono tabular-nums ${
                                    item.changePct >= 0 ? 'text-accent' : 'text-slate-400'
                                  }`}
                                >
                                  {item.changePct >= 0 ? '+' : ''}{item.changePct}%
                                </span>
                              </div>
                              <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                                <span className="text-sm font-semibold text-slate-100">
                                  {displayPrice.toFixed(item.digits)}
                                </span>
                                <span className="text-[10px] text-slate-500">{item.spreadPips}p</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <select
                          value={symbol}
                          onChange={(e) => setSymbol(e.target.value)}
                          className="rounded-lg border desk-layer-2 px-3.5 py-2 text-xs font-semibold text-white focus:border-emerald-500 focus:outline-none"
                        >
                          {Object.keys(SYMBOL_SPECS_CLIENT).map((sym) => (
                            <option key={sym} value={sym}>
                              {sym} · {SYMBOL_SPECS_CLIENT[sym].displayName}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center rounded-lg desk-layer-2 p-1 border">
                          {(['Scalping', 'Intraday', 'Swing'] as TradingStyle[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => handleStyleChange(st)}
                              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                                style === st
                                  ? 'bg-white/12 text-white'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>

                        {/* Multi-LLM Provider Switcher */}
                        <div className="flex items-center rounded-lg desk-layer-2 p-1 border">
                          <span className="px-2 text-[11px] text-slate-500 inline-flex items-center gap-1">
                            <Cpu className="h-3 w-3 text-sky-400" />
                          </span>
                          {(
                            runtimeConfig?.providers || [
                              { id: 'gemini' as LlmProviderId, label: 'Gemini 4', model: 'gemini-4-hydrogen', configured: true, envKeyHint: 'GEMINI_API_KEY' },
                              { id: 'deepseek' as LlmProviderId, label: 'DeepSeek', model: 'deepseek-reasoner', configured: false, envKeyHint: 'DEEPSEEK_API_KEY' },
                              { id: 'openai' as LlmProviderId, label: 'OpenAI GPT', model: 'gpt-4o', configured: false, envKeyHint: 'OPENAI_API_KEY' },
                              { id: 'selfhost' as LlmProviderId, label: 'Self-Host', model: 'qwen2.5:32b', configured: false, envKeyHint: 'SELF_HOSTED_LLM_URL' },
                            ]
                          ).map((prov) => (
                            <button
                              key={prov.id}
                              type="button"
                              onClick={() => handleSelectLlmProvider(prov.id)}
                              title={`${prov.label} (${prov.model}) — ${prov.configured ? 'Ready' : `Configure ${prov.envKeyHint} in .env`}`}
                              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                                settings.llmProvider === prov.id
                                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              <span>{prov.label}</span>
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  prov.configured ? 'bg-accent' : 'bg-slate-600'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setMt5ModalOpen(true)}
                          className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            mt5Info.connected
                              ? 'border-accent/35 bg-accent/10 text-accent'
                              : 'desk-layer-2 text-slate-300 hover:text-white'
                          }`}
                        >
                          <PlugZap className="h-3.5 w-3.5" />
                          {mt5Info.connected
                            ? 'MT5 Terminal Connected'
                            : snapshot?.mt5TerminalState.mode === 'DEMO'
                              ? 'Synthetic Feed · Connect MT5'
                              : 'Connect MT5 Path'}
                        </button>

                        <button
                          type="button"
                          onClick={handleToggleStrictMode}
                          className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            settings.strictMode
                              ? 'border-accent/35 bg-accent/10 text-accent'
                              : 'desk-layer-2 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <ShieldCheck className="h-4 w-4" />
                          Strict (&ge;72%): {settings.strictMode ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    </div>

                    {analysisError && (
                      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                        {analysisError}
                      </div>
                    )}

                    {/* Animated 4-Stage Intelligence Flow: Wake -> Scan -> Debate -> Published */}
                    <IntelligenceFlow
                      stages={stages}
                      activeStage={activeStage}
                      analyzing={analyzing}
                      signal={activeSignal}
                      activeProvider={activeProviderMeta}
                    />

                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                      <div className="xl:col-span-8">
                        <TradingChart
                          snapshot={snapshot}
                          liveTick={liveTick}
                          signal={activeSignal}
                          activeTimeframe={timeframe}
                          onTimeframeChange={setTimeframe}
                          availableTimeframes={[...CLIENT_STYLE_TIMEFRAMES[style]]}
                          marketStatus={marketStream}
                          onOpenMt5Modal={() => setMt5ModalOpen(true)}
                        />
                      </div>

                      <div className="xl:col-span-4">
                        <SignalTicketPanel
                          signal={activeSignal}
                          loading={analyzing}
                          strictMode={settings.strictMode}
                          onSendToCalculator={() => navigate('risk')}
                          onLogToJournal={handleLogSignalToJournal}
                          onDispatchAlert={handleDispatchAlert}
                          alertStatus={alertStatus}
                        />
                      </div>
                    </div>

                    <SignalDeepBreakdown signal={activeSignal} />
                  </>
                )}

                {route === 'risk' && (
                  <RiskCalculator
                    accountBalance={settings.accountBalance}
                    riskPct={settings.riskPerTradePct}
                    activeSymbol={symbol}
                    prefilledSignal={activeSignal}
                    onUpdateAccount={async (accountBalance, riskPerTradePct) => {
                      await handleSaveSettings({ ...settings, accountBalance, riskPerTradePct });
                    }}
                  />
                )}

                {route === 'journal' && (
                  <JournalView
                    entries={journalEntries}
                    onSaveEntry={async (entry) => {
                      const saved = await saveJournalEntry(entry);
                      setJournalEntries((prev) => [saved, ...prev.filter((e) => e.id !== saved.id)]);
                    }}
                    onDeleteEntry={async (id) => {
                      await removeJournalEntry(id);
                      setJournalEntries((prev) => prev.filter((e) => e.id !== id));
                    }}
                  />
                )}

                {route === 'backtest' && (
                  <BacktestView
                    onSaveRun={async (run: BacktestSimulationResult) => {
                      await persistBacktestRun(run);
                    }}
                  />
                )}

                {route === 'knowledge' && <KnowledgeBaseView />}
                {route === 'deliverables' && <DeliverablesView />}
              </main>
            </motion.div>
          )}
            </AnimatePresence>
          </div>
        </div>

        <SettingsModal
          open={settingsOpen}
          settings={settings}
          runtimeConfig={runtimeConfig}
          configStatus={configStatus}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSaveSettings}
        />

        <Mt5TerminalModal
          open={mt5ModalOpen}
          authenticated={Boolean(user)}
          settings={settings}
          bridgeUrl={runtimeConfig?.mt5Defaults.bridgeUrl || ''}
          connectionInfo={mt5Info}
          onClose={() => setMt5ModalOpen(false)}
          onOpenDesk={() => {
            setMt5ModalOpen(false);
            navigate('desk');
          }}
          onSaveSettings={handleSaveSettings}
          onConnectionChange={setMt5Info}
        />
      </div>
    </ErrorBoundary>
  );
}

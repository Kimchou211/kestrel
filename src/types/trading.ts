export type TradingStyle = 'Scalping' | 'Intraday' | 'Swing';
export type MarketDataSource = 'mt5' | 'demo' | 'none';
export type SignalDirection = 'BUY' | 'SELL' | 'NO_TRADE';
export type TradingSession = 'Asian' | 'London' | 'New York' | 'London/NY Overlap';
export type LlmProviderId = 'gemini' | 'deepseek' | 'openai' | 'selfhost';

export interface LlmProviderStatus {
  id: LlmProviderId;
  label: string;
  model: string;
  configured: boolean;
  envKeyHint: string;
  endpointHint?: string;
  reason?: string;
}

export interface ConfigStatus {
  providers: {
    gemini: { keySet: boolean; reason: string };
    deepseek: { keySet: boolean; reason: string };
    openai: { keySet: boolean; reason: string };
    selfhosted: { keySet: boolean; urlSet: boolean; reason: string };
  };
  neon: {
    urlSet: boolean;
    querySucceeded: boolean;
    reason: string;
  };
  mt5: {
    urlSet: boolean;
    bridgeResponds: boolean;
    authenticated: boolean;
    reason: string;
  };
}

export interface PublicRuntimeConfig {
  defaultProvider: LlmProviderId;
  providers: LlmProviderStatus[];
  database: {
    provider: 'neon';
    neonConfigured: boolean;
    neonConnected: boolean;
    envHint: string;
  };
  mt5Defaults: {
    terminalPath: string;
    bridgeUrl: string;
    accountServer: string;
    symbolSuffix: string;
  };
  deskDefaults: {
    strictMode: boolean;
    accountBalance: number;
    riskPerTradePct: number;
  };
  telegramConfigured: boolean;
}

export interface CandleBar {
  time: number; // UNIX timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ChartAnnotationMarker {
  time: number;
  position: 'aboveBar' | 'belowBar';
  color: string;
  shape: 'arrowUp' | 'arrowDown' | 'circle' | 'square';
  text: string;
  category: 'ICT' | 'BBMA' | 'LIQUIDITY';
}

export interface PriceZone {
  id: string;
  label: string;
  type: 'FVG' | 'OB' | 'OTE' | 'LIQUIDITY' | 'INVALIDATION';
  topPrice: number;
  bottomPrice: number;
  color: string;
}

export interface TimeframeConfluence {
  timeframe: string;
  role: 'HTF Bias' | 'MTF Structure' | 'LTF Trigger';
  bias: 'Bullish' | 'Bearish' | 'Neutral';
  ictState: string;
  bbmaStage: string;
  summary: string;
}

export type IntelligenceStage = 'wake' | 'scan' | 'debate' | 'published';

export interface IntelligenceStageUpdate {
  stage: IntelligenceStage;
  status: 'active' | 'done';
  summary: string;
  detail?: string;
  timestamp: number;
}

export interface DebateTranscript {
  bullThesis: string;
  bearCounter: string;
  riskOfficerVerdict: string;
}

export interface DeepSignalResult {
  id: string;
  symbol: string;
  style: TradingStyle;
  primaryTimeframe: string;
  timeframesAnalyzed: string[];
  llmProvider?: LlmProviderId;
  llmModel?: string;
  direction: SignalDirection;
  primaryStrategy: 'ICT' | 'BBMA' | 'ICT+BBMA' | 'NONE';
  referencePrice: number;
  executionValidationMessage?: string;
  confidence: number;
  highConviction: boolean;
  convictionLabel: string;
  session: TradingSession;
  entry: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  invalidation: number;
  riskReward: number;
  pipStop: number;
  ictAnalysis: {
    liquidityDraw: string;
    sweepDetected: string;
    displacement: string;
    mssOrBos: string;
    activeArray: string;
    oteZone: string;
    inducementStatus: string;
    premiumDiscount: string;
  };
  bbmaAnalysis: {
    currentStage: string;
    sequenceProgress: string;
    ma5Ma10Alignment: string;
    midBbPosition: string;
    momentumState: string;
  };
  orderFlow: {
    bias: string;
    absorptionSignal: string;
    keyLevels: string[];
  };
  debateTranscript: DebateTranscript;
  timeframeBreakdown: TimeframeConfluence[];
  contradictions: string[];
  cautionTags: string[];
  alternativeScenario: string;
  invalidationReason: string;
  executiveThesis: string;
  selfLearningApplied: string;
  status: 'ACTIVE' | 'HIT_TP' | 'HIT_SL' | 'INVALIDATED' | 'ARCHIVED';
  createdAt: string;
  markers: ChartAnnotationMarker[];
  zones: PriceZone[];
}

export interface MarketSnapshot {
  symbol: string;
  displayName: string;
  category: 'FX Major' | 'Metals' | 'Indices' | 'Crypto';
  timeframe: string;
  pipSize: number;
  pipValuePerLot: number;
  digits: number;
  bid: number;
  ask: number;
  spreadPips: number;
  atr: number;
  session: TradingSession;
  candles: CandleBar[];
  bbmaSeries: {
    upperBB: { time: number; value: number }[];
    midBB: { time: number; value: number }[];
    lowerBB: { time: number; value: number }[];
    ma5High: { time: number; value: number }[];
    ma5Low: { time: number; value: number }[];
    ma10High: { time: number; value: number }[];
    ma10Low: { time: number; value: number }[];
  };
  detectedMarkers: ChartAnnotationMarker[];
  detectedZones: PriceZone[];
  mt5TerminalState: {
    connected: boolean;
    terminalPath: string;
    accountServer: string;
    latencyMs: number;
    mode: 'DEMO' | 'MT5_BRIDGE_READY';
  };
  marketStatus: {
    source: MarketDataSource;
    label: 'Live' | 'Demo data' | 'No data source';
    reason: string;
  };
}

export interface JournalEntryRecord {
  id: string;
  userId?: string;
  signalId?: string;
  symbol: string;
  direction: 'BUY' | 'SELL';
  style: TradingStyle;
  entryPrice: number;
  exitPrice?: number;
  stopLoss: number;
  takeProfit: number;
  lotSize: number;
  outcome: 'WIN' | 'LOSS' | 'BREAKEVEN' | 'OPEN';
  pnlUsd: number;
  rMultiple: number;
  bbmaSequence?: string;
  ictConfluence?: string;
  notes?: string;
  lessonsLearned?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BacktestSimulationResult {
  id: string;
  symbol: string;
  style: TradingStyle;
  timeframe: string;
  lookbackDays: number;
  strictMode: boolean;
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  profitFactor: number;
  netR: number;
  maxDrawdownR: number;
  expectancyR: number;
  rejectedLowConviction: number;
  equityCurve: { tradeIndex: number; date: string; cumulativeR: number; outcome: 'WIN' | 'LOSS'; setup: string }[];
  trades: {
    id: string;
    date: string;
    direction: 'BUY' | 'SELL';
    confidence: number;
    session: TradingSession;
    ictTag: string;
    bbmaStage: string;
    rResult: number;
    outcome: 'WIN' | 'LOSS';
  }[];
}

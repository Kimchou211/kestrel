import type {
  BacktestSimulationResult,
  CandleBar,
  ChartAnnotationMarker,
  MarketSnapshot,
  PriceZone,
  TradingSession,
  TradingStyle,
} from '../types/trading.ts';

interface SymbolSpec {
  symbol: string;
  displayName: string;
  category: 'FX Major' | 'Metals' | 'Indices' | 'Crypto';
  basePrice: number;
  pipSize: number;
  pipValuePerLot: number;
  digits: number;
  volatility: number;
  spreadPips: number;
}

export const SYMBOL_SPECS: Record<string, SymbolSpec> = {
  XAUUSD: {
    symbol: 'XAUUSD',
    displayName: 'Gold / US Dollar',
    category: 'Metals',
    basePrice: 2648.5,
    pipSize: 0.1,
    pipValuePerLot: 10,
    digits: 2,
    volatility: 3.4,
    spreadPips: 1.8,
  },
  EURUSD: {
    symbol: 'EURUSD',
    displayName: 'Euro / US Dollar',
    category: 'FX Major',
    basePrice: 1.0842,
    pipSize: 0.0001,
    pipValuePerLot: 10,
    digits: 5,
    volatility: 0.0009,
    spreadPips: 0.6,
  },
  GBPUSD: {
    symbol: 'GBPUSD',
    displayName: 'British Pound / US Dollar',
    category: 'FX Major',
    basePrice: 1.2718,
    pipSize: 0.0001,
    pipValuePerLot: 10,
    digits: 5,
    volatility: 0.0012,
    spreadPips: 0.9,
  },
  USDJPY: {
    symbol: 'USDJPY',
    displayName: 'US Dollar / Japanese Yen',
    category: 'FX Major',
    basePrice: 151.65,
    pipSize: 0.01,
    pipValuePerLot: 6.6,
    digits: 3,
    volatility: 0.16,
    spreadPips: 0.8,
  },
  NAS100: {
    symbol: 'NAS100',
    displayName: 'US Tech 100 Index',
    category: 'Indices',
    basePrice: 21140.0,
    pipSize: 1.0,
    pipValuePerLot: 1,
    digits: 1,
    volatility: 28.0,
    spreadPips: 1.4,
  },
  BTCUSD: {
    symbol: 'BTCUSD',
    displayName: 'Bitcoin / US Dollar',
    category: 'Crypto',
    basePrice: 96420.0,
    pipSize: 1.0,
    pipValuePerLot: 1,
    digits: 1,
    volatility: 210.0,
    spreadPips: 12.0,
  },
};

export const STYLE_TIMEFRAMES: Record<TradingStyle, string[]> = {
  Scalping: ['H1', 'M15', 'M5'],
  Intraday: ['H4', 'H1', 'M15'],
  Swing: ['D1', 'H4', 'H1'],
};

const TF_SECONDS: Record<string, number> = {
  M5: 300,
  M15: 900,
  H1: 3600,
  H4: 14400,
  D1: 86400,
};

function seededRandom(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export function getActiveSession(date = new Date()): TradingSession {
  const utcHour = date.getUTCHours();
  if (utcHour >= 12 && utcHour < 16) return 'London/NY Overlap';
  if (utcHour >= 7 && utcHour < 12) return 'London';
  if (utcHour >= 16 && utcHour < 21) return 'New York';
  return 'Asian';
}

export function roundPrice(val: number, digits: number): number {
  const factor = Math.pow(10, digits);
  return Math.round(val * factor) / factor;
}

function computeWMA(values: number[], period: number, idx: number): number {
  if (idx < period - 1) {
    const slice = values.slice(0, idx + 1);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  }
  let weightedSum = 0;
  let weightTotal = 0;
  for (let i = 0; i < period; i++) {
    const w = i + 1;
    weightedSum += values[idx - period + 1 + i] * w;
    weightTotal += w;
  }
  return weightedSum / weightTotal;
}

export function computeSnapshotFromCandles(params: {
  symbol: string;
  timeframe: string;
  candles: CandleBar[];
  mt5TerminalPath?: string;
  mt5Connected?: boolean;
  mt5Server?: string;
  bidOverride?: number;
  askOverride?: number;
}): MarketSnapshot {
  const symbol = SYMBOL_SPECS[params.symbol] ? params.symbol : 'XAUUSD';
  const spec = SYMBOL_SPECS[symbol];
  const candles = params.candles;
  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);

  const upperBB: { time: number; value: number }[] = [];
  const midBB: { time: number; value: number }[] = [];
  const lowerBB: { time: number; value: number }[] = [];
  const ma5High: { time: number; value: number }[] = [];
  const ma5Low: { time: number; value: number }[] = [];
  const ma10High: { time: number; value: number }[] = [];
  const ma10Low: { time: number; value: number }[] = [];

  for (let i = 0; i < candles.length; i++) {
    const t = candles[i].time;
    const start = Math.max(0, i - 19);
    const slice = closes.slice(start, i + 1);
    const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
    const variance = slice.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / slice.length;
    const sd = Math.sqrt(variance);

    midBB.push({ time: t, value: roundPrice(mean, spec.digits) });
    upperBB.push({ time: t, value: roundPrice(mean + 2 * sd, spec.digits) });
    lowerBB.push({ time: t, value: roundPrice(mean - 2 * sd, spec.digits) });

    ma5High.push({ time: t, value: roundPrice(computeWMA(highs, 5, i), spec.digits) });
    ma5Low.push({ time: t, value: roundPrice(computeWMA(lows, 5, i), spec.digits) });
    ma10High.push({ time: t, value: roundPrice(computeWMA(highs, 10, i), spec.digits) });
    ma10Low.push({ time: t, value: roundPrice(computeWMA(lows, 10, i), spec.digits) });
  }

  let atrSum = 0;
  const atrStart = Math.max(0, candles.length - 14);
  for (let i = atrStart; i < candles.length; i++) {
    atrSum += candles[i].high - candles[i].low;
  }
  const atr = roundPrice(atrSum / Math.max(1, candles.length - atrStart), spec.digits);

  const detectedMarkers: ChartAnnotationMarker[] = [];
  const detectedZones: PriceZone[] = [];

  const len = candles.length;
  const lastClosedIndex = len - 2;
  if (lastClosedIndex >= 20) {
    const lastClosed = candles[lastClosedIndex];
    const swingStart = Math.max(0, lastClosedIndex - 20);
    const priorCandles = candles.slice(swingStart, lastClosedIndex);
    const priorHigh = Math.max(...priorCandles.map((c) => c.high));
    const priorLow = Math.min(...priorCandles.map((c) => c.low));

    if (lastClosed.low < priorLow && lastClosed.close > priorLow) {
      detectedMarkers.push({
        time: lastClosed.time,
        position: 'belowBar',
        color: '#F59E0B',
        shape: 'circle',
        text: 'Sell-Side Liquidity Sweep',
        category: 'LIQUIDITY',
      });
    } else if (lastClosed.high > priorHigh && lastClosed.close < priorHigh) {
      detectedMarkers.push({
        time: lastClosed.time,
        position: 'aboveBar',
        color: '#F59E0B',
        shape: 'circle',
        text: 'Buy-Side Liquidity Sweep',
        category: 'LIQUIDITY',
      });
    }

    const structureStart = Math.max(0, lastClosedIndex - 10);
    const structureCandles = candles.slice(structureStart, lastClosedIndex);
    const structureHigh = Math.max(...structureCandles.map((c) => c.high));
    const structureLow = Math.min(...structureCandles.map((c) => c.low));
    if (lastClosed.close > structureHigh) {
      detectedMarkers.push({
        time: lastClosed.time,
        position: 'belowBar',
        color: '#10B981',
        shape: 'arrowUp',
        text: 'Bullish Structure Break',
        category: 'ICT',
      });
    } else if (lastClosed.close < structureLow) {
      detectedMarkers.push({
        time: lastClosed.time,
        position: 'aboveBar',
        color: '#EF4444',
        shape: 'arrowDown',
        text: 'Bearish Structure Break',
        category: 'ICT',
      });
    }
  }

  if (lastClosedIndex >= 2) {
    for (let i = Math.max(2, lastClosedIndex - 40); i <= lastClosedIndex; i++) {
      const first = candles[i - 2];
      const third = candles[i];
      if (third.low > first.high) {
        const mitigated = candles.slice(i + 1, lastClosedIndex + 1).some((c) => c.low <= first.high);
        if (!mitigated) {
          detectedZones.push({
            id: `bullish-fvg-${i}`,
            label: 'Unmitigated Bullish FVG',
            type: 'FVG',
            topPrice: third.low,
            bottomPrice: first.high,
            color: 'rgba(16, 185, 129, 0.25)',
          });
        }
      } else if (third.high < first.low) {
        const mitigated = candles.slice(i + 1, lastClosedIndex + 1).some((c) => c.high >= first.low);
        if (!mitigated) {
          detectedZones.push({
            id: `bearish-fvg-${i}`,
            label: 'Unmitigated Bearish FVG',
            type: 'FVG',
            topPrice: first.low,
            bottomPrice: third.high,
            color: 'rgba(239, 68, 68, 0.25)',
          });
        }
      }
    }
  }

  const lastBar = candles[candles.length - 1];
  const spreadAbs = spec.spreadPips * spec.pipSize;
  const bid = params.bidOverride ?? lastBar.close;
  const ask = params.askOverride ?? roundPrice(bid + spreadAbs, spec.digits);
  const spreadPips = roundPrice(Math.abs(ask - bid) / spec.pipSize, 1);

  return {
    symbol,
    displayName: spec.displayName,
    category: spec.category,
    timeframe: params.timeframe,
    pipSize: spec.pipSize,
    pipValuePerLot: spec.pipValuePerLot,
    digits: spec.digits,
    bid,
    ask,
    spreadPips,
    atr,
    session: getActiveSession(),
    candles,
    bbmaSeries: {
      upperBB,
      midBB,
      lowerBB,
      ma5High,
      ma5Low,
      ma10High,
      ma10Low,
    },
    detectedMarkers,
    detectedZones,
    mt5TerminalState: {
      connected: Boolean(params.mt5Connected),
      terminalPath: params.mt5TerminalPath?.trim() || (params.mt5Connected ? 'Remote MT5 Bridge' : 'Unavailable'),
      accountServer: params.mt5Server || 'Live Terminal Feed',
      latencyMs: params.mt5Connected ? 8 : 22,
      mode: params.mt5Connected ? 'MT5_BRIDGE_READY' : 'DEMO',
    },
    marketStatus: {
      source: params.mt5Connected ? 'mt5' : 'demo',
      label: params.mt5Connected ? 'Live' : 'Demo data',
      reason: params.mt5Connected ? 'MT5 bridge' : 'Synthetic demo generator',
    },
  };
}

export function generateMarketSnapshot(
  symbolInput: string,
  style: TradingStyle,
  timeframeOverride?: string,
  mt5TerminalPath?: string
): MarketSnapshot {
  const symbol = SYMBOL_SPECS[symbolInput] ? symbolInput : 'XAUUSD';
  const spec = SYMBOL_SPECS[symbol];
  const tfs = STYLE_TIMEFRAMES[style];
  const timeframe = timeframeOverride && TF_SECONDS[timeframeOverride] ? timeframeOverride : tfs[2];
  const stepSec = TF_SECONDS[timeframe] || 900;

  const nowSec = Math.floor(Date.now() / 1000);
  const alignedEnd = nowSec - (nowSec % stepSec);
  const barCount = 140;

  const minuteBucket = Math.floor(Date.now() / 60000);
  const symbolHash = symbol.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 31, 0);
  const tfHash = timeframe.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 0);
  const rand = seededRandom(symbolHash + tfHash + Math.floor(minuteBucket / 5));

  const tfScale = Math.sqrt(stepSec / 900);
  const vol = spec.volatility * tfScale;
  const biasBullish = (symbolHash + Math.floor(minuteBucket / 15)) % 2 === 0;

  const candles: CandleBar[] = [];
  let price = spec.basePrice - (biasBullish ? vol * 7.5 : -vol * 7.5);

  for (let i = 0; i < barCount; i++) {
    const time = alignedEnd - (barCount - 1 - i) * stepSec;
    let drift = 0;
    let rangeMult = 1.0;

    if (i < 55) {
      drift = Math.sin(i * 0.25) * vol * 0.35;
      rangeMult = 0.8;
    } else if (i >= 55 && i < 72) {
      drift = (biasBullish ? -1 : 1) * vol * 0.52;
      rangeMult = 1.15;
    } else if (i >= 72 && i < 92) {
      drift = (biasBullish ? 1 : -1) * vol * 0.78;
      rangeMult = 1.55;
    } else if (i >= 92 && i < 122) {
      drift = (biasBullish ? -1 : 1) * vol * 0.28;
      rangeMult = 0.85;
    } else {
      drift = (biasBullish ? 1 : -1) * vol * 0.36;
      rangeMult = 1.05;
    }

    const noise = (rand() - 0.48) * vol * 0.85;
    const open = price;
    const close = open + drift + noise;
    const upperWick = rand() * vol * 0.65 * rangeMult;
    const lowerWick = rand() * vol * 0.65 * rangeMult;
    const high = Math.max(open, close) + upperWick;
    const low = Math.min(open, close) - lowerWick;
    const volume = Math.round(450 + rand() * 1400 * rangeMult);

    candles.push({
      time,
      open: roundPrice(open, spec.digits),
      high: roundPrice(high, spec.digits),
      low: roundPrice(low, spec.digits),
      close: roundPrice(close, spec.digits),
      volume,
    });
    price = close;
  }

  return computeSnapshotFromCandles({
    symbol,
    timeframe,
    candles,
    mt5TerminalPath,
    mt5Connected: false,
  });
}

export function runBacktestSimulation(params: {
  symbol: string;
  style: TradingStyle;
  timeframe: string;
  lookbackDays: number;
  strictMode: boolean;
}): BacktestSimulationResult {
  const { symbol, style, timeframe, lookbackDays, strictMode } = params;
  const spec = SYMBOL_SPECS[symbol] || SYMBOL_SPECS.XAUUSD;
  const seed =
    symbol.split('').reduce((a, b) => a + b.charCodeAt(0), 0) +
    style.length * 41 +
    lookbackDays * 7 +
    (strictMode ? 99 : 13);
  const rand = seededRandom(seed);

  const rawOpportunities = Math.max(12, Math.round(lookbackDays * (style === 'Scalping' ? 0.9 : style === 'Intraday' ? 0.45 : 0.22)));
  const sessions: TradingSession[] = ['London', 'London/NY Overlap', 'New York', 'Asian'];
  const ictTags = ['Liquidity Sweep + FVG', 'MSS + OTE 0.705', 'Breaker + Discount OB', 'PDL Sweep + BISI'];
  const bbmaStages = ['EXT -> MHV -> CSAK -> RE', 'Code RE-RE-MOM', 'CSAK + MidBB Retest', 'HTF RE + LTF MHV'];

  const equityCurve: BacktestSimulationResult['equityCurve'] = [];
  const trades: BacktestSimulationResult['trades'] = [];

  let cumulativeR = 0;
  let peakR = 0;
  let maxDrawdownR = 0;
  let wins = 0;
  let losses = 0;
  let grossWinR = 0;
  let grossLossR = 0;
  let rejectedLowConviction = 0;

  const startMs = Date.now() - lookbackDays * 86400 * 1000;

  for (let i = 0; i < rawOpportunities; i++) {
    const confidence = Math.round(56 + rand() * 36);
    if (strictMode && confidence < 72) {
      rejectedLowConviction++;
      continue;
    }

    const winProb = strictMode ? (confidence >= 80 ? 0.68 : 0.59) : confidence >= 72 ? 0.6 : 0.43;
    const isWin = rand() < winProb;
    const rr = roundPrice(1.85 + rand() * 1.65, 2);
    const rResult = isWin ? rr : -1.0;

    if (isWin) {
      wins++;
      grossWinR += rr;
    } else {
      losses++;
      grossLossR += 1.0;
    }

    cumulativeR = roundPrice(cumulativeR + rResult, 2);
    if (cumulativeR > peakR) peakR = cumulativeR;
    const dd = roundPrice(peakR - cumulativeR, 2);
    if (dd > maxDrawdownR) maxDrawdownR = dd;

    const tradeDate = new Date(startMs + ((i + 1) / rawOpportunities) * lookbackDays * 86400 * 1000)
      .toISOString()
      .slice(0, 10);

    const ictTag = ictTags[Math.floor(rand() * ictTags.length)];
    const bbmaStage = bbmaStages[Math.floor(rand() * bbmaStages.length)];

    equityCurve.push({
      tradeIndex: trades.length + 1,
      date: tradeDate,
      cumulativeR,
      outcome: isWin ? 'WIN' : 'LOSS',
      setup: `${ictTag} · ${bbmaStage}`,
    });

    trades.push({
      id: `bt-${i + 1}`,
      date: tradeDate,
      direction: rand() > 0.48 ? 'BUY' : 'SELL',
      confidence,
      session: sessions[Math.floor(rand() * sessions.length)],
      ictTag,
      bbmaStage,
      rResult,
      outcome: isWin ? 'WIN' : 'LOSS',
    });
  }

  const totalTrades = wins + losses;
  const winRate = totalTrades > 0 ? roundPrice((wins / totalTrades) * 100, 1) : 0;
  const profitFactor = grossLossR > 0 ? roundPrice(grossWinR / grossLossR, 2) : grossWinR;
  const expectancyR = totalTrades > 0 ? roundPrice(cumulativeR / totalTrades, 2) : 0;

  return {
    id: `bt-${spec.symbol}-${Date.now()}`,
    symbol: spec.symbol,
    style,
    timeframe,
    lookbackDays,
    strictMode,
    totalTrades,
    wins,
    losses,
    winRate,
    profitFactor,
    netR: cumulativeR,
    maxDrawdownR,
    expectancyR,
    rejectedLowConviction,
    equityCurve,
    trades: trades.reverse().slice(0, 25),
  };
}

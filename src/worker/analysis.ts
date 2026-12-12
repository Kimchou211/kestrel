import { FULL_KNOWLEDGE_BASE_MARKDOWN } from '../data/knowledgeBase';
import { DEEP_REASONING_SYSTEM_PROMPT } from '../data/systemPrompts';
import {
  getDefaultLlmProvider,
  getLlmProviderStatuses,
  runStructuredLlmAnalysis,
} from '../server/llmRouter';
import {
  STYLE_TIMEFRAMES,
  SYMBOL_SPECS,
} from '../server/marketEngine';
import type {
  DeepSignalResult,
  IntelligenceStageUpdate,
  LlmProviderId,
  MarketSnapshot,
  TradingStyle,
} from '../types/trading';
import type { Env } from './env';

export async function runIntelligencePipeline(
  input: {
    symbol?: string;
    style?: TradingStyle;
    strictMode?: boolean;
    llmProvider?: LlmProviderId;
    journalLessons?: string[];
    liveMt5Snapshots?: MarketSnapshot[];
  },
  onStage: ((event: IntelligenceStageUpdate) => void) | undefined,
  env: Env
): Promise<{ signal: DeepSignalResult; snapshot: MarketSnapshot }> {
  const {
    symbol = 'XAUUSD',
    style = 'Intraday',
    strictMode = true,
    llmProvider,
    journalLessons = [],
    liveMt5Snapshots,
  } = input;

  const validStyle: TradingStyle = ['Scalping', 'Intraday', 'Swing'].includes(style) ? style : 'Intraday';
  const tfs = STYLE_TIMEFRAMES[validStyle];
  const spec = SYMBOL_SPECS[symbol] || SYMBOL_SPECS.XAUUSD;
  if (!liveMt5Snapshots) {
    throw new Error('Live MT5 data is required for analysis. Connect the MT5 bridge; demo prices cannot produce signals.');
  }
  const liveSnapshotsByTimeframe = new Map(
    liveMt5Snapshots.map((snapshot) => [snapshot.timeframe, snapshot])
  );
  const intervalSeconds: Record<string, number> = {
    M5: 300,
    M15: 900,
    H1: 3600,
    H4: 14400,
    D1: 86400,
  };
  if (
    tfs.some((timeframe) => {
      const snapshot = liveSnapshotsByTimeframe.get(timeframe);
      const interval = intervalSeconds[timeframe];
      const lastClosed = snapshot?.candles[snapshot.candles.length - 2];
      if (
        !snapshot?.mt5TerminalState.connected ||
        snapshot.symbol.toUpperCase() !== spec.symbol ||
        snapshot.candles.length < 30 ||
        !Number.isFinite(snapshot.atr) ||
        snapshot.atr <= 0 ||
        !Number.isFinite(snapshot.bid) ||
        !Number.isFinite(snapshot.ask) ||
        snapshot.bid <= 0 ||
        snapshot.ask < snapshot.bid ||
        !interval ||
        !lastClosed ||
        snapshot.candles.some((candle, index) => {
          const previous = snapshot.candles[index - 1];
          return (
            !Number.isFinite(candle.time) ||
            !Number.isFinite(candle.open) ||
            !Number.isFinite(candle.high) ||
            !Number.isFinite(candle.low) ||
            !Number.isFinite(candle.close) ||
            candle.low > Math.min(candle.open, candle.close) ||
            candle.high < Math.max(candle.open, candle.close) ||
            candle.high < candle.low ||
            Boolean(previous && candle.time <= previous.time)
          );
        })
      ) {
        return true;
      }

      const closedAt = lastClosed.time + interval;
      const staleAfterSeconds = interval * 2 + 120;
      const nowSeconds = Date.now() / 1000;
      return closedAt > nowSeconds + 60 || nowSeconds - closedAt > staleAfterSeconds;
    })
  ) {
    throw new Error(
      `Live MT5 data is missing, invalid, or stale for ${tfs.join(', ')}. Refresh the bridge and try again.`
    );
  }
  const liveQuotes = tfs.map((timeframe) => liveSnapshotsByTimeframe.get(timeframe)!);
  const quoteTolerance = Math.max(
    liveSnapshotsByTimeframe.get(tfs[2])!.atr * 0.1,
    spec.pipSize * 5
  );
  if (Math.max(...liveQuotes.map((snapshot) => snapshot.bid)) - Math.min(...liveQuotes.map((snapshot) => snapshot.bid)) > quoteTolerance) {
    throw new Error('MT5 quotes changed too much while loading timeframes. Refresh and rerun analysis.');
  }

  // STAGE 1: WAKE
  onStage?.({
    stage: 'wake',
    status: 'active',
    summary: `Waking intelligence desk for ${spec.symbol} (${validStyle})...`,
    detail: `Synchronizing ${tfs.join(' / ')} feeds and loading journal calibration memory.`,
    timestamp: Date.now(),
  });

  const htfSnapshot = liveSnapshotsByTimeframe.get(tfs[0])!;
  const mtfSnapshot = liveSnapshotsByTimeframe.get(tfs[1])!;
  const ltfSnapshot = liveSnapshotsByTimeframe.get(tfs[2])!;

  const lessonsCount = Array.isArray(journalLessons) ? journalLessons.length : 0;

  onStage?.({
    stage: 'wake',
    status: 'done',
    summary: `${ltfSnapshot.session} session locked · ${tfs.join('/')} active`,
    detail: ltfSnapshot.mt5TerminalState.connected
      ? `MT5 Terminal verified (${ltfSnapshot.mt5TerminalState.terminalPath}) · ${lessonsCount} journal lessons loaded`
      : `Live MT5 data unavailable · ${lessonsCount} journal lessons loaded`,
    timestamp: Date.now(),
  });

  // STAGE 2: SCAN
  onStage?.({
    stage: 'scan',
    status: 'active',
    summary: `Scanning ${tfs.join(', ')} for ICT arrays & BBMA sequences...`,
    detail: `Evaluating BSL/SSL sweeps, FVGs, OTE (0.618–0.786), and MA5/MA10 + BB20 alignment.`,
    timestamp: Date.now(),
  });

  const summarizeCandles = (snap: MarketSnapshot) => {
    const lastClosedIndex = Math.max(0, snap.candles.length - 2);
    const recent = snap.candles.slice(Math.max(0, lastClosedIndex - 59), lastClosedIndex + 1);
    const idx = lastClosedIndex;
    const bbmaNow = {
      upperBB: snap.bbmaSeries.upperBB[idx]?.value,
      midBB: snap.bbmaSeries.midBB[idx]?.value,
      lowerBB: snap.bbmaSeries.lowerBB[idx]?.value,
      ma5High: snap.bbmaSeries.ma5High[idx]?.value,
      ma5Low: snap.bbmaSeries.ma5Low[idx]?.value,
      ma10High: snap.bbmaSeries.ma10High[idx]?.value,
      ma10Low: snap.bbmaSeries.ma10Low[idx]?.value,
    };
    return {
      timeframe: snap.timeframe,
      source: snap.mt5TerminalState.connected
        ? `MT5 Terminal (${snap.mt5TerminalState.terminalPath})`
        : 'Synthetic/demo feed (not broker market data)',
      currentBid: snap.bid,
      currentAsk: snap.ask,
      lastClosedCandle: recent[recent.length - 1],
      atr: snap.atr,
      bbmaIndicators: bbmaNow,
      volumeNote: snap.mt5TerminalState.connected
        ? 'Candle volume is MT5 tick volume, not centralized traded volume or order-book delta.'
        : 'Synthetic demo volume; do not infer real order flow.',
      closedOHLC: recent.map((c) => ({
        o: c.open,
        h: c.high,
        l: c.low,
        c: c.close,
        v: c.volume,
      })),
    };
  };

  onStage?.({
    stage: 'scan',
    status: 'done',
    summary: `Loaded closed-candle evidence for ${tfs.join(' / ')}`,
    detail: ltfSnapshot.mt5TerminalState.connected
      ? 'Using MT5 candles and computed BBMA indicators; candidate ICT structures are assessed from OHLC.'
      : 'Using synthetic demo candles. Connect MT5 for analysis of broker market data.',
    timestamp: Date.now(),
  });

  const selectedProvider: LlmProviderId = llmProvider || getDefaultLlmProvider(env);
  const providerMeta = getLlmProviderStatuses(env).find((p) => p.id === selectedProvider);

  // STAGE 3: DEBATE (Selected Multi-LLM Deep Reasoning + Adversarial Bull vs Bear Debate)
  onStage?.({
    stage: 'debate',
    status: 'active',
    summary: `Running ${providerMeta?.label || selectedProvider} (${providerMeta?.model || 'model'}) Bull vs. Bear audit...`,
    detail: strictMode
      ? 'Testing ICT vs. BBMA alignment against 72% Strict Mode conviction gate.'
      : 'Synthesizing confluence score, invalidation level, and alternative scenario.',
    timestamp: Date.now(),
  });

  const lessonsText =
    Array.isArray(journalLessons) && journalLessons.length > 0
      ? journalLessons.slice(0, 8).map((l, i) => `${i + 1}. ${l}`).join('\n')
      : 'No prior closed journal lessons available.';

  const analysisPrompt = `Analyze the supplied market data for ${spec.symbol} (${spec.displayName}), Trading Style: ${validStyle}, Strict Mode: ${strictMode ? 'ENABLED (72% confidence and 1:1.8 R:R minimum)' : 'DISABLED (do not apply numeric confidence or R:R thresholds)'}.
Current Session: ${ltfSnapshot.session}
Data Feed Source: ${ltfSnapshot.mt5TerminalState.connected ? `MetaTrader 5 broker candles (${ltfSnapshot.mt5TerminalState.terminalPath})` : 'SYNTHETIC DEMO DATA — not live market prices'}
Current Bid/Ask: ${ltfSnapshot.bid} / ${ltfSnapshot.ask} (Spread: ${ltfSnapshot.spreadPips} pips, PipSize: ${spec.pipSize}, Digits: ${spec.digits})

KNOWLEDGE BASE RULES (RAG CONTEXT):
${FULL_KNOWLEDGE_BASE_MARKDOWN}

SELF-LEARNING JOURNAL LESSONS FROM TRADER HISTORY:
${lessonsText}

MULTI-TIMEFRAME LIVE TELEMETRY:
- HTF (${tfs[0]}): ${JSON.stringify(summarizeCandles(htfSnapshot))}
- MTF (${tfs[1]}): ${JSON.stringify(summarizeCandles(mtfSnapshot))}
- LTF (${tfs[2]}): ${JSON.stringify(summarizeCandles(ltfSnapshot))}

DECISION REQUIREMENTS:
1. Compare ICT and BBMA independently; do not require both to agree. Select primaryStrategy as ICT, BBMA, ICT+BBMA (only when both confirm the same direction), or NONE.
2. Provide BUY/SELL when either playbook has a valid, observable trigger, coherent timeframe context, and defined stop/target. Do not mark NO_TRADE merely because the unselected playbook is unconfirmed.
3. Use NO_TRADE only when neither playbook qualifies, the candles are inadequate, or material evidence invalidates the candidate. Name the missing confirmation in executiveThesis and invalidationReason.
4. Do not treat the currently forming candle as confirmation. The closedOHLC arrays contain the latest closed bars; currentBid/currentAsk are live reference prices.
5. ICT/BBMA candidate markers and zones are not supplied as verified facts. Derive claims from the supplied closed OHLC and BBMA values; never invent levels, sweeps, FVGs, MSS, or sequence stages.
6. Market structure: keep HTF bias, MTF structure, and LTF trigger distinct. If a valid candidate is a countertrend setup, identify that risk rather than automatically rejecting it.
7. Give realistic levels near ${ltfSnapshot.bid}, to ${spec.digits} decimal places. For BUY require stopLoss < entry < takeProfit1 < takeProfit2 and invalidation <= stopLoss; for SELL reverse the inequalities.
8. Explain the best opposing case in debateTranscript. List only material contradictions that invalidate or weaken the selected playbook; do not call an unqualified secondary playbook a contradiction.
9. Apply the numeric 72% confidence and 1:1.8 R:R gates only when Strict Mode is ENABLED. Never increase confidence or invent a setup just to produce a trade.`;

  const llmResult = await runStructuredLlmAnalysis({
    provider: selectedProvider,
    systemInstruction: DEEP_REASONING_SYSTEM_PROMPT,
    prompt: analysisPrompt,
    env,
  });

  const parsed = JSON.parse(llmResult.rawJson);
  const clampedConfidence = Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 0)));
  const validDirections = ['BUY', 'SELL', 'NO_TRADE'] as const;
  if (!validDirections.includes(parsed.direction)) {
    throw new Error('Analysis model returned an invalid direction; rerun the analysis.');
  }
  const validStrategies = ['ICT', 'BBMA', 'ICT+BBMA', 'NONE'] as const;
  if (!validStrategies.includes(parsed.primaryStrategy)) {
    throw new Error('Analysis model returned an invalid primaryStrategy; rerun the analysis.');
  }

  let finalDirection = parsed.direction as DeepSignalResult['direction'];
  let finalHighConviction = Boolean(parsed.highConviction) && clampedConfidence >= 78;
  let finalConvictionLabel =
    parsed.convictionLabel || (finalHighConviction ? 'High Conviction Setup' : 'Qualified Setup');

  const parsedLevels = {
    entry: Number(parsed.entry),
    stopLoss: Number(parsed.stopLoss),
    takeProfit1: Number(parsed.takeProfit1),
    takeProfit2: Number(parsed.takeProfit2),
    invalidation: Number(parsed.invalidation),
  };
  const levelsAreFiniteAndPositive = Object.values(parsedLevels).every(
    (price) => Number.isFinite(price) && price > 0
  );
  const levelsAreOrdered =
    finalDirection === 'BUY'
      ? parsedLevels.stopLoss < parsedLevels.entry &&
        parsedLevels.entry < parsedLevels.takeProfit1 &&
        parsedLevels.takeProfit1 < parsedLevels.takeProfit2 &&
        parsedLevels.invalidation <= parsedLevels.stopLoss
      : finalDirection === 'SELL'
        ? parsedLevels.stopLoss > parsedLevels.entry &&
          parsedLevels.entry > parsedLevels.takeProfit1 &&
          parsedLevels.takeProfit1 > parsedLevels.takeProfit2 &&
          parsedLevels.invalidation >= parsedLevels.stopLoss
        : true;
  const maximumEntryDistance = Math.max(ltfSnapshot.atr * 2, spec.pipSize * 50);
  let executionValidationMessage: string | undefined;
  if (finalDirection !== 'NO_TRADE') {
    if (!levelsAreFiniteAndPositive || !levelsAreOrdered) {
      executionValidationMessage = 'The AI returned invalid or directionally inconsistent price levels. No trade levels are published.';
    } else if (Math.abs(parsedLevels.entry - ltfSnapshot.bid) > maximumEntryDistance) {
      executionValidationMessage = `The AI entry (${parsedLevels.entry}) is too far from the live MT5 price (${ltfSnapshot.bid}); the proposed signal was rejected.`;
    }
    if (executionValidationMessage) {
      finalDirection = 'NO_TRADE';
      finalHighConviction = false;
      finalConvictionLabel = 'Rejected: price validation failed';
    }
  }

  const stopDistance = levelsAreFiniteAndPositive
    ? Math.abs(parsedLevels.entry - parsedLevels.stopLoss)
    : 0;
  const calculatedRiskReward =
    stopDistance > 0
      ? Math.abs(parsedLevels.takeProfit1 - parsedLevels.entry) / stopDistance
      : 0;
  if (
    finalDirection !== 'NO_TRADE' &&
    strictMode &&
    (clampedConfidence < 72 || calculatedRiskReward < 1.8)
  ) {
    finalDirection = 'NO_TRADE';
    finalHighConviction = false;
    finalConvictionLabel = 'Stand Aside — Strict Filter (< 72% Gate)';
    executionValidationMessage =
      clampedConfidence < 72
        ? `Strict Mode requires at least 72% confidence; this setup scored ${clampedConfidence}%.`
        : `Strict Mode requires at least 1:1.8 R:R; the price levels calculate to 1:${calculatedRiskReward.toFixed(2)}.`;
  }

  const hasPublishedTradeLevels = finalDirection !== 'NO_TRADE';
  const pipStop = hasPublishedTradeLevels
    ? Math.max(1, Math.round((stopDistance / spec.pipSize) * 10) / 10)
    : 0;

  const result: DeepSignalResult = {
    id: `sig_${symbol}_${Date.now()}`,
    symbol: spec.symbol,
    style: validStyle,
    primaryTimeframe: tfs[2],
    timeframesAnalyzed: tfs,
    llmProvider: llmResult.provider,
    llmModel: llmResult.model,
    direction: finalDirection,
    primaryStrategy: parsed.primaryStrategy,
    referencePrice: ltfSnapshot.bid,
    executionValidationMessage,
    confidence: clampedConfidence,
    highConviction: finalHighConviction,
    convictionLabel: finalConvictionLabel,
    session: parsed.session || ltfSnapshot.session,
    entry: hasPublishedTradeLevels ? Number(parsedLevels.entry.toFixed(spec.digits)) : ltfSnapshot.bid,
    stopLoss: hasPublishedTradeLevels ? Number(parsedLevels.stopLoss.toFixed(spec.digits)) : 0,
    takeProfit1: hasPublishedTradeLevels ? Number(parsedLevels.takeProfit1.toFixed(spec.digits)) : 0,
    takeProfit2: hasPublishedTradeLevels ? Number(parsedLevels.takeProfit2.toFixed(spec.digits)) : 0,
    invalidation: hasPublishedTradeLevels ? Number(parsedLevels.invalidation.toFixed(spec.digits)) : 0,
    riskReward: hasPublishedTradeLevels ? Math.round(calculatedRiskReward * 100) / 100 : 0,
    pipStop,
    ictAnalysis: parsed.ictAnalysis,
    bbmaAnalysis: parsed.bbmaAnalysis,
    orderFlow: parsed.orderFlow,
    debateTranscript: parsed.debateTranscript,
    timeframeBreakdown: parsed.timeframeBreakdown,
    contradictions: Array.isArray(parsed.contradictions) ? parsed.contradictions : [],
    cautionTags: Array.isArray(parsed.cautionTags) ? parsed.cautionTags : [],
    alternativeScenario: parsed.alternativeScenario,
    invalidationReason: executionValidationMessage || parsed.invalidationReason,
    executiveThesis: executionValidationMessage
      ? `${executionValidationMessage} Live reference price: ${ltfSnapshot.bid}.`
      : parsed.executiveThesis,
    selfLearningApplied: parsed.selfLearningApplied,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    markers: ltfSnapshot.detectedMarkers,
    zones: ltfSnapshot.detectedZones,
  };

  onStage?.({
    stage: 'debate',
    status: 'done',
    summary: `${providerMeta?.label || llmResult.provider} adjudicated at ${clampedConfidence}% (${result.contradictions.length} contradictions)`,
    detail: result.debateTranscript.riskOfficerVerdict,
    timestamp: Date.now(),
  });

  // STAGE 4: PUBLISHED
  onStage?.({
    stage: 'published',
    status: 'done',
    summary:
      result.direction === 'NO_TRADE'
        ? `Published Verdict: Stand Aside (${result.confidence}% < Strict Gate)`
        : `Published ${result.direction} Signal · Entry ${result.entry} · R:R 1:${result.riskReward}`,
    detail: `${result.convictionLabel} · Engine: ${llmResult.model}`,
    timestamp: Date.now(),
  });

  return { signal: result, snapshot: ltfSnapshot };
}

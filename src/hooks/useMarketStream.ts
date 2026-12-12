import { useEffect, useState } from 'react';
import { apiFetch, responseError } from '../lib/api';
import type {
  CandleBar,
  MarketDataSource,
  TradingStyle,
} from '../types/trading';

export interface MarketStreamState {
  tick: { bid: number; ask: number; candle: CandleBar } | null;
  status: 'live' | 'reconnecting' | 'demo' | 'none';
  label: 'Live' | 'Reconnecting' | 'Demo data' | 'No data source';
  reason: string;
  source: MarketDataSource;
}

interface UseMarketStreamOptions {
  enabled: boolean;
  symbol: string;
  style: TradingStyle;
  timeframe: string;
}

function isCandleBar(value: unknown): value is CandleBar {
  if (typeof value !== 'object' || value === null) return false;
  const candle = value as Record<string, unknown>;
  return [candle.time, candle.open, candle.high, candle.low, candle.close, candle.volume]
    .every((number) => typeof number === 'number' && Number.isFinite(number));
}

function isMarketStreamTick(value: unknown): value is {
  bid: number;
  ask: number;
  candle: CandleBar;
  source: MarketDataSource;
  marketStatus: {
    source: MarketDataSource;
    label: 'Live' | 'Demo data' | 'No data source';
    reason: string;
  };
} {
  if (typeof value !== 'object' || value === null) return false;
  const tick = value as Record<string, unknown>;
  if (
    typeof tick.bid !== 'number' ||
    typeof tick.ask !== 'number' ||
    !isCandleBar(tick.candle) ||
    !['mt5', 'demo', 'none'].includes(String(tick.source))
  ) {
    return false;
  }
  if (typeof tick.marketStatus !== 'object' || tick.marketStatus === null) return false;
  const status = tick.marketStatus as Record<string, unknown>;
  return (
    ['mt5', 'demo', 'none'].includes(String(status.source)) &&
    typeof status.reason === 'string'
  );
}

export function useMarketStream({
  enabled,
  symbol,
  style,
  timeframe,
}: UseMarketStreamOptions): MarketStreamState {
  const [state, setState] = useState<MarketStreamState>({
    tick: null,
    status: 'reconnecting',
    label: 'Reconnecting',
    reason: 'Opening market stream',
    source: 'none',
  });

  useEffect(() => {
    if (!enabled) {
      setState({
        tick: null,
        status: 'none',
        label: 'No data source',
        reason: 'Market stream is disabled',
        source: 'none',
      });
      return;
    }

    const controller = new AbortController();
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retryIndex = 0;
    let stopped = false;

    const scheduleRetry = (reason: string) => {
      if (stopped) return;
      const delays = [1_000, 2_000, 5_000, 15_000];
      const delay = delays[Math.min(retryIndex, delays.length - 1)];
      retryIndex += 1;
      setState((current) => ({
        ...current,
        status: 'reconnecting',
        label: 'Reconnecting',
        reason,
        source: 'none',
      }));
      retryTimer = setTimeout(() => void connect(), delay);
    };

    const connect = async () => {
      if (stopped) return;
      let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
      try {
        const url = `/api/market-stream/${encodeURIComponent(symbol)}?style=${encodeURIComponent(style)}&timeframe=${encodeURIComponent(timeframe)}`;
        const response = await apiFetch(url, { signal: controller.signal });
        if (!response.ok || !response.body) {
          throw await responseError(response, 'Market stream could not be opened.');
        }

        reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!stopped) {
          const { value, done } = await reader.read();
          if (done) throw new Error('Market stream closed. Reconnecting.');
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';
          for (const block of blocks) {
            const dataLine = block.split('\n').find((line) => line.startsWith('data: '));
            if (!dataLine) continue;
            const tick: unknown = JSON.parse(dataLine.slice(6));
            if (!isMarketStreamTick(tick)) continue;

            retryIndex = 0;
            const source = tick.source;
            setState({
              tick: { bid: tick.bid, ask: tick.ask, candle: tick.candle },
              status: source === 'mt5'
                ? 'live'
                : source === 'demo'
                  ? 'demo'
                  : 'none',
              label: tick.marketStatus.label,
              reason: tick.marketStatus.reason,
              source,
            });
          }
        }
      } catch (error) {
        if (!stopped && !controller.signal.aborted) {
          scheduleRetry(error instanceof Error ? error.message : 'Market stream failed.');
        }
      } finally {
        if (reader) await reader.cancel().catch(() => undefined);
      }
    };

    void connect();
    return () => {
      stopped = true;
      controller.abort();
      if (retryTimer !== undefined) clearTimeout(retryTimer);
    };
  }, [enabled, symbol, style, timeframe]);

  return state;
}

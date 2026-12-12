import React, { useEffect, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
} from 'lightweight-charts';
import { Button, Card, Chip } from '@heroui/react';
import { Eye, EyeOff, Layers, Terminal } from 'lucide-react';
import type { CandleBar, DeepSignalResult, MarketSnapshot } from '../types/trading';
import type { MarketStreamState } from '../hooks/useMarketStream';

interface TradingChartProps {
  snapshot: MarketSnapshot | null;
  liveTick: { bid: number; ask: number; candle: CandleBar } | null;
  signal: DeepSignalResult | null;
  activeTimeframe: string;
  onTimeframeChange: (tf: string) => void;
  availableTimeframes: string[];
  marketStatus: MarketStreamState;
  onOpenMt5Modal: () => void;
}

export const TradingChart: React.FC<TradingChartProps> = ({
  snapshot,
  liveTick,
  signal,
  activeTimeframe,
  onTimeframeChange,
  availableTimeframes,
  marketStatus,
  onOpenMt5Modal,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const [showBBMA, setShowBBMA] = useState(true);
  const [showAnnotations, setShowAnnotations] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !snapshot) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: '#0B0B0F' },
        textColor: '#A1A1AA',
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.045)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.045)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(161, 161, 170, 0.3)', labelBackgroundColor: '#20242E' },
        horzLine: { color: 'rgba(161, 161, 170, 0.3)', labelBackgroundColor: '#20242E' },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.08)',
        scaleMargins: { top: 0.14, bottom: 0.14 },
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.08)',
        timeVisible: true,
        secondsVisible: false,
      },
      width: el.clientWidth,
      height: 510,
    });

    chartRef.current = chart;

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#22C55E',
      downColor: '#EF4444',
      borderUpColor: '#22C55E',
      borderDownColor: '#EF4444',
      wickUpColor: '#22C55E',
      wickDownColor: '#EF4444',
      priceFormat: {
        type: 'price',
        precision: snapshot.digits,
        minMove: 1 / Math.pow(10, snapshot.digits),
      },
    });
    candleSeriesRef.current = candleSeries;

    candleSeries.setData(
      snapshot.candles.map((c) => ({
        time: c.time as unknown as import('lightweight-charts').Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    if (showBBMA) {
      const addLine = (
        data: { time: number; value: number }[],
        color: string,
        lineWidth: 1 | 2 = 1,
        lineStyle = LineStyle.Solid
      ) => {
        const s = chart.addSeries(LineSeries, {
          color,
          lineWidth,
          lineStyle,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        s.setData(
          data.map((d) => ({
            time: d.time as unknown as import('lightweight-charts').Time,
            value: d.value,
          }))
        );
      };

      addLine(snapshot.bbmaSeries.upperBB, 'rgba(91, 92, 226, 0.48)', 1, LineStyle.Solid);
      addLine(snapshot.bbmaSeries.midBB, 'rgba(161, 161, 170, 0.56)', 1, LineStyle.Dashed);
      addLine(snapshot.bbmaSeries.lowerBB, 'rgba(91, 92, 226, 0.48)', 1, LineStyle.Solid);
      addLine(snapshot.bbmaSeries.ma5High, 'rgba(161, 161, 170, 0.42)', 1, LineStyle.Dotted);
      addLine(snapshot.bbmaSeries.ma5Low, 'rgba(113, 113, 122, 0.55)', 1, LineStyle.Dotted);
    }

    if (showAnnotations) {
      const markersToPlot = (signal?.markers && signal.markers.length > 0 ? signal.markers : snapshot.detectedMarkers).map(
        (m) => ({
          time: m.time as unknown as import('lightweight-charts').Time,
          position: m.position,
          color: m.color,
          shape: m.shape,
          text: m.text,
        })
      );
      createSeriesMarkers(candleSeries, markersToPlot);

      const zonesToPlot = signal?.zones && signal.zones.length > 0 ? signal.zones : snapshot.detectedZones;
      zonesToPlot.forEach((zone) => {
        candleSeries.createPriceLine({
          price: zone.topPrice,
          color: zone.type === 'OTE' ? 'rgba(91, 92, 226, 0.4)' : 'rgba(161, 161, 170, 0.4)',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: false,
          title: `${zone.label} High`,
        });
        candleSeries.createPriceLine({
          price: zone.bottomPrice,
          color: zone.type === 'OTE' ? 'rgba(91, 92, 226, 0.4)' : 'rgba(161, 161, 170, 0.4)',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: false,
          title: `${zone.label} Low`,
        });
      });
    }

    if (signal && signal.symbol === snapshot.symbol && signal.direction !== 'NO_TRADE') {
      candleSeries.createPriceLine({
        price: signal.entry,
        color: '#F8FAFC',
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: 'ENTRY',
      });
      candleSeries.createPriceLine({
        price: signal.stopLoss,
        color: '#EF4444',
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'STOP',
      });
      candleSeries.createPriceLine({
        price: signal.takeProfit1,
        color: '#22C55E',
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'TP1',
      });
      candleSeries.createPriceLine({
        price: signal.takeProfit2,
        color: '#22C55E',
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: 'TP2',
      });
      candleSeries.createPriceLine({
        price: signal.invalidation,
        color: '#5B5CE2',
        lineWidth: 1,
        lineStyle: LineStyle.LargeDashed,
        axisLabelVisible: true,
        title: 'INVALIDATION',
      });
    }

    chart.timeScale().fitContent();

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        chart.applyOptions({ width: entry.contentRect.width });
      }
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
    };
  }, [snapshot, signal, showBBMA, showAnnotations]);

  // Smooth real-time tick update on the rightmost candle
  useEffect(() => {
    if (!candleSeriesRef.current || !liveTick?.candle) return;
    try {
      candleSeriesRef.current.update({
        time: liveTick.candle.time as unknown as import('lightweight-charts').Time,
        open: liveTick.candle.open,
        high: liveTick.candle.high,
        low: liveTick.candle.low,
        close: liveTick.candle.close,
      });
    } catch {
      // ignore out-of-order timestamp during timeframe transition
    }
  }, [liveTick]);

  const currentBid = liveTick?.bid ?? snapshot?.bid;
  const currentAsk = liveTick?.ask ?? snapshot?.ask;

  return (
    <Card className="hero-card overflow-hidden">
      <Card.Header className="flex-row flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-3.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-display text-sm font-semibold text-white">
              {snapshot?.symbol || 'XAUUSD'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{snapshot?.displayName || 'Gold / US Dollar'}</span>
            <span aria-hidden="true">·</span>
            <span>{snapshot?.session || 'London'} Session</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums">
            <span className="text-slate-200">
              Bid <span className="font-semibold text-white">{currentBid !== undefined && snapshot ? currentBid.toFixed(snapshot.digits) : '—'}</span>
            </span>
            <span className="text-slate-200">
              Ask <span className="font-semibold text-white">{currentAsk !== undefined && snapshot ? currentAsk.toFixed(snapshot.digits) : '—'}</span>
            </span>
            <span className="text-slate-400">Spread {snapshot?.spreadPips ?? '—'} pips</span>
            <span className="text-slate-400">ATR {snapshot?.atr ?? '—'}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#20242E] p-1">
            {availableTimeframes.map((tf) => (
              <Button
                key={tf}
                size="sm"
                variant={activeTimeframe === tf ? 'secondary' : 'tertiary'}
                aria-pressed={activeTimeframe === tf}
                onPress={() => onTimeframeChange(tf)}
                className="min-w-9 px-2.5 font-mono text-xs"
              >
                {tf}
              </Button>
            ))}
          </div>

          <Button
            variant={showBBMA ? 'secondary' : 'tertiary'}
            size="sm"
            aria-pressed={showBBMA}
            onPress={() => setShowBBMA((v) => !v)}
          >
            <Layers className="h-3.5 w-3.5" />
            BBMA
          </Button>

          <Button
            variant={showAnnotations ? 'secondary' : 'tertiary'}
            size="sm"
            aria-pressed={showAnnotations}
            onPress={() => setShowAnnotations((v) => !v)}
          >
            {showAnnotations ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            ICT Zones
          </Button>
        </div>
      </Card.Header>

      <Card.Content className="p-0">
        <div ref={containerRef} className="h-[510px] w-full" />
      </Card.Content>

      <Card.Footer className="flex-row flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] px-5 py-2.5 text-[11px] text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span>BB20 (Accent) · Mid BB (Neutral) · MA5 H/L (Neutral)</span>
          <span aria-hidden="true" className="text-slate-700">|</span>
          <span>Auto-Annotations: Liquidity Sweep · MSS/CSAK · FVG · OTE 0.618–0.786</span>
        </div>

        <Button
          variant="tertiary"
          size="sm"
          onPress={onOpenMt5Modal}
          className="max-w-full justify-start gap-2 px-0 font-mono text-[11px] text-slate-300"
        >
          <Chip
            size="sm"
            variant="soft"
            color={marketStatus.status === 'live'
              ? 'success'
              : marketStatus.status === 'demo'
                ? 'warning'
                : 'default'}
          >
            {marketStatus.label}
          </Chip>
          <Terminal className="h-3 w-3 text-slate-400" />
          <span className="truncate max-w-[260px]">
            {marketStatus.reason}
          </span>
        </Button>
      </Card.Footer>
    </Card>
  );
};

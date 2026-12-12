import React, { useState } from 'react';
import { Play, ShieldCheck } from 'lucide-react';
import { Button, Card, Chip, ListBox, Select, Switch, Table } from '@heroui/react';
import { apiFetch, responseError } from '../lib/api';
import { SYMBOL_SPECS_CLIENT, CLIENT_STYLE_TIMEFRAMES } from '../data/symbols';
import type { BacktestSimulationResult, TradingStyle } from '../types/trading';

interface BacktestViewProps {
  onSaveRun: (run: BacktestSimulationResult) => Promise<void>;
}

export const BacktestView: React.FC<BacktestViewProps> = ({ onSaveRun }) => {
  const [symbol, setSymbol] = useState('XAUUSD');
  const [style, setStyle] = useState<TradingStyle>('Intraday');
  const [lookbackDays, setLookbackDays] = useState(90);
  const [strictMode, setStrictMode] = useState(true);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BacktestSimulationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runSimulation = async () => {
    setLoading(true);
    setError(null);
    try {
      const timeframe = CLIENT_STYLE_TIMEFRAMES[style][2];
      const resp = await apiFetch('/api/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol, style, timeframe, lookbackDays, strictMode }),
      });
      if (!resp.ok) throw await responseError(resp, 'Backtest failed');
      const data = await resp.json() as BacktestSimulationResult;
      setResult(data);
      await onSaveRun(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backtest failed');
    } finally {
      setLoading(false);
    }
  };

  // Compute SVG equity curve coordinates
  const svgPoints = (() => {
    if (!result || result.equityCurve.length === 0) return '';
    const values = [0, ...result.equityCurve.map((p) => p.cumulativeR)];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = Math.max(1, max - min);
    return values
      .map((val, idx) => {
        const x = (idx / Math.max(1, values.length - 1)) * 760;
        const y = 170 - ((val - min) / span) * 140;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  })();

  return (
    <div className="space-y-6">
      <Card className="hero-card p-5 sm:p-6">
        <Card.Header className="flex-row flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <Card.Title className="text-lg">Historical Confluence Backtest Engine</Card.Title>
            <p className="text-xs text-slate-400">
              Evaluate Strict Mode (&ge;72% confidence filter) vs. unfiltered setups across historical ICT + BBMA cycles.
            </p>
          </div>
          <Button onPress={runSimulation} isDisabled={loading} className="desk-cta whitespace-nowrap">
            <Play className="h-3.5 w-3.5" />
            {loading ? 'Simulating...' : 'Run Backtest'}
          </Button>
        </Card.Header>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <label className="space-y-1.5">
            <span className="text-slate-400">Instrument</span>
            <Select
              fullWidth
              aria-label="Instrument"
              selectedKey={symbol}
              onSelectionChange={(key) => key !== null && setSymbol(String(key))}
              variant="secondary"
            >
              <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
              <Select.Popover>
                <ListBox>
                  {Object.keys(SYMBOL_SPECS_CLIENT).map((sym) => (
                    <ListBox.Item key={sym} id={sym} textValue={sym}>{sym}<ListBox.ItemIndicator /></ListBox.Item>
                  ))}
                </ListBox>
              </Select.Popover>
            </Select>
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-400">Desk Style</span>
            <Select
              fullWidth
              aria-label="Desk Style"
              selectedKey={style}
              onSelectionChange={(key) => key !== null && setStyle(String(key) as TradingStyle)}
              variant="secondary"
            >
              <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
              <Select.Popover>
                <ListBox>
                  <ListBox.Item id="Scalping" textValue="Scalping (H1 / M15 / M5)">Scalping (H1 / M15 / M5)<ListBox.ItemIndicator /></ListBox.Item>
                  <ListBox.Item id="Intraday" textValue="Intraday (H4 / H1 / M15)">Intraday (H4 / H1 / M15)<ListBox.ItemIndicator /></ListBox.Item>
                  <ListBox.Item id="Swing" textValue="Swing (D1 / H4 / H1)">Swing (D1 / H4 / H1)<ListBox.ItemIndicator /></ListBox.Item>
                </ListBox>
              </Select.Popover>
            </Select>
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-400">Lookback Window (Days)</span>
            <Select
              fullWidth
              aria-label="Lookback Window (Days)"
              selectedKey={String(lookbackDays)}
              onSelectionChange={(key) => key !== null && setLookbackDays(Number(key))}
              variant="secondary"
            >
              <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
              <Select.Popover>
                <ListBox>
                  {[30, 60, 90, 180].map((days) => (
                    <ListBox.Item key={days} id={String(days)} textValue={`${days} Days`}>{days} Days<ListBox.ItemIndicator /></ListBox.Item>
                  ))}
                </ListBox>
              </Select.Popover>
            </Select>
          </label>

          <div className="space-y-1.5">
            <span className="text-slate-400">Strict Gate (&ge; 72%)</span>
            <Switch isSelected={strictMode} onChange={setStrictMode}>
              <Switch.Content className="flex min-h-10 items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {strictMode ? 'Strict Filter Active' : 'Unfiltered Mode'}
                </span>
                <Switch.Control><Switch.Thumb /></Switch.Control>
              </Switch.Content>
            </Switch>
          </div>
        </div>

        {error && <Chip color="danger" variant="soft" className="mt-4 whitespace-normal">{error}</Chip>}
      </Card>

      {result && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 font-mono tabular-nums">
            <Card className="hero-card"><Card.Content className="p-4">
              <div className="text-xs font-sans text-slate-400">Net Return</div>
              <div className={`mt-1 text-xl font-bold ${result.netR >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {result.netR >= 0 ? '+' : ''}{result.netR}R
              </div>
              <div className="text-[11px] font-sans text-slate-500">Expectancy {result.expectancyR}R / trade</div>
            </Card.Content></Card>
            <Card className="hero-card"><Card.Content className="p-4">
              <div className="text-xs font-sans text-slate-400">Win Rate</div>
              <div className="mt-1 text-xl font-bold text-white">{result.winRate}%</div>
              <div className="text-[11px] font-sans text-slate-500">{result.wins}W / {result.losses}L</div>
            </Card.Content></Card>
            <Card className="hero-card"><Card.Content className="p-4">
              <div className="text-xs font-sans text-slate-400">Profit Factor</div>
              <div className="mt-1 text-xl font-bold text-emerald-300">{result.profitFactor}</div>
              <div className="text-[11px] font-sans text-slate-500">{result.totalTrades} executed setups</div>
            </Card.Content></Card>
            <Card className="hero-card"><Card.Content className="p-4">
              <div className="text-xs font-sans text-slate-400">Max Drawdown</div>
              <div className="mt-1 text-xl font-bold text-rose-400">-{result.maxDrawdownR}R</div>
              <div className="text-[11px] font-sans text-slate-500">Peak-to-trough</div>
            </Card.Content></Card>
            <Card className="hero-card col-span-2 lg:col-span-1"><Card.Content className="p-4">
              <div className="text-xs font-sans text-slate-400">Low-Conviction Filtered</div>
              <div className="mt-1 text-xl font-bold text-accent">{result.rejectedLowConviction}</div>
              <div className="text-[11px] font-sans text-slate-500">Blocked by &ge;72% strict gate</div>
            </Card.Content></Card>
          </div>

          <Card className="hero-card">
            <Card.Header><Card.Title className="text-sm">Cumulative R-Multiple Equity Curve</Card.Title></Card.Header>
            <Card.Content>
            <div className="w-full overflow-x-auto">
              <svg viewBox="0 0 760 190" className="w-full h-48">
                <line x1="0" y1="170" x2="760" y2="170" stroke="rgba(51,65,85,0.5)" strokeWidth="1" />
                <line x1="0" y1="95" x2="760" y2="95" stroke="rgba(51,65,85,0.3)" strokeDasharray="4 4" strokeWidth="1" />
                <line x1="0" y1="20" x2="760" y2="20" stroke="rgba(51,65,85,0.3)" strokeDasharray="4 4" strokeWidth="1" />
                {svgPoints && (
                  <polyline
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    points={svgPoints}
                  />
                )}
              </svg>
            </div>
            </Card.Content>
          </Card>

          <Card className="hero-card overflow-hidden">
            <Card.Header className="border-b border-white/[0.08] px-6 py-4">
              <Card.Title className="text-sm">Recent Simulated Executions</Card.Title>
            </Card.Header>
            <Table variant="secondary">
              <Table.ScrollContainer>
                <Table.Content aria-label="Recent simulated executions" className="min-w-[850px] text-xs">
                  <Table.Header>
                    <Table.Column>Date</Table.Column>
                    <Table.Column>Direction</Table.Column>
                    <Table.Column>Session</Table.Column>
                    <Table.Column>ICT Confluence</Table.Column>
                    <Table.Column>BBMA Sequence</Table.Column>
                    <Table.Column>Score</Table.Column>
                    <Table.Column>Result</Table.Column>
                  </Table.Header>
                  <Table.Body>
                    {result.trades.map((t) => (
                      <Table.Row key={t.id} id={t.id}>
                        <Table.Cell className="font-mono text-slate-300">{t.date}</Table.Cell>
                        <Table.Cell className={`font-semibold ${t.direction === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}`}>{t.direction}</Table.Cell>
                        <Table.Cell className="text-slate-400">{t.session}</Table.Cell>
                        <Table.Cell className="text-slate-300">{t.ictTag}</Table.Cell>
                        <Table.Cell className="text-slate-400">{t.bbmaStage}</Table.Cell>
                        <Table.Cell className="font-mono text-slate-200">{t.confidence}%</Table.Cell>
                        <Table.Cell className={`font-mono font-semibold ${t.outcome === 'WIN' ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {t.rResult >= 0 ? '+' : ''}{t.rResult}R
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Content>
              </Table.ScrollContainer>
            </Table>
          </Card>
        </>
      )}
    </div>
  );
};

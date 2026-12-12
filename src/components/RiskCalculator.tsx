import React, { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import { Button, Card, Input, ListBox, Select } from '@heroui/react';
import { SYMBOL_SPECS_CLIENT } from '../data/symbols';
import type { DeepSignalResult } from '../types/trading';

interface RiskCalculatorProps {
  accountBalance: number;
  riskPct: number;
  activeSymbol: string;
  prefilledSignal: DeepSignalResult | null;
  onUpdateAccount: (balance: number, riskPct: number) => void;
}

export const RiskCalculator: React.FC<RiskCalculatorProps> = ({
  accountBalance,
  riskPct,
  activeSymbol,
  prefilledSignal,
  onUpdateAccount,
}) => {
  const [symbol, setSymbol] = useState(activeSymbol);
  const [balance, setBalance] = useState(accountBalance);
  const [risk, setRisk] = useState(riskPct);
  const [entry, setEntry] = useState(2648.5);
  const [stopLoss, setStopLoss] = useState(2640.0);
  const [takeProfit, setTakeProfit] = useState(2670.0);

  useEffect(() => {
    setSymbol(activeSymbol);
  }, [activeSymbol]);

  useEffect(() => {
    if (prefilledSignal && prefilledSignal.direction !== 'NO_TRADE') {
      setSymbol(prefilledSignal.symbol);
      setEntry(prefilledSignal.entry);
      setStopLoss(prefilledSignal.stopLoss);
      setTakeProfit(prefilledSignal.takeProfit1);
    }
  }, [prefilledSignal]);

  const spec = SYMBOL_SPECS_CLIENT[symbol] || SYMBOL_SPECS_CLIENT.XAUUSD;
  const riskUsd = Math.max(0, (balance * risk) / 100);
  const stopDistance = Math.abs(entry - stopLoss);
  const stopPips = stopDistance / spec.pipSize;
  const targetDistance = Math.abs(takeProfit - entry);
  const targetPips = targetDistance / spec.pipSize;
  const rrRatio = stopPips > 0 ? targetPips / stopPips : 0;

  const rawLots = stopPips > 0 ? riskUsd / (stopPips * spec.pipValuePerLot) : 0;
  const lotSize = Math.max(0.01, Math.round(rawLots * 100) / 100);
  const projectedRewardUsd = riskUsd * rrRatio;

  return (
    <Card className="hero-card p-5 sm:p-6">
      <Card.Header className="flex-row flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div>
          <Card.Title className="text-lg">Institutional Position & Risk Sizer</Card.Title>
          <p className="text-xs text-slate-400">
            Exact lot sizing calibrated to stop-loss distance, pip value, and strict drawdown caps.
          </p>
        </div>
        <Button variant="secondary" size="sm" onPress={() => onUpdateAccount(balance, risk)}>
          <Calculator className="h-3.5 w-3.5" />
          Save Risk Defaults
        </Button>
      </Card.Header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-400">Instrument</span>
          <Select
            fullWidth
            selectedKey={symbol}
            onSelectionChange={(key) => key !== null && setSymbol(String(key))}
            variant="secondary"
            aria-label="Instrument"
          >
            <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
            <Select.Popover>
              <ListBox>
                {Object.keys(SYMBOL_SPECS_CLIENT).map((sym) => (
                  <ListBox.Item key={sym} id={sym} textValue={sym}>
                    {sym} — {SYMBOL_SPECS_CLIENT[sym].displayName}
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                ))}
              </ListBox>
            </Select.Popover>
          </Select>
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-400">Account Equity (USD)</span>
          <Input
            fullWidth
            type="number"
            min={100}
            step={100}
            value={balance}
            onChange={(e) => setBalance(Number(e.target.value) || 0)}
            className="font-mono tabular-nums"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-400">Risk Per Trade (%)</span>
          <Input
            fullWidth
            type="number"
            min={0.1}
            max={5}
            step={0.1}
            value={risk}
            onChange={(e) => setRisk(Number(e.target.value) || 0)}
            className="font-mono tabular-nums"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-400">Entry Price</span>
          <Input
            fullWidth
            type="number"
            step={spec.pipSize}
            value={entry}
            onChange={(e) => setEntry(Number(e.target.value) || 0)}
            className="font-mono tabular-nums"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-400">Stop Loss Price</span>
          <Input
            fullWidth
            type="number"
            step={spec.pipSize}
            value={stopLoss}
            onChange={(e) => setStopLoss(Number(e.target.value) || 0)}
            className="font-mono tabular-nums text-rose-400"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-400">Take Profit Price</span>
          <Input
            fullWidth
            type="number"
            step={spec.pipSize}
            value={takeProfit}
            onChange={(e) => setTakeProfit(Number(e.target.value) || 0)}
            className="font-mono tabular-nums text-emerald-400"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-800/80 font-mono tabular-nums">
        <Card className="hero-card border-emerald-500/30">
          <Card.Content className="p-4">
          <div className="text-xs font-sans text-slate-400">Recommended Lot Size</div>
          <div className="mt-1 text-2xl font-bold text-accent">{lotSize.toFixed(2)} lots</div>
          <div className="mt-0.5 text-[11px] font-sans text-slate-500">
            {Math.round(lotSize * 100000).toLocaleString()} units notional
          </div>
          </Card.Content>
        </Card>

        <Card className="hero-card">
          <Card.Content className="p-4">
          <div className="text-xs font-sans text-slate-400">Capital at Risk</div>
          <div className="mt-1 text-2xl font-bold text-rose-400">${riskUsd.toFixed(2)}</div>
          <div className="mt-0.5 text-[11px] font-sans text-slate-500">
            Stop Distance: {stopPips.toFixed(1)} pips
          </div>
          </Card.Content>
        </Card>

        <Card className="hero-card">
          <Card.Content className="p-4">
          <div className="text-xs font-sans text-slate-400">Projected Reward</div>
          <div className="mt-1 text-2xl font-bold text-emerald-300">${projectedRewardUsd.toFixed(2)}</div>
          <div className="mt-0.5 text-[11px] font-sans text-slate-500">
            Target Distance: {targetPips.toFixed(1)} pips
          </div>
          </Card.Content>
        </Card>

        <Card className="hero-card">
          <Card.Content className="p-4">
          <div className="text-xs font-sans text-slate-400">Risk : Reward Ratio</div>
          <div className={`mt-1 text-2xl font-bold ${rrRatio >= 1.8 ? 'text-white' : 'text-accent'}`}>
            1 : {rrRatio.toFixed(2)}
          </div>
          <div className="mt-0.5 text-[11px] font-sans text-slate-500">
            {rrRatio >= 1.8 ? 'Passes Strict Desk Minimum (1:1.8)' : 'Below Strict 1:1.8 Minimum'}
          </div>
          </Card.Content>
        </Card>
      </div>
    </Card>
  );
};

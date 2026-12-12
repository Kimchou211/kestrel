import React, { useMemo, useState } from 'react';
import { BookOpen, Plus, Trash2, CheckCircle2, XCircle, Brain } from 'lucide-react';
import { Button, Card, Chip, Input, ListBox, Select, Table } from '@heroui/react';
import { SYMBOL_SPECS_CLIENT } from '../data/symbols';
import type { JournalEntryRecord, TradingStyle } from '../types/trading';

interface JournalViewProps {
  entries: JournalEntryRecord[];
  onSaveEntry: (entry: JournalEntryRecord) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
}

export const JournalView: React.FC<JournalViewProps> = ({
  entries,
  onSaveEntry,
  onDeleteEntry,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [symbol, setSymbol] = useState('XAUUSD');
  const [direction, setDirection] = useState<'BUY' | 'SELL'>('BUY');
  const [style, setStyle] = useState<TradingStyle>('Intraday');
  const [entryPrice, setEntryPrice] = useState(2648.5);
  const [stopLoss, setStopLoss] = useState(2640.0);
  const [takeProfit, setTakeProfit] = useState(2670.0);
  const [lotSize, setLotSize] = useState(0.3);
  const [outcome, setOutcome] = useState<JournalEntryRecord['outcome']>('WIN');
  const [pnlUsd, setPnlUsd] = useState(420);
  const [rMultiple, setRMultiple] = useState(2.2);
  const [bbmaSequence, setBbmaSequence] = useState('EXT -> MHV -> CSAK -> Re-entry');
  const [ictConfluence, setIctConfluence] = useState('SSL Sweep + H1 MSS + Bullish FVG + OTE');
  const [lessonsLearned, setLessonsLearned] = useState('');
  const [saving, setSaving] = useState(false);

  const stats = useMemo(() => {
    const closed = entries.filter((e) => e.outcome !== 'OPEN');
    const wins = closed.filter((e) => e.outcome === 'WIN').length;
    const losses = closed.filter((e) => e.outcome === 'LOSS').length;
    const winRate = closed.length > 0 ? Math.round((wins / closed.length) * 1000) / 10 : 0;
    const netPnl = entries.reduce((sum, e) => sum + (e.pnlUsd || 0), 0);
    const netR = entries.reduce((sum, e) => sum + (e.rMultiple || 0), 0);
    const lessons = entries
      .map((e) => e.lessonsLearned?.trim())
      .filter((x): x is string => Boolean(x));

    return { total: entries.length, wins, losses, winRate, netPnl, netR, lessons };
  }, [entries]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await onSaveEntry({
        id: `jr_${Date.now()}`,
        symbol,
        direction,
        style,
        entryPrice,
        stopLoss,
        takeProfit,
        lotSize,
        outcome,
        pnlUsd: outcome === 'LOSS' ? -Math.abs(pnlUsd) : outcome === 'BREAKEVEN' ? 0 : Math.abs(pnlUsd),
        rMultiple: outcome === 'LOSS' ? -Math.abs(rMultiple) : outcome === 'BREAKEVEN' ? 0 : Math.abs(rMultiple),
        bbmaSequence,
        ictConfluence,
        lessonsLearned,
        createdAt: now,
        updatedAt: now,
      });
      setLessonsLearned('');
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCloseOpenTrade = async (entry: JournalEntryRecord, nextOutcome: 'WIN' | 'LOSS' | 'BREAKEVEN') => {
    const r = nextOutcome === 'WIN' ? 2.0 : nextOutcome === 'LOSS' ? -1.0 : 0;
    const pnl = nextOutcome === 'WIN' ? 400 : nextOutcome === 'LOSS' ? -200 : 0;
    await onSaveEntry({
      ...entry,
      outcome: nextOutcome,
      rMultiple: r,
      pnlUsd: pnl,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-6">
      {/* Performance KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
        <Card className="hero-card"><Card.Content className="p-5">
          <div className="text-xs font-sans text-slate-400">Net Realized P&L</div>
          <div className={`mt-1 text-2xl font-bold ${stats.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {stats.netPnl >= 0 ? '+' : ''}${stats.netPnl.toFixed(2)}
          </div>
          <div className="mt-0.5 text-[11px] font-sans text-slate-500">{stats.total} total logged trades</div>
        </Card.Content></Card>

        <Card className="hero-card"><Card.Content className="p-5">
          <div className="text-xs font-sans text-slate-400">Win Rate</div>
          <div className="mt-1 text-2xl font-bold text-white">{stats.winRate}%</div>
          <div className="mt-0.5 text-[11px] font-sans text-slate-500">
            {stats.wins} Wins · {stats.losses} Losses
          </div>
        </Card.Content></Card>

        <Card className="hero-card"><Card.Content className="p-5">
          <div className="text-xs font-sans text-slate-400">Cumulative R-Multiple</div>
          <div className={`mt-1 text-2xl font-bold ${stats.netR >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {stats.netR >= 0 ? '+' : ''}{stats.netR.toFixed(2)}R
          </div>
          <div className="mt-0.5 text-[11px] font-sans text-slate-500">Strict expectancy tracking</div>
        </Card.Content></Card>

        <Card className="hero-card"><Card.Content className="p-5">
          <div className="text-xs font-sans text-slate-400">Self-Learning Memory</div>
          <div className="mt-1 text-2xl font-bold text-sky-400">{stats.lessons.length}</div>
          <div className="mt-0.5 text-[11px] font-sans text-slate-500">Active lessons fed into AI prompt</div>
        </Card.Content></Card>
      </div>

      {/* Self-Learning Feedback Loop Panel */}
      <Card className="hero-card"><Card.Content className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Brain className="h-5 w-5 text-sky-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-white">Self-Learning Prompt Calibration Active</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Every lesson recorded in your journal is automatically injected into the AI Deep Analysis Engine to penalize repeating mistakes and reinforce your highest-expectancy ICT + BBMA setups.
            </p>
          </div>
        </div>

        <Button onPress={() => setShowForm((v) => !v)} className="desk-cta shrink-0 whitespace-nowrap">
          <Plus className="h-4 w-4" />
          {showForm ? 'Close Form' : 'Log Execution'}
        </Button>
      </Card.Content></Card>

      {showForm && (
        <Card className="hero-card"><Card.Content>
        <form onSubmit={handleCreate} className="space-y-4 p-1">
          <h3 className="text-base font-semibold text-white">New Trade Execution Record</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">Pair</span>
              <Select fullWidth aria-label="Pair" selectedKey={symbol} onSelectionChange={(key) => key !== null && setSymbol(String(key))} variant="secondary">
                <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
                <Select.Popover><ListBox>{Object.keys(SYMBOL_SPECS_CLIENT).map((s) => <ListBox.Item key={s} id={s} textValue={s}>{s}<ListBox.ItemIndicator /></ListBox.Item>)}</ListBox></Select.Popover>
              </Select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Direction</span>
              <Select fullWidth aria-label="Direction" selectedKey={direction} onSelectionChange={(key) => key !== null && setDirection(String(key) as 'BUY' | 'SELL')} variant="secondary">
                <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
                <Select.Popover><ListBox>
                  <ListBox.Item id="BUY" textValue="BUY">BUY<ListBox.ItemIndicator /></ListBox.Item>
                  <ListBox.Item id="SELL" textValue="SELL">SELL<ListBox.ItemIndicator /></ListBox.Item>
                </ListBox></Select.Popover>
              </Select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Style</span>
              <Select fullWidth aria-label="Style" selectedKey={style} onSelectionChange={(key) => key !== null && setStyle(String(key) as TradingStyle)} variant="secondary">
                <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
                <Select.Popover><ListBox>
                  <ListBox.Item id="Scalping" textValue="Scalping">Scalping<ListBox.ItemIndicator /></ListBox.Item>
                  <ListBox.Item id="Intraday" textValue="Intraday">Intraday<ListBox.ItemIndicator /></ListBox.Item>
                  <ListBox.Item id="Swing" textValue="Swing">Swing<ListBox.ItemIndicator /></ListBox.Item>
                </ListBox></Select.Popover>
              </Select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Outcome</span>
              <Select fullWidth aria-label="Outcome" selectedKey={outcome} onSelectionChange={(key) => key !== null && setOutcome(String(key) as JournalEntryRecord['outcome'])} variant="secondary">
                <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
                <Select.Popover><ListBox>
                  {(['WIN', 'LOSS', 'BREAKEVEN', 'OPEN'] as const).map((value) => <ListBox.Item key={value} id={value} textValue={value}>{value}<ListBox.ItemIndicator /></ListBox.Item>)}
                </ListBox></Select.Popover>
              </Select>
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">Entry Price</span>
              <Input fullWidth type="number" step="any" value={entryPrice} onChange={(e) => setEntryPrice(Number(e.target.value))} className="font-mono tabular-nums" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Stop Loss</span>
              <Input fullWidth type="number" step="any" value={stopLoss} onChange={(e) => setStopLoss(Number(e.target.value))} className="font-mono tabular-nums" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Take Profit</span>
              <Input fullWidth type="number" step="any" value={takeProfit} onChange={(e) => setTakeProfit(Number(e.target.value))} className="font-mono tabular-nums" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Lot Size</span>
              <Input fullWidth type="number" step="0.01" value={lotSize} onChange={(e) => setLotSize(Number(e.target.value))} className="font-mono tabular-nums" />
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">P&L (USD magnitude)</span>
              <Input fullWidth type="number" step="any" value={pnlUsd} onChange={(e) => setPnlUsd(Number(e.target.value))} className="font-mono tabular-nums" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">R-Multiple (magnitude)</span>
              <Input fullWidth type="number" step="0.1" value={rMultiple} onChange={(e) => setRMultiple(Number(e.target.value))} className="font-mono tabular-nums" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">BBMA Sequence</span>
              <Input fullWidth type="text" value={bbmaSequence} onChange={(e) => setBbmaSequence(e.target.value)} />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">ICT Confluence</span>
              <Input fullWidth type="text" value={ictConfluence} onChange={(e) => setIctConfluence(e.target.value)} />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">Lesson Learned (Fed into AI Self-Learning Loop)</span>
            <textarea
              rows={2}
              value={lessonsLearned}
              onChange={(e) => setLessonsLearned(e.target.value)}
              placeholder="e.g., Avoid NY lunch entries when H1 BBMA Momentum conflicts with M15 Inducement."
              className="w-full rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-white placeholder:text-slate-600"
            />
          </label>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onPress={() => setShowForm(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" isDisabled={saving} className="desk-cta">
              {saving ? 'Saving...' : 'Save Trade Entry'}
            </Button>
          </div>
        </form>
        </Card.Content></Card>
      )}

      {/* Journal Ledger Table */}
      <Card className="hero-card overflow-hidden">
        <Card.Header className="flex-row items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <Card.Title className="text-sm">Execution Ledger</Card.Title>
          <Chip size="sm" variant="soft">{entries.length} records</Chip>
        </Card.Header>

        {entries.length === 0 ? (
          <Card.Content className="p-10 text-center">
            <BookOpen className="mx-auto h-8 w-8 text-slate-500" />
            <h4 className="mt-3 text-sm font-semibold text-slate-200">No Journal Entries Yet</h4>
            <p className="mt-1 text-xs text-slate-400">
              Log your first execution from the Signal Desk or click "Log Execution" above to train the self-learning loop.
            </p>
          </Card.Content>
        ) : (
          <Table variant="secondary">
            <Table.ScrollContainer>
              <Table.Content aria-label="Execution ledger" className="min-w-[1050px] text-xs">
                <Table.Header>
                  <Table.Column isRowHeader>Instrument</Table.Column>
                  <Table.Column>Direction</Table.Column>
                  <Table.Column>Entry / SL / TP</Table.Column>
                  <Table.Column>Lots</Table.Column>
                  <Table.Column>Outcome</Table.Column>
                  <Table.Column>R / P&L</Table.Column>
                  <Table.Column>Lesson</Table.Column>
                  <Table.Column>Actions</Table.Column>
                </Table.Header>
                <Table.Body>
                  {entries.map((entry) => (
                    <Table.Row key={entry.id} id={entry.id}>
                      <Table.Cell>
                        <div className="font-semibold text-white">{entry.symbol}</div>
                        <div className="text-[11px] text-slate-500">{entry.style}</div>
                      </Table.Cell>
                      <Table.Cell>
                        <Chip size="sm" variant="soft" color={entry.direction === 'BUY' ? 'success' : 'danger'}>{entry.direction}</Chip>
                      </Table.Cell>
                      <Table.Cell className="font-mono tabular-nums text-slate-300">
                        {entry.entryPrice} / {entry.stopLoss} / {entry.takeProfit}
                      </Table.Cell>
                      <Table.Cell className="font-mono tabular-nums text-slate-300">{entry.lotSize}</Table.Cell>
                      <Table.Cell>
                        <Chip
                          size="sm"
                          variant="soft"
                          color={entry.outcome === 'WIN' ? 'success' : entry.outcome === 'LOSS' ? 'danger' : entry.outcome === 'OPEN' ? 'accent' : 'default'}
                        >
                          {entry.outcome}
                        </Chip>
                      </Table.Cell>
                      <Table.Cell className={`font-mono tabular-nums font-semibold ${entry.pnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {entry.rMultiple >= 0 ? '+' : ''}{entry.rMultiple}R ({entry.pnlUsd >= 0 ? '+' : ''}${entry.pnlUsd})
                      </Table.Cell>
                      <Table.Cell className="max-w-[240px] truncate text-slate-400">
                        <span title={entry.lessonsLearned || entry.ictConfluence}>
                          {entry.lessonsLearned || entry.ictConfluence || '—'}
                        </span>
                      </Table.Cell>
                      <Table.Cell>
                        <div className="inline-flex items-center gap-1">
                          {entry.outcome === 'OPEN' && (
                            <>
                              <Button isIconOnly aria-label="Mark win" variant="tertiary" size="sm" onPress={() => handleCloseOpenTrade(entry, 'WIN')}>
                                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                              </Button>
                              <Button isIconOnly aria-label="Mark loss" variant="tertiary" size="sm" onPress={() => handleCloseOpenTrade(entry, 'LOSS')}>
                                <XCircle className="h-4 w-4 text-rose-400" />
                              </Button>
                            </>
                          )}
                          <Button isIconOnly aria-label="Delete entry" variant="tertiary" size="sm" onPress={() => onDeleteEntry(entry.id)}>
                            <Trash2 className="h-4 w-4 text-slate-500" />
                          </Button>
                        </div>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>
        )}
      </Card>
    </div>
  );
};

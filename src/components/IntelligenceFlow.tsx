import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Card, Chip, Label, ProgressBar } from '@heroui/react';
import { Check, Power, Radar, Scale, Send } from 'lucide-react';
import type {
  DeepSignalResult,
  IntelligenceStage,
  IntelligenceStageUpdate,
  LlmProviderStatus,
} from '../types/trading';

interface IntelligenceFlowProps {
  stages: Record<IntelligenceStage, IntelligenceStageUpdate | null>;
  activeStage: IntelligenceStage | null;
  analyzing: boolean;
  signal: DeepSignalResult | null;
  activeProvider?: LlmProviderStatus;
}

const STAGE_ORDER: {
  id: IntelligenceStage;
  index: string;
  label: string;
  defaultSub: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'wake',
    index: '01',
    label: 'Wake',
    defaultSub: 'Session lock, MT5 feed & journal memory',
    icon: <Power className="h-3.5 w-3.5" />,
  },
  {
    id: 'scan',
    index: '02',
    label: 'Scan',
    defaultSub: '3-TF ICT arrays & BBMA sequence extraction',
    icon: <Radar className="h-3.5 w-3.5" />,
  },
  {
    id: 'debate',
    index: '03',
    label: 'Debate',
    defaultSub: 'Bull vs. Bear thesis & contradiction audit',
    icon: <Scale className="h-3.5 w-3.5" />,
  },
  {
    id: 'published',
    index: '04',
    label: 'Published',
    defaultSub: 'Final BUY / SELL / Strict Gate signal verdict',
    icon: <Send className="h-3.5 w-3.5" />,
  },
];

export const IntelligenceFlow: React.FC<IntelligenceFlowProps> = ({
  stages,
  activeStage,
  analyzing,
  signal,
  activeProvider,
}) => {
  const prefersReduced = useReducedMotion();

  const completedCount = STAGE_ORDER.filter((s) => stages[s.id]?.status === 'done').length;
  const activeIdx = activeStage ? STAGE_ORDER.findIndex((s) => s.id === activeStage) : -1;
  const progressFraction =
    completedCount === 4
      ? 1
      : activeIdx >= 0
      ? Math.max(0.12, (activeIdx + 0.5) / 4)
      : signal
      ? 1
      : 0;

  return (
    <Card className="hero-card overflow-hidden">
      <Card.Header className="flex-row flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-display text-xs font-semibold uppercase tracking-wider text-slate-200">
            Analysis Intelligence Flow
          </span>
          <span className="text-xs text-slate-500">
            Wake · Scan · Debate · Published
          </span>
          {activeProvider && <Chip size="sm" variant="soft" color="accent">{activeProvider.label} · {activeProvider.model}</Chip>}
        </div>

        <Chip size="sm" variant="soft" color={analyzing ? 'accent' : signal?.direction === 'BUY' ? 'success' : signal?.direction === 'SELL' ? 'danger' : 'default'} className="font-mono tabular-nums">
          {analyzing
            ? `Stage ${Math.min(4, Math.max(1, activeIdx + 1))}/4 executing`
            : signal
            ? signal.direction === 'NO_TRADE'
              ? 'Published: Strict Filter Hold'
              : `Published: ${signal.direction} (${signal.confidence}%)`
            : 'Idle · Ready to wake'}
        </Chip>
      </Card.Header>

      <ProgressBar aria-label="Analysis pipeline progress" value={progressFraction * 100} className="px-5 pt-3">
        <Label className="sr-only">Analysis pipeline progress</Label>
        <ProgressBar.Track><ProgressBar.Fill /></ProgressBar.Track>
      </ProgressBar>

      <Card.Content className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 lg:grid-cols-4">
        {STAGE_ORDER.map((step) => {
          const st = stages[step.id];
          const isActive = analyzing && activeStage === step.id && st?.status !== 'done';
          const isDone = st?.status === 'done' || (!analyzing && Boolean(signal));

          const publishedColor =
            step.id === 'published' && isDone && signal
              ? signal.direction === 'BUY'
                ? 'text-emerald-400'
                : signal.direction === 'SELL'
                ? 'text-rose-400'
                : 'text-accent'
              : '';

          return (
            <motion.div
              key={step.id}
              initial={prefersReduced ? false : { opacity: 0.72 }}
              animate={{
                opacity: isActive || isDone ? 1 : 0.62,
              }}
              transition={{ duration: 0.2 }}
              className={`relative space-y-2 rounded-xl border border-transparent p-4 transition-colors ${
                isActive ? 'border-accent/30 bg-accent/[0.05]' : 'hover:bg-white/[0.02]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-md border text-xs ${
                      isDone
                        ? 'border-accent/30 bg-accent/10 text-accent'
                        : isActive
                        ? 'border-accent/40 bg-accent/10 text-accent'
                        : 'border-white/10 desk-layer-3 text-slate-500'
                    }`}
                  >
                    {isDone ? <Check className="h-3.5 w-3.5" /> : step.icon}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">{step.index}.</span>
                  <span className={`text-xs font-semibold ${publishedColor || 'text-white'}`}>
                    {step.label}
                  </span>
                </div>

                {isActive && (
                  <motion.span
                    className="h-2 w-2 rounded-full bg-accent"
                    animate={prefersReduced ? undefined : { opacity: [0.35, 1, 0.35], scale: [0.9, 1.15, 0.9] }}
                    transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
                  />
                )}
                {isDone && !isActive && (
                  <span className="font-mono text-[10px] text-accent">DONE</span>
                )}
              </div>

              <div className="text-xs text-slate-300 leading-snug min-h-[2rem]">
                {st?.summary ||
                  (step.id === 'published' && signal
                    ? signal.direction === 'NO_TRADE'
                      ? `Stand Aside · ${signal.confidence}% (<72% Gate)`
                      : `Published ${signal.direction} · ${signal.entry} (${signal.confidence}%)`
                    : step.defaultSub)}
              </div>

              {st?.detail && (
                <div className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                  {st.detail}
                </div>
              )}
            </motion.div>
          );
        })}
      </Card.Content>

      {/* Animated Adversarial Bull vs. Bear Debate Panel */}
      <AnimatePresence mode="wait">
        {signal?.debateTranscript && (
          <motion.div
            key={signal.id}
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 border-t border-white/[0.08] text-xs lg:grid-cols-3"
          >
            <Card.Content className="space-y-1.5 border-b border-white/[0.08] p-4 lg:border-b-0 lg:border-r">
              <div className="font-semibold text-accent">Debate · Bull Desk Case</div>
              <p className="text-slate-300 leading-relaxed">{signal.debateTranscript.bullThesis}</p>
            </Card.Content>
            <Card.Content className="space-y-1.5 border-b border-white/[0.08] p-4 lg:border-b-0 lg:border-r">
              <div className="font-semibold text-rose-400">Debate · Bear Desk Counter</div>
              <p className="text-slate-300 leading-relaxed">{signal.debateTranscript.bearCounter}</p>
            </Card.Content>
            <Card.Content className="space-y-1.5 p-4">
              <div className="font-semibold text-accent">Risk Officer Verdict</div>
              <p className="text-slate-300 leading-relaxed">{signal.debateTranscript.riskOfficerVerdict}</p>
            </Card.Content>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
};

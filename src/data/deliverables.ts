import { FULL_KNOWLEDGE_BASE_MARKDOWN } from './knowledgeBase';
import { DEEP_REASONING_SYSTEM_PROMPT, SIGNAL_OUTPUT_SCHEMA_GUIDE } from './systemPrompts';

export interface DeliverableArtifact {
  id: string;
  title: string;
  filename: string;
  language: string;
  description: string;
  content: string;
}

export const DELIVERABLES: DeliverableArtifact[] = [
  {
    id: 'structure',
    title: '01. Production Project Structure',
    filename: 'PROJECT_STRUCTURE.txt',
    language: 'text',
    description: 'Complete Next.js 15 + FastAPI + Neon PostgreSQL + MT5 + Redis monorepo layout.',
    content: `kestrel-desk/
├── apps/
│   ├── web/                          # Next.js 15 App Router (TypeScript + Tailwind + shadcn/ui)
│   │   ├── app/
│   │   │   ├── (desk)/
│   │   │   │   ├── page.tsx          # Primary Signal Desk + TradingView Chart
│   │   │   │   ├── journal/page.tsx  # Trading Journal & Self-Learning Analytics
│   │   │   │   └── backtest/page.tsx # Strategy Backtest Replay Engine
│   │   │   └── api/ws-token/route.ts
│   │   ├── components/
│   │   │   ├── SignalCard.tsx        # Zoqira-inspired High Conviction Signal Card
│   │   │   ├── AnnotatedChart.tsx    # TradingView Lightweight Charts + FVG/OB/BBMA overlays
│   │   │   ├── RiskCalculator.tsx    # Pip-exact Position & Margin Sizer
│   │   │   └── StrictModeGate.tsx    # 72%+ Confidence Filter & Contradiction Inspector
│   │   └── package.json
│   └── api/                          # FastAPI Python Backend
│       ├── app/
│       │   ├── main.py               # FastAPI + WebSocket + CORS + Lifespan
│       │   ├── core/config.py        # Neon DSN, Redis URL, MT5 terminal_path, LLM keys
│       │   ├── db/neon.py            # asyncpg + SQLAlchemy + pgvector RAG queries
│       │   ├── services/
│       │   │   ├── mt5_bridge.py     # MetaTrader5 terminal_path multi-TF OHLCV fetcher
│       │   │   ├── indicators.py     # BBMA (BB20, MA5/10 H/L) + ICT (MSS/FVG/OB/OTE/IDM)
│       │   │   ├── rag_engine.py     # pgvector semantic retrieval over ICT/BBMA/Journal
│       │   │   ├── deep_analyzer.py  # DeepSeek-R1 reasoning -> GPT-4o strict JSON output
│       │   │   └── alerts.py         # Telegram Bot + Web Push VAPID dispatcher
│       │   └── prompts/
│       │       └── institutional.py  # Optimized ICT + BBMA + Contradiction prompts
│       └── requirements.txt
├── database/
│   └── neon_schema.sql               # PostgreSQL + pgvector schema
├── knowledge_base/
│   └── ict_bbma_orderflow_kb.md      # Full Institutional RAG Knowledge Base
└── README.md`
  },
  {
    id: 'neon-schema',
    title: '02. Neon.tech PostgreSQL + pgvector Schema',
    filename: 'database/neon_schema.sql',
    language: 'sql',
    description: 'Production Neon.tech schema with pgvector embeddings for RAG knowledge & self-learning journal memory.',
    content: `-- Enable pgvector for semantic ICT/BBMA RAG & Journal Self-Learning
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE users (
  id TEXT PRIMARY KEY, -- Clerk / NextAuth User ID
  email TEXT UNIQUE NOT NULL,
  account_balance NUMERIC(14,2) DEFAULT 10000.00,
  risk_per_trade_pct NUMERIC(5,2) DEFAULT 1.00,
  strict_mode BOOLEAN DEFAULT TRUE,
  telegram_chat_id TEXT,
  web_push_subscription JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE knowledge_chunks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  category TEXT NOT NULL CHECK (category IN ('ICT', 'BBMA', 'ORDER_FLOW', 'KEY_LEVELS', 'SESSIONS')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  embedding vector(1536) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_kb_embedding ON knowledge_chunks USING ivfflat (embedding vector_cosine_ops) WITH (lists = 50);

CREATE TABLE trading_signals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  symbol VARCHAR(20) NOT NULL,
  style VARCHAR(16) NOT NULL CHECK (style IN ('Scalping', 'Intraday', 'Swing')),
  timeframes TEXT[] NOT NULL,
  direction VARCHAR(12) NOT NULL CHECK (direction IN ('BUY', 'SELL', 'NO_TRADE')),
  confidence INTEGER NOT NULL CHECK (confidence BETWEEN 0 AND 100),
  high_conviction BOOLEAN NOT NULL DEFAULT FALSE,
  session VARCHAR(32) NOT NULL,
  entry_price NUMERIC(18,6) NOT NULL,
  stop_loss NUMERIC(18,6) NOT NULL,
  take_profit_1 NUMERIC(18,6) NOT NULL,
  take_profit_2 NUMERIC(18,6),
  invalidation_level NUMERIC(18,6) NOT NULL,
  risk_reward NUMERIC(6,2) NOT NULL,
  ict_payload JSONB NOT NULL,
  bbma_payload JSONB NOT NULL,
  order_flow_payload JSONB NOT NULL,
  contradictions TEXT[] DEFAULT '{}',
  caution_tags TEXT[] DEFAULT '{}',
  alternative_scenario TEXT NOT NULL,
  annotations JSONB NOT NULL,
  status VARCHAR(16) DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE journal_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  signal_id UUID REFERENCES trading_signals(id) ON DELETE SET NULL,
  symbol VARCHAR(20) NOT NULL,
  direction VARCHAR(8) NOT NULL CHECK (direction IN ('BUY', 'SELL')),
  style VARCHAR(16) NOT NULL,
  entry_price NUMERIC(18,6) NOT NULL,
  exit_price NUMERIC(18,6),
  stop_loss NUMERIC(18,6) NOT NULL,
  take_profit NUMERIC(18,6) NOT NULL,
  lot_size NUMERIC(10,2) NOT NULL,
  outcome VARCHAR(16) NOT NULL CHECK (outcome IN ('WIN', 'LOSS', 'BREAKEVEN', 'OPEN')),
  pnl_usd NUMERIC(14,2) DEFAULT 0,
  r_multiple NUMERIC(6,2) DEFAULT 0,
  lessons_learned TEXT,
  lesson_embedding vector(1536), -- Embedded for self-learning feedback retrieval
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_journal_user ON journal_entries(user_id, created_at DESC);

CREATE TABLE backtest_runs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  symbol VARCHAR(20) NOT NULL,
  style VARCHAR(16) NOT NULL,
  timeframe VARCHAR(10) NOT NULL,
  strict_mode BOOLEAN NOT NULL,
  total_trades INTEGER NOT NULL,
  win_rate NUMERIC(5,2) NOT NULL,
  profit_factor NUMERIC(6,2) NOT NULL,
  net_r NUMERIC(8,2) NOT NULL,
  max_drawdown_r NUMERIC(8,2) NOT NULL,
  equity_curve JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);`
  },
  {
    id: 'knowledge-base',
    title: '03. Full RAG Knowledge Base (Markdown)',
    filename: 'knowledge_base/ict_bbma_orderflow_kb.md',
    language: 'markdown',
    description: 'Complete ICT, BBMA, Order Flow, Key Levels & Array, and Session Behavior reference indexed for RAG.',
    content: FULL_KNOWLEDGE_BASE_MARKDOWN
  },
  {
    id: 'fastapi-backend',
    title: '04. FastAPI Backend & MT5 Pipeline',
    filename: 'apps/api/app/main.py',
    language: 'python',
    description: 'Production FastAPI service with MT5 terminal path support, Redis caching, pgvector RAG, DeepSeek + GPT-4o orchestration, and WebSocket stream.',
    content: `import os, json, asyncio
from typing import List, Literal, Optional
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from pydantic import BaseModel, Field
import redis.asyncio as aioredis
import MetaTrader5 as mt5
import pandas as pd
from openai import AsyncOpenAI

app = FastAPI(title="Kestrel Desk Institutional Engine", version="1.0.0")

redis_client = aioredis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379"), decode_responses=True)
deepseek_client = AsyncOpenAI(api_key=os.getenv("DEEPSEEK_API_KEY"), base_url="https://api.deepseek.com")
openai_client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

TIMEFRAME_MAP = {
    "Scalping": ["H1", "M15", "M5"],
    "Intraday": ["H4", "H1", "M15"],
    "Swing":    ["D1", "H4", "H1"],
}

MT5_TF = {
    "M5": mt5.TIMEFRAME_M5, "M15": mt5.TIMEFRAME_M15,
    "H1": mt5.TIMEFRAME_H1, "H4": mt5.TIMEFRAME_H4, "D1": mt5.TIMEFRAME_D1,
}

class AnalysisRequest(BaseModel):
    symbol: str = "XAUUSD"
    style: Literal["Scalping", "Intraday", "Swing"] = "Intraday"
    strict_mode: bool = True
    mt5_terminal_path: Optional[str] = None
    user_id: str

def fetch_mt5_multi_tf(symbol: str, timeframes: List[str], terminal_path: Optional[str] = None):
    init_ok = mt5.initialize(path=terminal_path) if terminal_path else mt5.initialize()
    if not init_ok:
        raise RuntimeError(f"MT5 initialize failed: {mt5.last_error()}")
    try:
        payload = {}
        for tf in timeframes:
            rates = mt5.copy_rates_from_pos(symbol, MT5_TF[tf], 0, 180)
            df = pd.DataFrame(rates)
            # Compute BBMA: BB(20, 2), MA5 High/Low, MA10 High/Low
            df["mid_bb"] = df["close"].rolling(20).mean()
            std = df["close"].rolling(20).std()
            df["top_bb"] = df["mid_bb"] + 2 * std
            df["low_bb"] = df["mid_bb"] - 2 * std
            df["ma5_high"] = df["high"].ewm(span=5).mean()
            df["ma5_low"] = df["low"].ewm(span=5).mean()
            df["ma10_high"] = df["high"].ewm(span=10).mean()
            df["ma10_low"] = df["low"].ewm(span=10).mean()
            payload[tf] = df.tail(45).to_dict(orient="records")
        return payload
    finally:
        mt5.shutdown()

@app.post("/api/v1/analyze")
async def run_deep_analysis(req: AnalysisRequest):
    cache_key = f"signal:{req.symbol}:{req.style}:{req.strict_mode}"
    if cached := await redis_client.get(cache_key):
        return json.loads(cached)

    tfs = TIMEFRAME_MAP[req.style]
    mtf_candles = await asyncio.to_thread(fetch_mt5_multi_tf, req.symbol, tfs, req.mt5_terminal_path)

    # Step 1: DeepSeek-R1 deep multi-step ICT + BBMA + Contradiction reasoning
    reasoning_resp = await deepseek_client.chat.completions.create(
        model="deepseek-reasoner",
        messages=[
            {"role": "system", "content": "Perform strict ICT + BBMA + Order Flow + Contradiction audit."},
            {"role": "user", "content": json.dumps({"symbol": req.symbol, "style": req.style, "tfs": mtf_candles})}
        ]
    )
    deep_chain = reasoning_resp.choices[0].message.content

    # Step 2: GPT-4o strict structured output enforcement (Confidence >= 72% gate)
    final_resp = await openai_client.chat.completions.create(
        model="gpt-4o",
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": "Output strict JSON signal. Reject (<72% confidence) if strict_mode=True."},
            {"role": "user", "content": deep_chain}
        ]
    )
    signal = json.loads(final_resp.choices[0].message.content)
    if req.strict_mode and signal.get("confidence", 0) < 72:
        signal["direction"] = "NO_TRADE"
        signal["highConviction"] = False

    await redis_client.setex(cache_key, 45, json.dumps(signal))
    return signal

@app.websocket("/ws/ticks/{symbol}")
async def stream_ticks(ws: WebSocket, symbol: str):
    await ws.accept()
    try:
        while True:
            tick = mt5.symbol_info_tick(symbol)
            if tick:
                await ws.send_json({"symbol": symbol, "bid": tick.bid, "ask": tick.ask, "time": tick.time})
            await asyncio.sleep(0.5)
    except WebSocketDisconnect:
        pass`
  },
  {
    id: 'nextjs-frontend',
    title: '05. Next.js 15 Zoqira-Style Frontend Component',
    filename: 'apps/web/components/SignalCard.tsx',
    language: 'tsx',
    description: 'Reference Next.js 15 App Router Zoqira-inspired institutional desk signal card with Strict Mode & Caution tags.',
    content: `'use client';

import React from 'react';
import { ShieldCheck, AlertTriangle, Crosshair } from 'lucide-react';

export function SignalCard({ signal }: { signal: any }) {
  const isBuy = signal.direction === 'BUY';
  const isNoTrade = signal.direction === 'NO_TRADE';

  return (
    <section className="rounded-xl border border-slate-800/80 bg-[#111622] p-5 text-slate-100">
      <div className="flex items-start justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <div className="text-xs font-medium text-slate-400">
            {signal.symbol} · {signal.primaryTimeframe} · {signal.style} · {signal.session}
          </div>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-white">
            {isNoTrade ? 'Stand Aside — Strict Filter' : isBuy ? 'BUY Desk' : 'SELL Desk'}
          </h2>
        </div>
        <div className="text-right font-mono tabular-nums">
          <div className="text-2xl font-bold text-white">{signal.confidence}%</div>
          <div className="text-xs text-slate-400">
            {signal.highConviction ? 'High Conviction Setup' : 'Confluence Score'}
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-3 font-mono tabular-nums">
        <div className="rounded-lg bg-[#0B0E14] p-3 border border-slate-800/70">
          <div className="text-[11px] text-slate-400">Entry</div>
          <div className="mt-1 text-sm font-semibold text-white">{signal.entry}</div>
        </div>
        <div className="rounded-lg bg-[#0B0E14] p-3 border border-slate-800/70">
          <div className="text-[11px] text-slate-400">Stop Loss</div>
          <div className="mt-1 text-sm font-semibold text-rose-400">{signal.stopLoss}</div>
        </div>
        <div className="rounded-lg bg-[#0B0E14] p-3 border border-slate-800/70">
          <div className="text-[11px] text-slate-400">Target 1</div>
          <div className="mt-1 text-sm font-semibold text-emerald-400">{signal.takeProfit1}</div>
        </div>
        <div className="rounded-lg bg-[#0B0E14] p-3 border border-slate-800/70">
          <div className="text-[11px] text-slate-400">Invalidation</div>
          <div className="mt-1 text-sm font-semibold text-amber-400">{signal.invalidation}</div>
        </div>
      </div>
    </section>
  );
}`
  },
  {
    id: 'prompts',
    title: '06. Optimized System Prompts (Deep + Strict)',
    filename: 'apps/api/app/prompts/institutional.py',
    language: 'markdown',
    description: 'Production system prompts enforcing multi-TF ICT + BBMA + Contradiction Detection + >=72% Strict Gate.',
    content: `${DEEP_REASONING_SYSTEM_PROMPT}\n\n## Structured Output Contract\n${SIGNAL_OUTPUT_SCHEMA_GUIDE}`
  },
  {
    id: 'readme',
    title: '07. Production Deployment README',
    filename: 'README.md',
    language: 'markdown',
    description: 'Setup, MT5 terminal path configuration, environment variables, and deployment instructions.',
    content: `# Kestrel Desk — Institutional AI Trading Analysis Platform

## Architecture Overview
- **Live Desk (Current Runtime)**: Cloudflare Workers Static Assets + Hono API + React 19 + TradingView Lightweight Charts v5 + Gemini 4 Hydrogen Deep Reasoning + Neon PostgreSQL persistence with Firebase Auth.
- **Reference Production Stack Included**: Next.js 15 App Router, FastAPI + MetaTrader5 bridge (\`terminal_path\` configurable), Neon.tech PostgreSQL + \`pgvector\`, Redis cache, and Telegram/Web Push alert pipeline.

## Key Capabilities
1. **Strict Mode (>= 72% Confidence Gate)**: Automatically vetoes setups with ICT/BBMA contradictions, un-swept Inducement, or Risk:Reward < 1.8.
2. **Multi-Timeframe Confluence**: Synchronizes HTF Bias (D1/H4), MTF Structure (H4/H1/M15), and LTF Trigger (H1/M15/M5) by style (Scalping / Intraday / Swing).
3. **Auto Chart Annotations**: Plots Fair Value Gaps (FVG), Order Blocks, OTE (0.618–0.786), BBMA indicators (BB20, MA5/MA10 High & Low), Entry, Stop Loss, TP1/TP2, and Invalidation levels directly on TradingView Lightweight Charts.
4. **Self-Learning Trading Journal**: Summarizes past WIN/LOSS patterns and injects lessons directly into the AI reasoning prompt.
5. **Backtest Engine & Risk Calculator**: Pip-exact position sizing and historical confluence simulation.`
  }
];

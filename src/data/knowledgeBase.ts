export interface KnowledgeSection {
  id: string;
  category: 'ICT' | 'BBMA' | 'Order Flow' | 'Key Levels & Array' | 'Session Behavior';
  title: string;
  summary: string;
  rules: string[];
  markdown: string;
}

export const KNOWLEDGE_BASE_SECTIONS: KnowledgeSection[] = [
  {
    id: 'ict-core',
    category: 'ICT',
    title: 'ICT Institutional Market Structure & Liquidity',
    summary: 'Liquidity pools, stop runs, displacement, Market Structure Shift (MSS), Fair Value Gaps (FVG), OTE (0.618–0.786), and Inducement.',
    rules: [
      'Price always seeks buy-side (BSL) or sell-side (SSL) liquidity before reversing or continuing.',
      'A valid Market Structure Shift (MSS) requires energetic displacement leaving behind an Institutional FVG.',
      'Never enter into an unmitigated inducement (IDM) trap ahead of an Order Block.',
      'Optimal Trade Entry (OTE) lies strictly between 0.618 and 0.786 Fibonacci retracement of the displacement leg, ideally inside Discount (<0.50) for longs or Premium (>0.50) for shorts.'
    ],
    markdown: `# ICT Core Framework (Inner Circle Trader)

## 1. Liquidity Engineering (BSL & SSL)
- **Buy-Side Liquidity (BSL)**: Equal highs (EQH), previous daily high (PDH), previous weekly high (PWH), Asia/London session highs, and swing highs where retail buy stops rest.
- **Sell-Side Liquidity (SSL)**: Equal lows (EQL), previous daily low (PDL), previous weekly low (PWL), session lows, and swing lows where retail sell stops rest.
- **Stop Hunt / Turtle Soup**: Institutional algorithms drive price through BSL/SSL to absorb resting stops before executing the true displacement leg.

## 2. Displacement & Market Structure Shift (MSS)
- **Displacement**: Wide-bodied candles with minimal wicks closing decisively through a structural swing, demonstrating institutional commitment.
- **MSS vs. BOS**:
  - **MSS (Market Structure Shift)**: Reversal shift against the prior micro-trend AFTER a liquidity sweep, confirmed by body close beyond the protected swing AND accompanied by an FVG.
  - **BOS (Break of Structure)**: Continuation break in the direction of the dominant HTF order flow.

## 3. PD Arrays (Premium / Discount Matrix)
Always measure the dealing range from Swing Low to Swing High:
- **Equilibrium (50%)**: Fair value midpoint. Only sell in **Premium (>50%)**; only buy in **Discount (<50%)**.
- **Fair Value Gap (FVG / BISI / SIBI)**: 3-candle imbalance where candle 1 high and candle 3 low do not overlap (bullish BISI) or candle 1 low and candle 3 high do not overlap (bearish SIBI).
- **Order Block (OB)**: Last opposite-colored candle prior to an energetic displacement that breaks structure or creates an FVG.
- **Breaker Block**: Failed Order Block that becomes inverted support/resistance after a liquidity sweep + MSS.
- **Mitigation Block**: Failed swing without a liquidity sweep that traps early entries.
- **OTE (Optimal Trade Entry)**: 0.618 – 0.786 retracement zone aligned with an OB or FVG.

## 4. Inducement (IDM) Rule
- An internal pullback or minor FVG/OB located *above* a true Discount OB (for longs) or *below* a true Premium OB (for shorts) acts as **Inducement**.
- Strict Rule: Wait for Inducement to be swept before committing risk, unless HTF displacement is already expanding out of an unmitigated Extreme OB.`
  },
  {
    id: 'bbma-sequence',
    category: 'BBMA',
    title: 'BBMA Oma Ally Sequence & Invalidation Rules',
    summary: 'Bollinger Bands (20, SD2) + MA5/MA10 High & Low sequence: Extreme -> MHV -> CS Arah -> Re-entry -> Momentum.',
    rules: [
      'Extreme occurs when MA5/MA10 pierces or closes outside Top/Low BB; requires an immediate Reverse Candle.',
      'Market Hilang Volume (MHV) forms when price fails to break the Extreme candle body/BB boundary, signaling exhaustion.',
      'CS Arah (Candlestick Direction) confirms reversal by closing beyond BOTH MA5 and MA10; CS Arah Kukuh closes beyond Mid BB.',
      'Re-entry (RE) is the highest-probability entry when price pulls back to MA5/MA10 (and Mid BB for Kukuh) without breaking the opposite BB.'
    ],
    markdown: `# BBMA Oma Ally Complete Rulebook

## Indicator Configuration
- **Bollinger Bands**: Period 20, Deviation 2, Shift 0, Close.
- **MA5 High & MA5 Low**: Linear Weighted, Period 5, applied to High and Low.
- **MA10 High & MA10 Low**: Linear Weighted, Period 10, applied to High and Low.
- **EMA 50**: Institutional trend filter (dynamic equilibrium).

## Mandatory 5-Stage Sequence
1. **Extreme (EXT)**:
   - MA5 High (or MA5/MA10) exits Top BB (Sell Extreme) or MA5 Low exits Low BB (Buy Extreme).
   - Must be followed by a **Reverse Candle** and a **Retest** zone marking the origin of exhaustion.
2. **Market Hilang Volume (MHV)**:
   - Price attempts to make a new high/low after Extreme but fails to close outside Top/Low BB.
   - Marks institutional absorption and loss of continuation volume.
3. **Candlestick Arah (CSA / CSAK)**:
   - **CSA (Arah Awal)**: Candle closes across MA5 and MA10 (early shift).
   - **CSAK (Arah Kukuh)**: Candle closes decisively across MA5, MA10, AND Mid BB (BB20).
4. **Re-entry (RE)**:
   - Mandatory pullback after CSA/CSAK or Momentum into MA5/MA10 High (for sells) or MA5/MA10 Low (for buys).
   - **Golden Rule**: Re-entry on LTF must align with HTF Re-entry or HTF Momentum ("Code RE-RE-MOM" across 3 timeframes).
5. **Candlestick Momentum (CSM)**:
   - Candle closes strongly outside Top BB (bullish momentum) or Low BB (bearish momentum).
   - **Warning**: Never chase an extended CSM; wait for the subsequent **Re-entry** back into MA5/MA10.

## Contradiction Rule
- If LTF shows a Sell Extreme while HTF is in active Bullish Momentum without HTF MHV, treat LTF short strictly as a counter-trend scalp or REJECT in Strict Mode.`
  },
  {
    id: 'order-flow',
    category: 'Order Flow',
    title: 'Institutional Order Flow & Delta Absorption',
    summary: 'Order flow validation using candle body commitment, wick rejection ratios, institutional sponsorship, and volume/delta proxies.',
    rules: [
      'Institutional Order Flow (IOF) remains intact as long as opposing PD Arrays (Bearish FVGs in an uptrend) fail to hold price.',
      'Respect occurs when a PD Array rejects with >= 60% wick-to-range absorption or immediate engulfing close.',
      'Stop runs with high tick-volume delta divergence at key arrays indicate passive limit absorption.'
    ],
    markdown: `# Institutional Order Flow (IOF)

## Reading Order Flow via Price Delivery
- **Bullish IOF**: Down-close candles (Bearish OBs) are disrespected and closed through; Up-close candles & Bullish FVGs support price cleanly.
- **Bearish IOF**: Up-close candles (Bullish OBs) are disrespected; Down-close candles & Bearish FVGs cap rallies.

## Absorption & Rejection Signatures
- **Wick Rejection at Array**: Price spikes into an HTF OB/FVG and closes back inside the range leaving a wick >= 50% of candle range.
- **Failure Swing**: Secondary tap into the array fails to reach the prior extreme wick, confirming resting limit orders filled.
- **Sponsorship Check**: Valid signals require displacement velocity >= 1.5x 14-period ATR on the confirmation leg.`
  },
  {
    id: 'key-levels',
    category: 'Key Levels & Array',
    title: 'HTF Key Levels & PD Array Hierarchy',
    summary: 'Monthly/Weekly/Daily opens, Midnight NY Open, PDH/PDL, Asia Range, and multi-timeframe array nesting.',
    rules: [
      'Always anchor intraday bias to Daily/4H Open, Midnight NY Open (00:00 EST), and Previous Day High/Low (PDH/PDL).',
      'Nested Arrays (e.g., 15m FVG inside a 4H Order Block) multiply setup probability.',
      'Round institutional figures (.000, .200, .500, .800) act as liquidity magnets.'
    ],
    markdown: `# Key Levels & Nested Array Hierarchy

## Priority Reference Levels
1. **PWH / PWL** (Previous Week High / Low)
2. **PDH / PDL** (Previous Day High / Low)
3. **Midnight NY Open (00:00 EST)** & **8:30 AM NY Open**
4. **Asian Range High / Low** (20:00–00:00 EST)
5. **Institutional Quarter Levels** (.000, .250, .500, .750, .800)

## Array Nesting Protocol
- **Tier-1 Setup**: HTF PD Array (4H/1H OB or FVG) + LTF MSS/FVG + BBMA Re-entry aligned at the exact price band.
- **Invalidation Placement**: Beyond the structural swing high/low that swept liquidity, never inside the FVG midpoint.`
  },
  {
    id: 'session-behavior',
    category: 'Session Behavior',
    title: 'Killzone & Session Liquidity Profiles',
    summary: 'Asian accumulation, London manipulation (Judas Swing), New York continuation/reversal, and spread/news guardrails.',
    rules: [
      'Asian Session (20:00–00:00 EST): Typically builds the liquidity box (accumulation/consolidation).',
      'London Killzone (02:00–05:00 EST): Frequently executes the Judas Swing sweeping Asia High or Low to set the daily high/low.',
      'New York Killzone (07:00–10:00 EST): Delivers high-volume continuation or London reversal around 08:30 EST macro news.',
      'Strict Mode rejects setups formed during dead zones (12:00–14:00 EST lunch or late NY rollover).'
    ],
    markdown: `# Global Session & Killzone Profiles

## 1. Asian Session (00:00–08:00 UTC / 20:00–00:00 EST)
- Lower volatility on EUR/GBP; active range expansion on JPY/AUD/XAU pairs.
- Primary role for London/NY traders: Define **Asia High** and **Asia Low** as primary liquidity targets.

## 2. London Open Killzone (07:00–10:00 UTC / 02:00–05:00 EST)
- High probability of **Judas Swing**: False breakout of Asia High/Low followed by rapid MSS and displacement in the true daily direction.

## 3. New York Open & London/NY Overlap (12:00–16:00 UTC / 07:00–11:00 EST)
- Highest institutional volume of the day.
- **08:30 EST Macro Window**: CPI/NFP/Macro releases trigger immediate liquidity sweeps into HTF PD Arrays.
- **Silver Bullet Windows**: 03:00–04:00 EST (London), 10:00–11:00 EST (NY AM), 14:00–15:00 EST (NY PM).`
  }
];

export const FULL_KNOWLEDGE_BASE_MARKDOWN = KNOWLEDGE_BASE_SECTIONS.map((s) => s.markdown).join('\n\n---\n\n');

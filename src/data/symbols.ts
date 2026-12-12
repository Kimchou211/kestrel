export interface ClientSymbolSpec {
  symbol: string;
  displayName: string;
  category: 'FX Major' | 'Metals' | 'Indices' | 'Crypto';
  pipSize: number;
  pipValuePerLot: number;
  digits: number;
}

export const SYMBOL_SPECS_CLIENT: Record<string, ClientSymbolSpec> = {
  XAUUSD: {
    symbol: 'XAUUSD',
    displayName: 'Gold / US Dollar',
    category: 'Metals',
    pipSize: 0.1,
    pipValuePerLot: 10,
    digits: 2,
  },
  EURUSD: {
    symbol: 'EURUSD',
    displayName: 'Euro / US Dollar',
    category: 'FX Major',
    pipSize: 0.0001,
    pipValuePerLot: 10,
    digits: 5,
  },
  GBPUSD: {
    symbol: 'GBPUSD',
    displayName: 'British Pound / US Dollar',
    category: 'FX Major',
    pipSize: 0.0001,
    pipValuePerLot: 10,
    digits: 5,
  },
  USDJPY: {
    symbol: 'USDJPY',
    displayName: 'US Dollar / Japanese Yen',
    category: 'FX Major',
    pipSize: 0.01,
    pipValuePerLot: 6.6,
    digits: 3,
  },
  NAS100: {
    symbol: 'NAS100',
    displayName: 'US Tech 100 Index',
    category: 'Indices',
    pipSize: 1.0,
    pipValuePerLot: 1,
    digits: 1,
  },
  BTCUSD: {
    symbol: 'BTCUSD',
    displayName: 'Bitcoin / US Dollar',
    category: 'Crypto',
    pipSize: 1.0,
    pipValuePerLot: 1,
    digits: 1,
  },
};

export const CLIENT_STYLE_TIMEFRAMES = {
  Scalping: ['H1', 'M15', 'M5'],
  Intraday: ['H4', 'H1', 'M15'],
  Swing: ['D1', 'H4', 'H1'],
} as const;

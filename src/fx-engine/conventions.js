/**
 * Institutional FX Conventions & Standard Pairs
 * Clean canonical major-coupled pairs (EUR, GBP, USD vs all supported currencies).
 * No duplicate inverted pairs in UI; inverted pairs are generated internally for RHS quoting.
 */

const CURRENCIES = {
  USD: { code: 'USD', name: 'US Dollar', dayCount: 360, benchmarkRate: 'SOFR', symbol: '$' },
  EUR: { code: 'EUR', name: 'Euro', dayCount: 360, benchmarkRate: '€STR', symbol: '€' },
  GBP: { code: 'GBP', name: 'British Pound', dayCount: 365, benchmarkRate: 'SONIA', symbol: '£' },
  CHF: { code: 'CHF', name: 'Swiss Franc', dayCount: 360, benchmarkRate: 'SARON', symbol: 'CHF' },
  JPY: { code: 'JPY', name: 'Japanese Yen', dayCount: 360, benchmarkRate: 'TONAR', symbol: '¥' },
  CAD: { code: 'CAD', name: 'Canadian Dollar', dayCount: 365, benchmarkRate: 'CORRA', symbol: 'C$' },
  AUD: { code: 'AUD', name: 'Australian Dollar', dayCount: 365, benchmarkRate: 'AONIA', symbol: 'A$' },
  NZD: { code: 'NZD', name: 'New Zealand Dollar', dayCount: 365, benchmarkRate: 'NZIONA', symbol: 'NZ$' },
  SEK: { code: 'SEK', name: 'Swedish Krona', dayCount: 360, benchmarkRate: 'SWESTR', symbol: 'kr' },
  NOK: { code: 'NOK', name: 'Norwegian Krone', dayCount: 360, benchmarkRate: 'NOWA', symbol: 'kr' },
  DKK: { code: 'DKK', name: 'Danish Krone', dayCount: 360, benchmarkRate: 'DESTR', symbol: 'kr' },
  PLN: { code: 'PLN', name: 'Polish Zloty', dayCount: 365, benchmarkRate: 'WIBOR/POLSTR', symbol: 'zł' },
  CZK: { code: 'CZK', name: 'Czech Koruna', dayCount: 360, benchmarkRate: 'PRIBOR/CZEONIA', symbol: 'Kč' },
  HUF: { code: 'HUF', name: 'Hungarian Forint', dayCount: 360, benchmarkRate: 'BUBOR/HUFONIA', symbol: 'Ft' },
  RON: { code: 'RON', name: 'Romanian Leu', dayCount: 360, benchmarkRate: 'ROBOR', symbol: 'lei' },
  AED: { code: 'AED', name: 'UAE Dirham', dayCount: 360, benchmarkRate: 'EIBOR', symbol: 'AED' }
};

function getQuoteConfig(base, quote) {
  // Exact calibrated conventions for major & secondary currencies
  if (quote === 'JPY' || quote === 'HUF') {
    return { pipSize: 0.01, quoteDecimals: 3, pipDecimals: 1 };
  }
  if (base === 'JPY' || base === 'HUF') {
    return { pipSize: 0.000001, quoteDecimals: 6, pipDecimals: 2 };
  }
  if (quote === 'SEK' || quote === 'NOK' || quote === 'CZK') {
    return { pipSize: 0.001, quoteDecimals: 4, pipDecimals: 1 };
  }
  if ((base === 'EUR' && quote === 'GBP') || (base === 'GBP' && quote === 'EUR')) {
    return { pipSize: 0.0001, quoteDecimals: 6, pipDecimals: 2 };
  }
  return { pipSize: 0.0001, quoteDecimals: 5, pipDecimals: 1 };
}

function getDefaultSpreads(base, quote) {
  const sym = `${base}${quote}`;
  if (sym === 'EURUSD' || sym === 'USDEUR') {
    return { ON: 0.1, TN: 0.1, SN: 0.1, '1W': 0.15, '2W': 0.2, '1M': 0.3, '2M': 0.4, '3M': 0.5, '6M': 0.8, '9M': 1.0, '1Y': 1.2, '2Y': 2.0, '3Y': 3.0, '5Y': 5.0 };
  }
  if (sym === 'EURGBP' || sym === 'GBPEUR') {
    return { ON: 0.1, TN: 0.1, SN: 0.1, '1W': 0.12, '2W': 0.15, '1M': 0.2, '2M': 0.3, '3M': 0.4, '6M': 0.6, '9M': 0.8, '1Y': 1.0, '2Y': 1.5, '3Y': 2.5, '5Y': 4.0 };
  }
  if (sym === 'GBPUSD' || sym === 'USDGBP') {
    return { ON: 0.15, TN: 0.15, SN: 0.15, '1W': 0.2, '2W': 0.3, '1M': 0.4, '2M': 0.6, '3M': 0.7, '6M': 1.1, '9M': 1.4, '1Y': 1.8, '2Y': 2.5, '3Y': 4.0, '5Y': 6.0 };
  }
  if (sym === 'USDJPY' || sym === 'JPYUSD') {
    return { ON: 0.1, TN: 0.1, SN: 0.1, '1W': 0.15, '2W': 0.2, '1M': 0.3, '2M': 0.4, '3M': 0.5, '6M': 0.9, '9M': 1.2, '1Y': 1.5, '2Y': 2.5, '3Y': 3.5, '5Y': 6.0 };
  }
  if (sym === 'USDCHF' || sym === 'CHFUSD') {
    return { ON: 0.15, TN: 0.15, SN: 0.15, '1W': 0.2, '2W': 0.3, '1M': 0.4, '2M': 0.6, '3M': 0.7, '6M': 1.2, '9M': 1.5, '1Y': 2.0, '2Y': 3.0, '3Y': 4.5, '5Y': 7.0 };
  }
  if (sym === 'EURCHF' || sym === 'CHFEUR') {
    return { ON: 0.15, TN: 0.15, SN: 0.15, '1W': 0.25, '2W': 0.35, '1M': 0.45, '2M': 0.65, '3M': 0.8, '6M': 1.3, '9M': 1.7, '1Y': 2.2, '2Y': 3.5, '3Y': 5.0, '5Y': 7.5 };
  }
  if (['HUF', 'RON', 'PLN', 'CZK', 'AED'].includes(quote) || ['HUF', 'RON', 'PLN', 'CZK', 'AED'].includes(base)) {
    return { ON: 0.3, TN: 0.3, SN: 0.3, '1W': 0.5, '2W': 0.7, '1M': 1.0, '2M': 1.4, '3M': 1.8, '6M': 2.8, '9M': 3.8, '1Y': 5.0, '2Y': 8.0, '3Y': 12.0, '5Y': 18.0 };
  }
  return { ON: 0.15, TN: 0.15, SN: 0.15, '1W': 0.25, '2W': 0.35, '1M': 0.5, '2M': 0.7, '3M': 0.9, '6M': 1.4, '9M': 1.8, '1Y': 2.3, '2Y': 3.8, '3Y': 5.2, '5Y': 8.0 };
}

// Canonical major-coupled pair definitions (NO duplicates, NO exotic-to-exotic crosses)
const CANONICAL_PAIR_SPECS = [
  // EUR PAIRS
  { base: 'EUR', quote: 'USD', group: 'EUR' },
  { base: 'EUR', quote: 'GBP', group: 'EUR' },
  { base: 'EUR', quote: 'CHF', group: 'EUR' },
  { base: 'EUR', quote: 'JPY', group: 'EUR' },
  { base: 'EUR', quote: 'CAD', group: 'EUR' },
  { base: 'EUR', quote: 'AUD', group: 'EUR' },
  { base: 'EUR', quote: 'NZD', group: 'EUR' },
  { base: 'EUR', quote: 'SEK', group: 'EUR' },
  { base: 'EUR', quote: 'NOK', group: 'EUR' },
  { base: 'EUR', quote: 'DKK', group: 'EUR' },
  { base: 'EUR', quote: 'PLN', group: 'EUR' },
  { base: 'EUR', quote: 'CZK', group: 'EUR' },
  { base: 'EUR', quote: 'HUF', group: 'EUR' },
  { base: 'EUR', quote: 'RON', group: 'EUR' },
  { base: 'EUR', quote: 'AED', group: 'EUR' },

  // GBP PAIRS (EUR/GBP already in EUR PAIRS)
  { base: 'GBP', quote: 'USD', group: 'GBP' },
  { base: 'GBP', quote: 'CHF', group: 'GBP' },
  { base: 'GBP', quote: 'JPY', group: 'GBP' },
  { base: 'GBP', quote: 'CAD', group: 'GBP' },
  { base: 'GBP', quote: 'AUD', group: 'GBP' },
  { base: 'GBP', quote: 'NZD', group: 'GBP' },
  { base: 'GBP', quote: 'SEK', group: 'GBP' },
  { base: 'GBP', quote: 'NOK', group: 'GBP' },
  { base: 'GBP', quote: 'DKK', group: 'GBP' },
  { base: 'GBP', quote: 'PLN', group: 'GBP' },
  { base: 'GBP', quote: 'CZK', group: 'GBP' },
  { base: 'GBP', quote: 'HUF', group: 'GBP' },
  { base: 'GBP', quote: 'RON', group: 'GBP' },
  { base: 'GBP', quote: 'AED', group: 'GBP' },

  // USD PAIRS (EUR/USD & GBP/USD already listed above)
  { base: 'USD', quote: 'CHF', group: 'USD' },
  { base: 'USD', quote: 'JPY', group: 'USD' },
  { base: 'USD', quote: 'CAD', group: 'USD', spotLag: 1 },
  { base: 'AUD', quote: 'USD', group: 'USD' },
  { base: 'NZD', quote: 'USD', group: 'USD' },
  { base: 'USD', quote: 'SEK', group: 'USD' },
  { base: 'USD', quote: 'NOK', group: 'USD' },
  { base: 'USD', quote: 'DKK', group: 'USD' },
  { base: 'USD', quote: 'PLN', group: 'USD' },
  { base: 'USD', quote: 'CZK', group: 'USD' },
  { base: 'USD', quote: 'HUF', group: 'USD' },
  { base: 'USD', quote: 'RON', group: 'USD' },
  { base: 'USD', quote: 'AED', group: 'USD' }
];

const STANDARD_PAIRS = {};

// 1. Register canonical pairs
for (const spec of CANONICAL_PAIR_SPECS) {
  const sym = `${spec.base}${spec.quote}`;
  const qc = getQuoteConfig(spec.base, spec.quote);
  const spotLag = spec.spotLag || ((spec.base === 'USD' && spec.quote === 'CAD') ? 1 : 2);
  STANDARD_PAIRS[sym] = {
    symbol: sym,
    lhs: spec.base,
    rhs: spec.quote,
    base: spec.base,
    quote: spec.quote,
    name: `${spec.base}/${spec.quote}`,
    group: spec.group,
    label: `${spec.base}/${spec.quote} (LHS: ${spec.base} | RHS: ${spec.quote})`,
    spotLag,
    pipSize: qc.pipSize,
    quoteDecimals: qc.quoteDecimals,
    pipDecimals: qc.pipDecimals,
    yahooTicker: sym === 'USDCAD' ? 'CAD=X' : `${sym}=X`,
    isInverted: false,
    typicalSpreadPips: getDefaultSpreads(spec.base, spec.quote)
  };
}

// 2. Register inverted counterparts internally for RHS quoting (hidden from UI pair dropdown)
for (const spec of CANONICAL_PAIR_SPECS) {
  const underlying = `${spec.base}${spec.quote}`;
  const invSym = `${spec.quote}${spec.base}`;
  if (!STANDARD_PAIRS[invSym]) {
    const qc = getQuoteConfig(spec.quote, spec.base);
    const spotLag = spec.spotLag || 2;
    STANDARD_PAIRS[invSym] = {
      symbol: invSym,
      lhs: spec.quote,
      rhs: spec.base,
      base: spec.quote,
      quote: spec.base,
      name: `${spec.quote}/${spec.base}`,
      group: spec.group,
      label: `${spec.quote}/${spec.base} (LHS: ${spec.quote} | RHS: ${spec.base})`,
      spotLag,
      pipSize: qc.pipSize,
      quoteDecimals: qc.quoteDecimals,
      pipDecimals: qc.pipDecimals,
      yahooTicker: underlying === 'USDCAD' ? 'CAD=X' : `${underlying}=X`,
      isInverted: true,
      underlyingPair: underlying,
      typicalSpreadPips: getDefaultSpreads(spec.quote, spec.base)
    };
  }
}

const PAIRS = STANDARD_PAIRS;
const CANONICAL_PAIRS = CANONICAL_PAIR_SPECS.map(s => STANDARD_PAIRS[`${s.base}${s.quote}`]);

const STANDARD_TENORS = [
  'ON', 'TN', 'SN',
  '1W', '2W', '3W',
  '1M', '2M', '3M', '6M', '9M',
  '1Y', '2Y', '3Y', '5Y'
];

function getEffectivePair(pairKey, direction = 'LHS') {
  const isRHS = (direction === 'RHS' || direction === 'BUY_RHS' || direction === 'BUY_BASE');
  const baseKey = (pairKey || 'EURUSD').toUpperCase().replace(/[\/:]/g, '');
  const p = PAIRS[baseKey] || PAIRS.EURUSD;
  if (!isRHS) return p;

  const invSymbol = `${p.quote}${p.base}`;
  if (PAIRS[invSymbol]) return PAIRS[invSymbol];
  return p;
}

module.exports = {
  CURRENCIES,
  PAIRS,
  STANDARD_PAIRS,
  CANONICAL_PAIRS,
  STANDARD_TENORS,
  getEffectivePair
};

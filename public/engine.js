/**
 * Institutional Interbank FX Forward Client Engine
 * Full client-side execution for GitHub Pages & offline operation.
 * Supports:
 * - Standard pairs with LHS (Base) and RHS (Quote/Terms)
 * - Fixed Forwards & Broken Dates with Bid / Ask / Mid
 * - Window Forwards (Flexible delivery under conservative boundary rule)
 * - Custom Spot Rate override
 */

const CIP_CLIENT = (() => {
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
    if (quote === 'JPY' || quote === 'HUF') return { pipSize: 0.01, quoteDecimals: 3, pipDecimals: 1 };
    if (base === 'JPY' || base === 'HUF') return { pipSize: 0.000001, quoteDecimals: 6, pipDecimals: 2 };
    if (quote === 'SEK' || quote === 'NOK' || quote === 'CZK') return { pipSize: 0.001, quoteDecimals: 4, pipDecimals: 1 };
    if ((base === 'EUR' && quote === 'GBP') || (base === 'GBP' && quote === 'EUR')) return { pipSize: 0.0001, quoteDecimals: 6, pipDecimals: 2 };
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
    // GBP PAIRS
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
    // USD PAIRS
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

  const PAIRS = {};
  for (const spec of CANONICAL_PAIR_SPECS) {
    const sym = `${spec.base}${spec.quote}`;
    const qc = getQuoteConfig(spec.base, spec.quote);
    PAIRS[sym] = {
      symbol: sym, lhs: spec.base, rhs: spec.quote, base: spec.base, quote: spec.quote,
      name: `${spec.base}/${spec.quote}`, group: spec.group,
      label: `${spec.base}/${spec.quote} (LHS: ${spec.base} | RHS: ${spec.quote})`,
      spotLag: spec.spotLag || 2, pipSize: qc.pipSize, quoteDecimals: qc.quoteDecimals, pipDecimals: qc.pipDecimals,
      isInverted: false, typicalSpreadPips: getDefaultSpreads(spec.base, spec.quote)
    };
  }
  for (const spec of CANONICAL_PAIR_SPECS) {
    const underlying = `${spec.base}${spec.quote}`;
    const invSym = `${spec.quote}${spec.base}`;
    if (!PAIRS[invSym]) {
      const qc = getQuoteConfig(spec.quote, spec.base);
      PAIRS[invSym] = {
        symbol: invSym, lhs: spec.quote, rhs: spec.base, base: spec.quote, quote: spec.base,
        name: `${spec.quote}/${spec.base}`, group: spec.group,
        label: `${spec.quote}/${spec.base} (LHS: ${spec.quote} | RHS: ${spec.base})`,
        spotLag: spec.spotLag || 2, pipSize: qc.pipSize, quoteDecimals: qc.quoteDecimals, pipDecimals: qc.pipDecimals,
        isInverted: true, underlyingPair: underlying, typicalSpreadPips: getDefaultSpreads(spec.quote, spec.base)
      };
    }
  }

  const STANDARD_TENORS = ['ON', 'TN', 'SN', '1W', '2W', '3W', '1M', '2M', '3M', '6M', '9M', '1Y', '2Y', '3Y', '5Y'];

  const HISTORICAL_REGIMES = [
    {
      date: '2019-10-15',
      rates: {
        USD: { ON: 1.85, '1M': 1.80, '3M': 1.95, '6M': 1.90, '1Y': 1.70, '2Y': 1.60, '3Y': 1.62, '5Y': 1.65 },
        EUR: { ON: -0.45, '1M': -0.44, '3M': -0.41, '6M': -0.38, '1Y': -0.35, '2Y': -0.30, '3Y': -0.25, '5Y': -0.15 },
        GBP: { ON: 0.70, '1M': 0.72, '3M': 0.78, '6M': 0.85, '1Y': 0.88, '2Y': 0.90, '3Y': 0.95, '5Y': 1.05 },
        JPY: { ON: -0.06, '1M': -0.07, '3M': -0.08, '6M': -0.10, '1Y': -0.12, '2Y': -0.15, '3Y': -0.16, '5Y': -0.20 },
        CHF: { ON: -0.75, '1M': -0.75, '3M': -0.73, '6M': -0.70, '1Y': -0.65, '2Y': -0.60, '3Y': -0.55, '5Y': -0.45 },
        CAD: { ON: 1.75, '1M': 1.75, '3M': 1.78, '6M': 1.80, '1Y': 1.75, '2Y': 1.65, '3Y': 1.65, '5Y': 1.70 },
        AUD: { ON: 0.75, '1M': 0.78, '3M': 0.85, '6M': 0.90, '1Y': 0.90, '2Y': 0.85, '3Y': 0.90, '5Y': 1.05 }
      },
      basisBps: { EURUSD: -18, GBPUSD: -8, USDJPY: -35, USDCHF: -12, USDCAD: -4, AUDUSD: -6, EURGBP: 0, EURCHF: 6 }
    },
    {
      date: '2020-04-15',
      rates: {
        USD: { ON: 0.05, '1M': 0.15, '3M': 0.25, '6M': 0.30, '1Y': 0.35, '2Y': 0.45, '3Y': 0.55, '5Y': 0.75 },
        EUR: { ON: -0.50, '1M': -0.48, '3M': -0.40, '6M': -0.32, '1Y': -0.25, '2Y': -0.20, '3Y': -0.15, '5Y': 0.00 },
        GBP: { ON: 0.08, '1M': 0.12, '3M': 0.20, '6M': 0.28, '1Y': 0.35, '2Y': 0.40, '3Y': 0.48, '5Y': 0.65 },
        JPY: { ON: -0.05, '1M': -0.05, '3M': -0.04, '6M': -0.03, '1Y': -0.02, '2Y': -0.01, '3Y': 0.01, '5Y': 0.05 },
        CHF: { ON: -0.75, '1M': -0.75, '3M': -0.72, '6M': -0.70, '1Y': -0.65, '2Y': -0.60, '3Y': -0.55, '5Y': -0.45 },
        CAD: { ON: 0.25, '1M': 0.30, '3M': 0.40, '6M': 0.45, '1Y': 0.50, '2Y': 0.55, '3Y': 0.65, '5Y': 0.85 },
        AUD: { ON: 0.25, '1M': 0.25, '3M': 0.28, '6M': 0.32, '1Y': 0.38, '2Y': 0.45, '3Y': 0.55, '5Y': 0.75 }
      },
      basisBps: { EURUSD: -38, GBPUSD: -20, USDJPY: -65, USDCHF: -25, USDCAD: -8, AUDUSD: -12, EURGBP: 0, EURCHF: 13 }
    },
    {
      date: '2023-10-15',
      rates: {
        USD: { ON: 5.32, '1M': 5.35, '3M': 5.45, '6M': 5.50, '1Y': 5.45, '2Y': 5.10, '3Y': 4.90, '5Y': 4.75 },
        EUR: { ON: 3.90, '1M': 3.92, '3M': 3.97, '6M': 4.02, '1Y': 3.95, '2Y': 3.45, '3Y': 3.20, '5Y': 2.95 },
        GBP: { ON: 5.19, '1M': 5.22, '3M': 5.30, '6M': 5.40, '1Y': 5.35, '2Y': 4.95, '3Y': 4.70, '5Y': 4.55 },
        JPY: { ON: -0.01, '1M': 0.01, '3M': 0.03, '6M': 0.08, '1Y': 0.15, '2Y': 0.28, '3Y': 0.38, '5Y': 0.58 },
        CHF: { ON: 1.70, '1M': 1.72, '3M': 1.75, '6M': 1.78, '1Y': 1.70, '2Y': 1.50, '3Y': 1.40, '5Y': 1.30 },
        CAD: { ON: 5.00, '1M': 5.05, '3M': 5.15, '6M': 5.25, '1Y': 5.15, '2Y': 4.75, '3Y': 4.50, '5Y': 4.30 },
        AUD: { ON: 4.10, '1M': 4.15, '3M': 4.25, '6M': 4.40, '1Y': 4.45, '2Y': 4.35, '3Y': 4.30, '5Y': 4.40 }
      },
      basisBps: { EURUSD: -25, GBPUSD: -14, USDJPY: -52, USDCHF: -18, USDCAD: -6, AUDUSD: -8, EURGBP: 0, EURCHF: 7 }
    },
    {
      date: '2024-09-15',
      rates: {
        USD: { ON: 4.85, '1M': 4.82, '3M': 4.70, '6M': 4.50, '1Y': 4.15, '2Y': 3.85, '3Y': 3.75, '5Y': 3.70 },
        EUR: { ON: 3.50, '1M': 3.45, '3M': 3.35, '6M': 3.15, '1Y': 2.90, '2Y': 2.50, '3Y': 2.40, '5Y': 2.35 },
        GBP: { ON: 5.00, '1M': 4.95, '3M': 4.85, '6M': 4.65, '1Y': 4.40, '2Y': 4.05, '3Y': 3.95, '5Y': 3.90 },
        JPY: { ON: 0.23, '1M': 0.25, '3M': 0.28, '6M': 0.35, '1Y': 0.45, '2Y': 0.60, '3Y': 0.70, '5Y': 0.85 },
        CHF: { ON: 0.96, '1M': 0.95, '3M': 0.90, '6M': 0.80, '1Y': 0.65, '2Y': 0.55, '3Y': 0.55, '5Y': 0.55 },
        CAD: { ON: 4.25, '1M': 4.15, '3M': 4.00, '6M': 3.75, '1Y': 3.50, '2Y': 3.20, '3Y': 3.15, '5Y': 3.15 },
        AUD: { ON: 4.35, '1M': 4.35, '3M': 4.35, '6M': 4.30, '1Y': 4.15, '2Y': 3.95, '3Y': 3.90, '5Y': 4.00 }
      },
      basisBps: { EURUSD: -19, GBPUSD: -10, USDJPY: -42, USDCHF: -14, USDCAD: -5, AUDUSD: -7, EURGBP: 0, EURCHF: 5 }
    },
    {
      date: '2026-01-15', // Normalized Interbank Yield Curves (SNB SARON -0.074%)
      rates: {
        USD: { ON: 3.85, '1M': 3.80, '3M': 3.75, '6M': 3.70, '1Y': 3.65, '2Y': 3.70, '3Y': 3.75, '5Y': 3.85 },
        EUR: { ON: 2.50, '1M': 2.48, '3M': 2.45, '6M': 2.40, '1Y': 2.40, '2Y': 2.45, '3Y': 2.50, '5Y': 2.65 },
        GBP: { ON: 4.25, '1M': 4.20, '3M': 4.15, '6M': 4.05, '1Y': 3.95, '2Y': 4.00, '3Y': 4.05, '5Y': 4.15 },
        JPY: { ON: 0.50, '1M': 0.52, '3M': 0.55, '6M': 0.65, '1Y': 0.78, '2Y': 0.95, '3Y': 1.10, '5Y': 1.30 },
        CHF: { ON: -0.074, '1M': -0.075, '3M': -0.075, '6M': -0.070, '1Y': -0.050, '2Y': 0.02, '3Y': 0.10, '5Y': 0.25 },
        CAD: { ON: 3.10, '1M': 3.10, '3M': 3.05, '6M': 3.00, '1Y': 3.00, '2Y': 3.10, '3Y': 3.20, '5Y': 3.35 },
        AUD: { ON: 3.85, '1M': 3.85, '3M': 3.80, '6M': 3.80, '1Y': 3.80, '2Y': 3.85, '3Y': 3.95, '5Y': 4.10 }
      },
      basisBps: { EURUSD: -6, GBPUSD: -6, USDJPY: -32, USDCHF: -16, USDCAD: -4, AUDUSD: -5, EURGBP: 0, EURCHF: -2 }
    },
    {
      date: '2026-08-25', // Bloomberg Interbank Benchmark Calibration (25 Aug 2026, SNB SARON -0.060%)
      rates: {
        USD: { ON: 3.85, '1M': 3.80, '3M': 3.75, '6M': 3.70, '1Y': 3.65, '2Y': 3.70, '3Y': 3.75, '5Y': 3.85 },
        EUR: { ON: 2.50, '1M': 2.48, '3M': 2.45, '6M': 2.40, '1Y': 2.40, '2Y': 2.45, '3Y': 2.50, '5Y': 2.65 },
        GBP: { ON: 4.25, '1M': 4.20, '3M': 4.15, '6M': 4.05, '1Y': 3.95, '2Y': 4.00, '3Y': 4.05, '5Y': 4.15 },
        JPY: { ON: 0.50, '1M': 0.52, '3M': 0.55, '6M': 0.65, '1Y': 0.78, '2Y': 0.95, '3Y': 1.10, '5Y': 1.30 },
        CHF: { ON: -0.060, '1M': -0.060, '3M': -0.060, '6M': -0.055, '1Y': -0.040, '2Y': 0.03, '3Y': 0.12, '5Y': 0.28 },
        CAD: { ON: 3.10, '1M': 3.10, '3M': 3.05, '6M': 3.00, '1Y': 3.00, '2Y': 3.10, '3Y': 3.20, '5Y': 3.35 },
        AUD: { ON: 3.85, '1M': 3.85, '3M': 3.80, '6M': 3.80, '1Y': 3.80, '2Y': 3.85, '3Y': 3.95, '5Y': 4.10 }
      },
      basisBps: { EURUSD: -6, GBPUSD: -6, USDJPY: -32, USDCHF: -16, USDCAD: -4, AUDUSD: -5, EURGBP: 0, EURCHF: -2 }
    },
    {
      date: '2026-10-28', // Active Live Market Benchmark (SNB SARON -0.057%)
      rates: {
        USD: { ON: 3.85, '1M': 3.80, '3M': 3.75, '6M': 3.70, '1Y': 3.65, '2Y': 3.70, '3Y': 3.75, '5Y': 3.85 },
        EUR: { ON: 2.50, '1M': 2.48, '3M': 2.45, '6M': 2.40, '1Y': 2.40, '2Y': 2.45, '3Y': 2.50, '5Y': 2.65 },
        GBP: { ON: 4.25, '1M': 4.20, '3M': 4.15, '6M': 4.05, '1Y': 3.95, '2Y': 4.00, '3Y': 4.05, '5Y': 4.15 },
        JPY: { ON: 0.50, '1M': 0.52, '3M': 0.55, '6M': 0.65, '1Y': 0.78, '2Y': 0.95, '3Y': 1.10, '5Y': 1.30 },
        CHF: { ON: -0.057, '1M': -0.057, '3M': -0.055, '6M': -0.050, '1Y': -0.035, '2Y': 0.04, '3Y': 0.12, '5Y': 0.28 },
        CAD: { ON: 3.10, '1M': 3.10, '3M': 3.05, '6M': 3.00, '1Y': 3.00, '2Y': 3.10, '3Y': 3.20, '5Y': 3.35 },
        AUD: { ON: 3.85, '1M': 3.85, '3M': 3.80, '6M': 3.80, '1Y': 3.80, '2Y': 3.85, '3Y': 3.95, '5Y': 4.10 }
      },
      basisBps: { EURUSD: -6, GBPUSD: -6, USDJPY: -32, USDCHF: -16, USDCAD: -4, AUDUSD: -5, EURGBP: 0, EURCHF: -2 }
    },
    {
      date: '2026-11-19', // Real NY Fed SOFR 3.91%, ECB ESTR 2.441% & SNB SARON -0.037%
      rates: {
        USD: { ON: 3.91, '1M': 3.91, '3M': 3.92, '6M': 3.93, '1Y': 3.94, '2Y': 3.88, '3Y': 3.85, '5Y': 3.90 },
        EUR: { ON: 2.441, '1M': 2.44, '3M': 2.44, '6M': 2.43, '1Y': 2.43, '2Y': 2.45, '3Y': 2.50, '5Y': 2.62 },
        GBP: { ON: 4.25, '1M': 4.20, '3M': 4.15, '6M': 4.05, '1Y': 3.95, '2Y': 4.00, '3Y': 4.05, '5Y': 4.15 },
        JPY: { ON: 0.50, '1M': 0.52, '3M': 0.55, '6M': 0.65, '1Y': 0.78, '2Y': 0.95, '3Y': 1.10, '5Y': 1.30 },
        CHF: { ON: -0.037, '1M': -0.048, '3M': -0.047, '6M': -0.045, '1Y': -0.030, '2Y': 0.04, '3Y': 0.12, '5Y': 0.28 },
        CAD: { ON: 3.10, '1M': 3.10, '3M': 3.05, '6M': 3.00, '1Y': 3.00, '2Y': 3.10, '3Y': 3.20, '5Y': 3.35 },
        AUD: { ON: 3.85, '1M': 3.85, '3M': 3.80, '6M': 3.80, '1Y': 3.80, '2Y': 3.85, '3Y': 3.95, '5Y': 4.10 }
      },
      basisBps: { EURUSD: -6, GBPUSD: -6, USDJPY: -32, USDCHF: -16, USDCAD: -4, AUDUSD: -5, EURGBP: 0, EURCHF: -2 }
    },
    {
      date: '2026-11-26', // Active Live Market Benchmark (NY Fed SOFR 3.94%, ECB ESTR 2.444%, SNB SARON -0.037%)
      rates: {
        USD: { ON: 3.94, '1M': 3.94, '3M': 3.94, '6M': 3.94, '1Y': 3.94, '2Y': 3.90, '3Y': 3.88, '5Y': 3.92 },
        EUR: { ON: 2.444, '1M': 2.444, '3M': 2.442, '6M': 2.44, '1Y': 2.44, '2Y': 2.46, '3Y': 2.52, '5Y': 2.65 },
        GBP: { ON: 4.25, '1M': 4.20, '3M': 4.15, '6M': 4.05, '1Y': 3.95, '2Y': 4.00, '3Y': 4.05, '5Y': 4.15 },
        JPY: { ON: 0.50, '1M': 0.52, '3M': 0.55, '6M': 0.65, '1Y': 0.78, '2Y': 0.95, '3Y': 1.10, '5Y': 1.30 },
        CHF: { ON: -0.037, '1M': -0.048, '3M': -0.047, '6M': -0.045, '1Y': -0.030, '2Y': 0.04, '3Y': 0.12, '5Y': 0.28 },
        CAD: { ON: 3.10, '1M': 3.10, '3M': 3.05, '6M': 3.00, '1Y': 3.00, '2Y': 3.10, '3Y': 3.20, '5Y': 3.35 },
        AUD: { ON: 3.85, '1M': 3.85, '3M': 3.80, '6M': 3.80, '1Y': 3.80, '2Y': 3.85, '3Y': 3.95, '5Y': 4.10 }
      },
      basisBps: { EURUSD: -6, GBPUSD: -6, USDJPY: -32, USDCHF: -16, USDCAD: -4, AUDUSD: -5, EURGBP: 0, EURCHF: -2 }
    }
  ];

  const SECONDARY_REGIME_RATES = {
    '2019-10-15': {
      NZD: { ON: 1.00, '1M': 1.02, '3M': 1.05, '6M': 1.08, '1Y': 1.10, '2Y': 1.10, '3Y': 1.15, '5Y': 1.25 },
      SEK: { ON: -0.25, '1M': -0.22, '3M': -0.15, '6M': -0.10, '1Y': -0.05, '2Y': 0.00, '3Y': 0.05, '5Y': 0.15 },
      NOK: { ON: 1.50, '1M': 1.55, '3M': 1.65, '6M': 1.70, '1Y': 1.70, '2Y': 1.65, '3Y': 1.60, '5Y': 1.60 },
      DKK: { ON: -0.75, '1M': -0.72, '3M': -0.68, '6M': -0.65, '1Y': -0.60, '2Y': -0.55, '3Y': -0.50, '5Y': -0.40 },
      PLN: { ON: 1.50, '1M': 1.55, '3M': 1.70, '6M': 1.75, '1Y': 1.80, '2Y': 1.85, '3Y': 1.90, '5Y': 2.00 },
      CZK: { ON: 2.00, '1M': 2.05, '3M': 2.15, '6M': 2.20, '1Y': 2.15, '2Y': 2.00, '3Y': 1.95, '5Y': 1.95 },
      HUF: { ON: 0.90, '1M': 0.95, '3M': 1.05, '6M': 1.15, '1Y': 1.30, '2Y': 1.50, '3Y': 1.70, '5Y': 2.00 },
      RON: { ON: 2.50, '1M': 2.65, '3M': 3.00, '6M': 3.15, '1Y': 3.30, '2Y': 3.50, '3Y': 3.70, '5Y': 4.00 },
      AED: { ON: 2.05, '1M': 2.05, '3M': 2.20, '6M': 2.15, '1Y': 1.95, '2Y': 1.85, '3Y': 1.88, '5Y': 1.95 }
    },
    '2020-04-15': {
      NZD: { ON: 0.25, '1M': 0.28, '3M': 0.30, '6M': 0.35, '1Y': 0.40, '2Y': 0.48, '3Y': 0.58, '5Y': 0.78 },
      SEK: { ON: 0.00, '1M': 0.02, '3M': 0.05, '6M': 0.08, '1Y': 0.10, '2Y': 0.15, '3Y': 0.20, '5Y': 0.30 },
      NOK: { ON: 0.25, '1M': 0.30, '3M': 0.40, '6M': 0.45, '1Y': 0.50, '2Y': 0.55, '3Y': 0.65, '5Y': 0.85 },
      DKK: { ON: -0.60, '1M': -0.58, '3M': -0.50, '6M': -0.42, '1Y': -0.35, '2Y': -0.30, '3Y': -0.25, '5Y': -0.10 },
      PLN: { ON: 0.50, '1M': 0.55, '3M': 0.65, '6M': 0.70, '1Y': 0.75, '2Y': 0.90, '3Y': 1.05, '5Y': 1.30 },
      CZK: { ON: 0.50, '1M': 0.52, '3M': 0.55, '6M': 0.60, '1Y': 0.65, '2Y': 0.75, '3Y': 0.90, '5Y': 1.10 },
      HUF: { ON: 0.90, '1M': 0.95, '3M': 1.05, '6M': 1.15, '1Y': 1.25, '2Y': 1.45, '3Y': 1.65, '5Y': 2.00 },
      RON: { ON: 2.00, '1M': 2.15, '3M': 2.45, '6M': 2.60, '1Y': 2.75, '2Y': 3.00, '3Y': 3.25, '5Y': 3.60 },
      AED: { ON: 0.25, '1M': 0.35, '3M': 0.45, '6M': 0.50, '1Y': 0.55, '2Y': 0.65, '3Y': 0.75, '5Y': 0.95 }
    },
    '2023-10-15': {
      NZD: { ON: 5.50, '1M': 5.55, '3M': 5.65, '6M': 5.70, '1Y': 5.65, '2Y': 5.30, '3Y': 5.05, '5Y': 4.90 },
      SEK: { ON: 4.00, '1M': 4.02, '3M': 4.08, '6M': 4.10, '1Y': 3.95, '2Y': 3.50, '3Y': 3.25, '5Y': 3.05 },
      NOK: { ON: 4.25, '1M': 4.35, '3M': 4.55, '6M': 4.65, '1Y': 4.60, '2Y': 4.25, '3Y': 4.00, '5Y': 3.85 },
      DKK: { ON: 3.60, '1M': 3.62, '3M': 3.67, '6M': 3.72, '1Y': 3.65, '2Y': 3.20, '3Y': 2.95, '5Y': 2.75 },
      PLN: { ON: 5.75, '1M': 5.72, '3M': 5.68, '6M': 5.60, '1Y': 5.45, '2Y': 5.10, '3Y': 4.95, '5Y': 4.90 },
      CZK: { ON: 7.00, '1M': 6.95, '3M': 6.80, '6M': 6.45, '1Y': 5.85, '2Y': 5.05, '3Y': 4.65, '5Y': 4.45 },
      HUF: { ON: 13.00, '1M': 12.60, '3M': 11.90, '6M': 10.90, '1Y': 9.80, '2Y': 8.60, '3Y': 8.00, '5Y': 7.50 },
      RON: { ON: 7.00, '1M': 6.40, '3M': 6.40, '6M': 6.48, '1Y': 6.60, '2Y': 6.50, '3Y': 6.45, '5Y': 6.50 },
      AED: { ON: 5.52, '1M': 5.55, '3M': 5.65, '6M': 5.70, '1Y': 5.65, '2Y': 5.30, '3Y': 5.10, '5Y': 4.95 }
    },
    '2024-09-15': {
      NZD: { ON: 5.25, '1M': 5.10, '3M': 4.90, '6M': 4.60, '1Y': 4.20, '2Y': 3.90, '3Y': 3.85, '5Y': 3.90 },
      SEK: { ON: 3.25, '1M': 3.18, '3M': 3.05, '6M': 2.80, '1Y': 2.50, '2Y': 2.25, '3Y': 2.20, '5Y': 2.25 },
      NOK: { ON: 4.50, '1M': 4.55, '3M': 4.65, '6M': 4.55, '1Y': 4.30, '2Y': 3.95, '3Y': 3.80, '5Y': 3.75 },
      DKK: { ON: 3.15, '1M': 3.10, '3M': 3.00, '6M': 2.80, '1Y': 2.55, '2Y': 2.20, '3Y': 2.10, '5Y': 2.05 },
      PLN: { ON: 5.75, '1M': 5.80, '3M': 5.85, '6M': 5.80, '1Y': 5.55, '2Y': 5.15, '3Y': 4.95, '5Y': 4.90 },
      CZK: { ON: 4.50, '1M': 4.40, '3M': 4.25, '6M': 4.00, '1Y': 3.70, '2Y': 3.45, '3Y': 3.40, '5Y': 3.45 },
      HUF: { ON: 6.75, '1M': 6.65, '3M': 6.50, '6M': 6.30, '1Y': 6.05, '2Y': 5.85, '3Y': 5.85, '5Y': 6.00 },
      RON: { ON: 6.50, '1M': 5.60, '3M': 5.55, '6M': 5.60, '1Y': 5.65, '2Y': 5.75, '3Y': 5.85, '5Y': 6.05 },
      AED: { ON: 5.05, '1M': 5.02, '3M': 4.90, '6M': 4.70, '1Y': 4.35, '2Y': 4.05, '3Y': 3.95, '5Y': 3.90 }
    },
    '2026-default': {
      NZD: { ON: 3.50, '1M': 3.50, '3M': 3.48, '6M': 3.45, '1Y': 3.45, '2Y': 3.55, '3Y': 3.65, '5Y': 3.85 },
      SEK: { ON: 2.25, '1M': 2.25, '3M': 2.22, '6M': 2.20, '1Y': 2.20, '2Y': 2.28, '3Y': 2.38, '5Y': 2.52 },
      NOK: { ON: 4.00, '1M': 4.00, '3M': 3.98, '6M': 3.92, '1Y': 3.85, '2Y': 3.80, '3Y': 3.82, '5Y': 3.90 },
      DKK: { ON: 2.10, '1M': 2.10, '3M': 2.08, '6M': 2.06, '1Y': 2.06, '2Y': 2.10, '3Y': 2.16, '5Y': 2.30 },
      PLN: { ON: 5.00, '1M': 5.00, '3M': 4.95, '6M': 4.85, '1Y': 4.75, '2Y': 4.65, '3Y': 4.65, '5Y': 4.75 },
      CZK: { ON: 3.50, '1M': 3.50, '3M': 3.48, '6M': 3.45, '1Y': 3.42, '2Y': 3.45, '3Y': 3.50, '5Y': 3.65 },
      HUF: { ON: 6.25, '1M': 6.25, '3M': 6.20, '6M': 6.10, '1Y': 5.95, '2Y': 5.85, '3Y': 5.85, '5Y': 6.00 },
      RON: { ON: 6.00, '1M': 5.95, '3M': 5.90, '6M': 5.85, '1Y': 5.85, '2Y': 5.90, '3Y': 6.00, '5Y': 6.20 },
      AED: { ON: 4.14, '1M': 4.14, '3M': 4.14, '6M': 4.14, '1Y': 4.14, '2Y': 4.10, '3Y': 4.08, '5Y': 4.12 }
    }
  };
  for (const reg of HISTORICAL_REGIMES) {
    const sec = SECONDARY_REGIME_RATES[reg.date] || SECONDARY_REGIME_RATES['2026-default'];
    Object.assign(reg.rates, sec);
  }

  const BASELINE_SPOTS = {
    EURUSD: [
      { date: '2019-10-15', rate: 1.1030 }, { date: '2020-04-15', rate: 1.0910 }, { date: '2022-06-15', rate: 1.0440 },
      { date: '2022-09-27', rate: 0.9595 }, { date: '2023-10-15', rate: 1.05216 }, { date: '2024-09-15', rate: 1.10884 },
      { date: '2026-08-25', rate: 1.1662 }, { date: '2026-10-28', rate: 1.1119 },
      { date: '2026-11-19', rate: 1.0978 }, { date: '2026-11-26', rate: 1.0980 }
    ],
    USDEUR: [
      { date: '2019-10-15', rate: 0.9066 }, { date: '2020-04-15', rate: 0.9166 }, { date: '2022-06-15', rate: 0.9579 },
      { date: '2022-09-27', rate: 1.0422 }, { date: '2023-10-15', rate: 0.9504 }, { date: '2024-09-15', rate: 0.9018 },
      { date: '2026-08-25', rate: 0.8566 }, { date: '2026-10-28', rate: 0.8986 },
      { date: '2026-11-19', rate: 0.9109 }, { date: '2026-11-26', rate: 0.9107 }
    ],
    EURGBP: [
      { date: '2019-10-15', rate: 0.8650 }, { date: '2020-04-15', rate: 0.8750 }, { date: '2022-09-27', rate: 0.8950 },
      { date: '2023-10-15', rate: 0.8660 }, { date: '2024-09-15', rate: 0.8440 }, { date: '2026-08-25', rate: 0.8566 },
      { date: '2026-10-28', rate: 0.8373 }
    ],
    GBPUSD: [
      { date: '2019-10-15', rate: 1.2780 }, { date: '2020-04-15', rate: 1.2510 }, { date: '2022-09-26', rate: 1.0350 },
      { date: '2023-10-15', rate: 1.2140 }, { date: '2024-09-15', rate: 1.3125 }, { date: '2026-10-28', rate: 1.3275 }
    ],
    USDJPY: [
      { date: '2019-10-15', rate: 108.85 }, { date: '2020-04-15', rate: 107.50 }, { date: '2022-06-15', rate: 134.20 },
      { date: '2023-10-15', rate: 149.50 }, { date: '2024-09-15', rate: 140.80 }, { date: '2026-10-28', rate: 157.90 }
    ],
    USDCHF: [
      { date: '2019-10-15', rate: 0.9980 }, { date: '2020-04-15', rate: 0.9660 }, { date: '2023-10-15', rate: 0.9020 },
      { date: '2024-09-15', rate: 0.8490 }, { date: '2026-10-28', rate: 0.8312 }
    ],
    USDCAD: [
      { date: '2019-10-15', rate: 1.3200 }, { date: '2020-04-15', rate: 1.4110 }, { date: '2023-10-15', rate: 1.3650 },
      { date: '2024-09-15', rate: 1.3580 }, { date: '2026-10-28', rate: 1.4058 }
    ],
    AUDUSD: [
      { date: '2019-10-15', rate: 0.6750 }, { date: '2020-04-15', rate: 0.6320 }, { date: '2023-10-15', rate: 0.6300 },
      { date: '2024-09-15', rate: 0.6710 }, { date: '2026-10-28', rate: 0.6480 }
    ],
    EURCHF: [
      { date: '2019-10-15', rate: 1.0977 }, { date: '2020-04-15', rate: 1.0534 }, { date: '2023-10-15', rate: 0.9546 },
      { date: '2024-09-15', rate: 0.9387 }, { date: '2026-08-25', rate: 0.9361 }, { date: '2026-10-28', rate: 0.9247 },
      { date: '2026-11-19', rate: 0.9262 }, { date: '2026-11-26', rate: 0.9153 }
    ],
    CHFEUR: [
      { date: '2019-10-15', rate: 0.91100 }, { date: '2020-04-15', rate: 0.94931 }, { date: '2023-10-15', rate: 1.04756 },
      { date: '2024-09-15', rate: 1.06530 }, { date: '2026-08-25', rate: 1.06826 }, { date: '2026-10-28', rate: 1.08143 },
      { date: '2026-11-19', rate: 1.07968 }, { date: '2026-11-26', rate: 1.09254 }
    ],
    EURJPY: [
      { date: '2019-10-15', rate: 120.10 }, { date: '2023-10-15', rate: 157.50 }, { date: '2024-09-15', rate: 156.10 }, { date: '2026-11-30', rate: 173.91 }
    ],
    EURCAD: [
      { date: '2019-10-15', rate: 1.4560 }, { date: '2023-10-15', rate: 1.4362 }, { date: '2024-09-15', rate: 1.5058 }, { date: '2026-11-30', rate: 1.5554 }
    ],
    EURAUD: [
      { date: '2019-10-15', rate: 1.6340 }, { date: '2023-10-15', rate: 1.6700 }, { date: '2024-09-15', rate: 1.6525 }, { date: '2026-11-30', rate: 1.6479 }
    ],
    EURNZD: [
      { date: '2019-10-15', rate: 1.7508 }, { date: '2023-10-15', rate: 1.7894 }, { date: '2024-09-15', rate: 1.7942 }, { date: '2026-11-30', rate: 2.0070 }
    ],
    EURSEK: [
      { date: '2019-10-15', rate: 10.7850 }, { date: '2023-10-15', rate: 11.5320 }, { date: '2024-09-15', rate: 11.3450 }, { date: '2026-11-30', rate: 11.2320 }
    ],
    EURNOK: [
      { date: '2019-10-15', rate: 10.1200 }, { date: '2023-10-15', rate: 11.4950 }, { date: '2024-09-15', rate: 11.7950 }, { date: '2026-11-30', rate: 10.7135 }
    ],
    EURDKK: [
      { date: '2019-10-15', rate: 7.4695 }, { date: '2023-10-15', rate: 7.4585 }, { date: '2024-09-15', rate: 7.4605 }, { date: '2026-11-30', rate: 7.4736 }
    ],
    EURPLN: [
      { date: '2019-10-15', rate: 4.2980 }, { date: '2023-10-15', rate: 4.4650 }, { date: '2024-09-15', rate: 4.2810 }, { date: '2026-11-30', rate: 4.4740 }
    ],
    EURCZK: [
      { date: '2019-10-15', rate: 25.7200 }, { date: '2023-10-15', rate: 24.6400 }, { date: '2024-09-15', rate: 25.1200 }, { date: '2026-11-30', rate: 24.4090 }
    ],
    EURHUF: [
      { date: '2019-10-15', rate: 331.50 }, { date: '2023-10-15', rate: 386.80 }, { date: '2024-09-15', rate: 394.50 }, { date: '2026-11-30', rate: 369.65 }
    ],
    EURRON: [
      { date: '2019-10-15', rate: 4.7560 }, { date: '2023-10-15', rate: 4.9680 }, { date: '2024-09-15', rate: 4.9740 }, { date: '2026-11-30', rate: 5.3445 }
    ],
    EURAED: [
      { date: '2019-10-15', rate: 4.0508 }, { date: '2023-10-15', rate: 3.8641 }, { date: '2024-09-15', rate: 4.0722 }, { date: '2026-11-30', rate: 3.9994 }
    ]
  };

  function interpolateSpotSeries(list, dateStr) {
    const sorted = [...list].sort((a, b) => new Date(a.date) - new Date(b.date));
    if (dateStr <= sorted[0].date) return sorted[0].rate;
    if (dateStr >= sorted[sorted.length - 1].date) return sorted[sorted.length - 1].rate;
    for (let i = 0; i < sorted.length - 1; i++) {
      const d1 = new Date(sorted[i].date).getTime();
      const d2 = new Date(sorted[i + 1].date).getTime();
      const cur = new Date(dateStr).getTime();
      if (cur >= d1 && cur <= d2) {
        const alpha = (cur - d1) / (d2 - d1);
        return sorted[i].rate + alpha * (sorted[i + 1].rate - sorted[i].rate);
      }
    }
    return sorted[sorted.length - 1].rate;
  }

  function getSpotRate(pairKey, dateStr, customSpot = null) {
    if (customSpot != null && !isNaN(parseFloat(customSpot)) && parseFloat(customSpot) > 0) {
      return parseFloat(customSpot);
    }

    const pair = PAIRS[pairKey] || PAIRS.EURUSD;
    if (BASELINE_SPOTS[pairKey]) {
      return parseFloat(interpolateSpotSeries(BASELINE_SPOTS[pairKey], dateStr).toFixed(pair.quoteDecimals));
    }
    if (pair.isInverted && pair.underlyingPair && BASELINE_SPOTS[pair.underlyingPair]) {
      return parseFloat((1 / interpolateSpotSeries(BASELINE_SPOTS[pair.underlyingPair], dateStr)).toFixed(pair.quoteDecimals));
    }
    const getEurTo = (ccy) => {
      if (ccy === 'EUR') return 1.0;
      if (BASELINE_SPOTS[`EUR${ccy}`]) return interpolateSpotSeries(BASELINE_SPOTS[`EUR${ccy}`], dateStr);
      return 1.0;
    };
    const eurToBase = getEurTo(pair.base);
    const eurToQuote = getEurTo(pair.quote);
    if (eurToBase > 0 && eurToQuote > 0) {
      return parseFloat((eurToQuote / eurToBase).toFixed(pair.quoteDecimals));
    }
    return parseFloat(interpolateSpotSeries(BASELINE_SPOTS.EURUSD, dateStr).toFixed(pair.quoteDecimals));
  }

  const liveRatesCache = new Map();
  const liveCurvesCache = new Map();
  const ustYearCsvCache = new Map();

  function getYieldCurve(ccy, dateStr) {
    // 1. Prefer full official central-bank term structure (US Treasury->SOFR OIS / ECB YC) when cached
    const fullCurve = liveCurvesCache.get(`${ccy}_${dateStr}`);
    if (fullCurve && fullCurve.ON != null && fullCurve['1Y'] != null) {
      const c = { ...fullCurve };
      c['1W'] = c['1W'] ?? (c.ON + 0.35 * (c['1M'] - c.ON));
      c['2W'] = c['2W'] ?? (c.ON + 0.65 * (c['1M'] - c.ON));
      c['2M'] = c['2M'] ?? (c['1M'] + 0.5 * (c['3M'] - c['1M']));
      c['9M'] = c['9M'] ?? (c['6M'] + 0.5 * (c['1Y'] - c['6M']));
      return c;
    }

    const sorted = [...HISTORICAL_REGIMES].sort((a, b) => new Date(a.date) - new Date(b.date));
    let raw = sorted[0].rates[ccy] || sorted[0].rates.USD;
    if (dateStr >= sorted[sorted.length - 1].date) {
      raw = sorted[sorted.length - 1].rates[ccy] || sorted[sorted.length - 1].rates.USD;
    } else {
      for (let i = 0; i < sorted.length - 1; i++) {
        const t1 = new Date(sorted[i].date).getTime();
        const t2 = new Date(sorted[i + 1].date).getTime();
        const cur = new Date(dateStr).getTime();
        if (cur >= t1 && cur <= t2) {
          const w = (cur - t1) / (t2 - t1);
          const r1 = sorted[i].rates[ccy] || sorted[i].rates.USD;
          const r2 = sorted[i + 1].rates[ccy] || sorted[i + 1].rates.USD;
          raw = {};
          for (const k of ['ON', '1M', '3M', '6M', '1Y', '2Y', '3Y', '5Y']) {
            raw[k] = r1[k] + w * (r2[k] - r1[k]);
          }
          break;
        }
      }
    }
    // Anchor to live/historical central bank benchmark fixing (NY Fed SOFR / ECB €STR) if cached
    const liveOn = liveRatesCache.get(`${ccy}_${dateStr}`);
    let shifted = { ...raw };
    if (liveOn != null && raw && raw.ON != null) {
      const shift = liveOn - raw.ON;
      const weights = { ON: 1.0, '1M': 1.0, '3M': 1.0, '6M': 0.95, '1Y': 0.85, '2Y': 0.65, '3Y': 0.5, '5Y': 0.35 };
      for (const k of ['ON', '1M', '3M', '6M', '1Y', '2Y', '3Y', '5Y']) {
        shifted[k] = raw[k] + shift * (weights[k] || 1.0);
      }
    }
    const c = { ...shifted };
    c['1W'] = c.ON + 0.35 * (c['1M'] - c.ON);
    c['2W'] = c.ON + 0.65 * (c['1M'] - c.ON);
    c['2M'] = c['1M'] + 0.5 * (c['3M'] - c['1M']);
    c['9M'] = c['6M'] + 0.5 * (c['1Y'] - c['6M']);
    return c;
  }

  async function fetchLiveBenchmarkRates(dateStr) {
    const todayStr = new Date().toISOString().split('T')[0];
    const isTodayOrRecent = (dateStr >= todayStr);
    const dObj = new Date(dateStr);
    const startD10 = new Date(dObj.getTime() - 10 * 86400000).toISOString().split('T')[0];
    const year = dateStr.slice(0, 4);

    const tasks = [];

    // 1. NY Fed SOFR ON
    if (!liveRatesCache.has(`USD_${dateStr}`)) {
      tasks.push((async () => {
        try {
          const url = isTodayOrRecent
            ? 'https://markets.newyorkfed.org/api/rates/secured/sofr/last/1.json'
            : `https://markets.newyorkfed.org/api/rates/secured/sofr/search.json?startDate=${startD10}&endDate=${dateStr}`;
          const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
          if (res.ok) {
            const json = await res.json();
            const list = json.refRates;
            if (list && list.length > 0 && list[0].percentRate != null) {
              liveRatesCache.set(`USD_${dateStr}`, Number(list[0].percentRate));
            }
          }
        } catch (e) {}
      })());
    }

    // 2. US Treasury Full Daily Yield Curve (cached per year, CORS: *)
    if (!liveCurvesCache.has(`USD_${dateStr}`)) {
      tasks.push((async () => {
        try {
          let lines = ustYearCsvCache.get(year);
          if (!lines) {
            const url = `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${year}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${year}&page&_format=csv`;
            const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
            if (res.ok) {
              const txt = await res.text();
              lines = txt.trim().split('\n');
              if (lines.length > 1) ustYearCsvCache.set(year, lines);
            }
          }
          if (lines && lines.length > 1) {
            const hdr = lines[0].split(',').map(s => s.replace(/"/g, '').trim());
            for (let i = 1; i < lines.length; i++) {
              const cols = lines[i].split(',');
              const parts = cols[0].split('/');
              if (parts.length !== 3) continue;
              const iso = `${parts[2]}-${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}`;
              if (iso <= dateStr) {
                const get = (name) => {
                  const idx = hdr.indexOf(name);
                  const val = idx >= 0 ? parseFloat(cols[idx]) : NaN;
                  return isNaN(val) ? null : val;
                };
                const m1 = get('1 Mo'), m2 = get('2 Mo'), m3 = get('3 Mo'), m6 = get('6 Mo');
                const y1 = get('1 Yr'), y2 = get('2 Yr'), y3 = get('3 Yr'), y5 = get('5 Yr');
                if (m1 != null && y1 != null) {
                  liveCurvesCache.set(`USD_RAW_${dateStr}`, { '1M': m1, '2M': m2 ?? m1, '3M': m3 ?? m1, '6M': m6 ?? y1, '1Y': y1, '2Y': y2 ?? y1, '3Y': y3 ?? y2 ?? y1, '5Y': y5 ?? y3 ?? y1 });
                }
                break;
              }
            }
          }
        } catch (e) {}
      })());
    }

    // 3. ECB €STR ON
    if (!liveRatesCache.has(`EUR_${dateStr}`)) {
      tasks.push((async () => {
        try {
          const url = isTodayOrRecent
            ? 'https://data-api.ecb.europa.eu/service/data/EST/B.EU000A2X2A25.WT?lastNObservations=1&format=jsondata'
            : `https://data-api.ecb.europa.eu/service/data/EST/B.EU000A2X2A25.WT?startPeriod=${startD10}&endPeriod=${dateStr}&format=jsondata`;
          const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
          if (res.ok) {
            const json = await res.json();
            const obs = json.dataSets?.[0]?.series?.['0:0:0']?.observations;
            if (obs) {
              const keys = Object.keys(obs).sort((a, b) => Number(a) - Number(b));
              const latestVal = obs[keys[keys.length - 1]]?.[0];
              if (latestVal != null) liveRatesCache.set(`EUR_${dateStr}`, Number(latestVal));
            }
          }
        } catch (e) {}
      })());
    }

    // 4. ECB Official Euro Area Full Yield Curve (3M, 6M, 1Y, 2Y, 3Y, 5Y, CORS: *)
    if (!liveCurvesCache.has(`EUR_${dateStr}`)) {
      tasks.push((async () => {
        try {
          const url = isTodayOrRecent
            ? 'https://data-api.ecb.europa.eu/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_3M+SR_6M+SR_1Y+SR_2Y+SR_3Y+SR_5Y?lastNObservations=1&format=jsondata'
            : `https://data-api.ecb.europa.eu/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_3M+SR_6M+SR_1Y+SR_2Y+SR_3Y+SR_5Y?startPeriod=${startD10}&endPeriod=${dateStr}&format=jsondata`;
          const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
          if (res.ok) {
            const json = await res.json();
            const series = json.dataSets?.[0]?.series || {};
            const dims = json.structure?.dimensions?.series || [];
            const matDim = dims[dims.length - 1]?.values || [];
            const yc = {};
            for (const [k, v] of Object.entries(series)) {
              const idx = Number(k.split(':').pop());
              const id = matDim[idx]?.id?.replace('SR_', '');
              const obs = v.observations || {};
              const ok = Object.keys(obs).sort((a, b) => Number(a) - Number(b));
              if (id && ok.length && obs[ok[ok.length - 1]]?.[0] != null) {
                yc[id] = Number(obs[ok[ok.length - 1]][0]);
              }
            }
            if (yc['3M'] != null && yc['1Y'] != null) {
              liveCurvesCache.set(`EUR_RAW_${dateStr}`, yc);
            }
          }
        } catch (e) {}
      })());
    }

    await Promise.all(tasks);

    // Combine USD SOFR ON + US Treasury Curve (converted to SOFR OIS via Treasury-OIS spread)
    const usdRaw = liveCurvesCache.get(`USD_RAW_${dateStr}`);
    const usdOn = liveRatesCache.get(`USD_${dateStr}`);
    if (usdRaw) {
      const anchorOn = usdOn != null ? usdOn : usdRaw['1M'];
      const oisSpread = usdOn != null ? (usdOn - usdRaw['1M']) : 0;
      liveCurvesCache.set(`USD_${dateStr}`, {
        ON: anchorOn,
        '1M': anchorOn,
        '2M': usdRaw['2M'] + oisSpread,
        '3M': usdRaw['3M'] + oisSpread,
        '6M': usdRaw['6M'] + oisSpread,
        '1Y': usdRaw['1Y'] + oisSpread,
        '2Y': usdRaw['2Y'] + oisSpread,
        '3Y': usdRaw['3Y'] + oisSpread,
        '5Y': usdRaw['5Y'] + oisSpread
      });
    }

    // Combine EUR €STR ON + ECB Yield Curve
    const eurRaw = liveCurvesCache.get(`EUR_RAW_${dateStr}`);
    const eurOn = liveRatesCache.get(`EUR_${dateStr}`);
    if (eurRaw) {
      const anchorOn = eurOn != null ? eurOn : eurRaw['3M'];
      const m1 = anchorOn + (eurRaw['3M'] - anchorOn) * 0.33;
      liveCurvesCache.set(`EUR_${dateStr}`, {
        ON: anchorOn,
        '1M': m1,
        '3M': eurRaw['3M'],
        '6M': eurRaw['6M'] ?? eurRaw['3M'],
        '1Y': eurRaw['1Y'],
        '2Y': eurRaw['2Y'] ?? eurRaw['1Y'],
        '3Y': eurRaw['3Y'] ?? eurRaw['2Y'] ?? eurRaw['1Y'],
        '5Y': eurRaw['5Y'] ?? eurRaw['3Y'] ?? eurRaw['1Y']
      });
    }

    return {
      USD: liveRatesCache.get(`USD_${dateStr}`) ?? null,
      EUR: liveRatesCache.get(`EUR_${dateStr}`) ?? null
    };
  }

  function getBasisBps(pairKey, dateStr, tenor) {
    const pair = PAIRS[pairKey] || PAIRS.EURUSD;
    const lookupKey = pair.underlyingPair || pairKey;
    const isUsdPair = (pair.base === 'USD' || pair.quote === 'USD');
    const defaultBasis = isUsdPair ? -8 : 0;
    const sorted = [...HISTORICAL_REGIMES].sort((a, b) => new Date(a.date) - new Date(b.date));
    let b = (sorted[0].basisBps && sorted[0].basisBps[lookupKey] != null) ? sorted[0].basisBps[lookupKey] : defaultBasis;
    if (dateStr >= sorted[sorted.length - 1].date) {
      b = (sorted[sorted.length - 1].basisBps && sorted[sorted.length - 1].basisBps[lookupKey] != null) ? sorted[sorted.length - 1].basisBps[lookupKey] : defaultBasis;
    } else {
      for (let i = 0; i < sorted.length - 1; i++) {
        const t1 = new Date(sorted[i].date).getTime();
        const t2 = new Date(sorted[i + 1].date).getTime();
        const cur = new Date(dateStr).getTime();
        if (cur >= t1 && cur <= t2) {
          const w = (cur - t1) / (t2 - t1);
          const b1 = (sorted[i].basisBps && sorted[i].basisBps[lookupKey] != null) ? sorted[i].basisBps[lookupKey] : defaultBasis;
          const b2 = (sorted[i + 1].basisBps && sorted[i + 1].basisBps[lookupKey] != null) ? sorted[i + 1].basisBps[lookupKey] : defaultBasis;
          b = b1 + w * (b2 - b1);
          break;
        }
      }
    }
    const mults = { ON: 0.2, TN: 0.2, SN: 0.2, '1W': 0.4, '2W': 0.6, '1M': 0.8, '2M': 0.9, '3M': 1.0, '6M': 1.15, '9M': 1.25, '1Y': 1.35, '2Y': 1.45, '3Y': 1.5, '5Y': 1.5 };
    return b * (mults[tenor] || 1.0);
  }

  function interpolateRate(curve, days) {
    const a = [
      { d: 1, r: curve.ON }, { d: 7, r: curve['1W'] }, { d: 14, r: curve['2W'] }, { d: 30, r: curve['1M'] },
      { d: 60, r: curve['2M'] }, { d: 91, r: curve['3M'] }, { d: 182, r: curve['6M'] }, { d: 273, r: curve['9M'] },
      { d: 365, r: curve['1Y'] }, { d: 730, r: curve['2Y'] }, { d: 1095, r: curve['3Y'] }, { d: 1825, r: curve['5Y'] }
    ];
    if (days <= a[0].d) return a[0].r;
    if (days >= a[a.length - 1].d) return a[a.length - 1].r;
    for (let i = 0; i < a.length - 1; i++) {
      if (days >= a[i].d && days <= a[i + 1].d) {
        const alpha = (days - a[i].d) / (a[i + 1].d - a[i].d);
        return a[i].r + alpha * (a[i + 1].r - a[i].r);
      }
    }
    return curve['3M'];
  }

  function calculateOutright(spot, baseR, quoteR, days, baseBasis, quoteBasis, xccyBps = 0, pairKey = 'EURUSD') {
    const pair = PAIRS[pairKey] || PAIRS.EURUSD;
    const baseCcy = pair.base;
    const quoteCcy = pair.quote;

    let rB = baseR / 100;
    let rQ = quoteR / 100;

    // In interbank CIP (Bloomberg FXFA), the cross-currency basis is applied to the non-USD currency:
    if (baseCcy !== 'USD' && quoteCcy === 'USD') {
      // Non-USD base (EURUSD, GBPUSD, AUDUSD, NZDUSD, CHFUSD): basis on base leg
      rB += (xccyBps / 10000);
    } else if (baseCcy === 'USD' && quoteCcy !== 'USD') {
      // Non-USD quote (USDEUR, USDJPY, USDCHF, USDCAD): basis on quote leg
      rQ += (xccyBps / 10000);
    } else if (pair.isInverted) {
      // Inverted non-USD cross (e.g. CHFEUR = 1/EURCHF): apply triangulated basis to base leg for exact parity
      rB += (xccyBps / 10000);
    } else {
      // Direct non-USD cross (e.g. EURCHF, EURGBP, EURJPY): apply triangulated basis to quote leg
      rQ += (xccyBps / 10000);
    }

    const tB = days / baseBasis;
    const tQ = days / quoteBasis;
    if (days <= 365) {
      return spot * ((1 + rQ * tQ) / (1 + rB * tB));
    } else {
      return spot * (Math.pow(1 + rQ, tQ) / Math.pow(1 + rB, tB));
    }
  }

  function addBdays(d, days) {
    const cur = new Date(d);
    let added = 0;
    while (added < days) {
      cur.setUTCDate(cur.getUTCDate() + 1);
      const dow = cur.getUTCDay();
      if (dow !== 0 && dow !== 6) added++;
    }
    return cur;
  }

  function getSpotDate(tradeD, lag) {
    return addBdays(new Date(tradeD), lag || 2);
  }

  function toUtcDateFromZoned(dateStr, timeStr = '14:15', timeZone = 'Europe/Paris') {
    const [y, m, d] = dateStr.split('-').map(Number);
    const [hh, mm] = (timeStr || '14:15').split(':').map(n => parseInt(n, 10) || 0);
    const utcGuess = Date.UTC(y, m - 1, d, hh, mm, 0);
    if (!timeZone || timeZone === 'UTC') return new Date(utcGuess);
    try {
      const fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        hour12: false,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
      });
      const parts = Object.fromEntries(fmt.formatToParts(new Date(utcGuess)).map(p => [p.type, p.value]));
      const asZonedUtc = Date.UTC(
        Number(parts.year), Number(parts.month) - 1, Number(parts.day),
        Number(parts.hour === '24' ? 0 : parts.hour), Number(parts.minute), Number(parts.second)
      );
      const offsetMs = asZonedUtc - utcGuess;
      return new Date(utcGuess - offsetMs);
    } catch (e) {
      return new Date(utcGuess);
    }
  }

  function getEffectiveTradeDateInfo(dateStr, timeStr = null, timeZone = 'Europe/Paris') {
    if (!timeStr) {
      return { effectiveDateStr: dateStr, rolledAfterNyCut: false, utcTimestamp: null, nyTimeStr: null };
    }
    const utcDate = toUtcDateFromZoned(dateStr, timeStr, timeZone);
    const fmtNy = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York',
      hour12: false,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit'
    });
    const p = Object.fromEntries(fmtNy.formatToParts(utcDate).map(x => [x.type, x.value]));
    const nyHour = parseInt(p.hour === '24' ? '0' : p.hour, 10);
    const nyDateStr = `${p.year}-${p.month}-${p.day}`;
    const nyTimeStr = `${String(nyHour).padStart(2, '0')}:${p.minute} NY`;
    const rolledAfterNyCut = nyHour >= 17;

    let effectiveDateStr = nyDateStr;
    if (rolledAfterNyCut) {
      const nextD = new Date(`${nyDateStr}T00:00:00Z`);
      nextD.setUTCDate(nextD.getUTCDate() + 1);
      effectiveDateStr = nextD.toISOString().split('T')[0];
    }
    return {
      effectiveDateStr,
      rolledAfterNyCut,
      utcTimestamp: Math.floor(utcDate.getTime() / 1000),
      nyTimeStr
    };
  }

  function getMaturityDate(spotD, tenor) {
    const d = new Date(spotD);
    if (tenor === 'ON' || tenor === 'TN' || tenor === 'SN') return addBdays(d, 1);
    const wm = tenor.match(/^(\d+)W$/);
    if (wm) { d.setUTCDate(d.getUTCDate() + parseInt(wm[1]) * 7); return d; }
    const mm = tenor.match(/^(\d+)M$/);
    if (mm) { d.setUTCMonth(d.getUTCMonth() + parseInt(mm[1])); return d; }
    const ym = tenor.match(/^(\d+)Y$/);
    if (ym) { d.setUTCFullYear(d.getUTCFullYear() + parseInt(ym[1])); return d; }
    return d;
  }

  function computeLadder(pairKey, tradeDateStr, applyXccy = true, customSpot = null) {
    const pair = PAIRS[pairKey] || PAIRS.EURUSD;
    const spot = getSpotRate(pairKey, tradeDateStr, customSpot);
    const spotDate = getSpotDate(tradeDateStr, pair.spotLag);
    const spotDateStr = spotDate.toISOString().split('T')[0];

    const baseCcy = CURRENCIES[pair.base];
    const quoteCcy = CURRENCIES[pair.quote];
    const baseCurve = getYieldCurve(pair.base, tradeDateStr);
    const quoteCurve = getYieldCurve(pair.quote, tradeDateStr);

    const ladder = STANDARD_TENORS.map(tenor => {
      const mat = getMaturityDate(spotDate, tenor);
      let days = Math.round((mat.getTime() - spotDate.getTime()) / 86400000);
      if (tenor === 'ON' || tenor === 'TN' || tenor === 'SN') days = 1;
      days = Math.max(1, days);

      const bRate = interpolateRate(baseCurve, days);
      const qRate = interpolateRate(quoteCurve, days);
      const xccy = applyXccy ? getBasisBps(pairKey, tradeDateStr, tenor) : 0;

      const fwd = calculateOutright(spot, bRate, qRate, days, baseCcy.dayCount, quoteCcy.dayCount, xccy, pairKey);
      const ptsMid = (fwd - spot) / pair.pipSize;
      const spread = pair.typicalSpreadPips[tenor] || 0.5;

      const ptsBid = ptsMid - (spread * 0.5);
      const ptsAsk = ptsMid + (spread * 0.5);
      const fwdBid = spot + (ptsBid * pair.pipSize);
      const fwdAsk = spot + (ptsAsk * pair.pipSize);
      const ann = ((fwd - spot) / spot) * (360 / days) * 100;

      return {
        tenor,
        settlementDate: mat.toISOString().split('T')[0],
        days,
        baseRate: parseFloat(bRate.toFixed(3)),
        quoteRate: parseFloat(qRate.toFixed(3)),
        rateDifferential: parseFloat((qRate - bRate).toFixed(3)),
        xccyBps: parseFloat(xccy.toFixed(1)),
        swapPoints: {
          bid: parseFloat(ptsBid.toFixed(pair.pipDecimals)),
          mid: parseFloat(ptsMid.toFixed(pair.pipDecimals)),
          ask: parseFloat(ptsAsk.toFixed(pair.pipDecimals))
        },
        outrightForward: {
          bid: parseFloat(fwdBid.toFixed(pair.quoteDecimals)),
          mid: parseFloat(fwd.toFixed(pair.quoteDecimals)),
          ask: parseFloat(fwdAsk.toFixed(pair.quoteDecimals))
        },
        annPremiumPct: parseFloat(ann.toFixed(3))
      };
    });

    const spotSpread = pair.typicalSpreadPips['1M'] || 0.5;
    return {
      pair: pair.symbol,
      pairName: pair.name,
      lhs: pair.lhs,
      rhs: pair.rhs,
      tradeDate: tradeDateStr,
      spotDate: spotDateStr,
      spot: {
        bid: parseFloat((spot - spotSpread * 0.5 * pair.pipSize).toFixed(pair.quoteDecimals)),
        ask: parseFloat((spot + spotSpread * 0.5 * pair.pipSize).toFixed(pair.quoteDecimals)),
        mid: spot
      },
      baseCcy, quoteCcy, applyXccy, ladder
    };
  }

  function compareCurves(pairKey, d1, d2, applyXccy = true) {
    const c1 = computeLadder(pairKey, d1, applyXccy);
    const c2 = computeLadder(pairKey, d2, applyXccy);
    const pair = PAIRS[pairKey] || PAIRS.EURUSD;

    const comparisons = c1.ladder.map((r1, idx) => {
      const r2 = c2.ladder[idx];
      return {
        tenor: r1.tenor,
        days: r1.days,
        date1: { date: d1, forward: r1.outrightForward.mid, points: r1.swapPoints.mid, rateDiff: r1.rateDifferential },
        date2: { date: d2, forward: r2.outrightForward.mid, points: r2.swapPoints.mid, rateDiff: r2.rateDifferential },
        delta: {
          outright: parseFloat((r2.outrightForward.mid - r1.outrightForward.mid).toFixed(pair.quoteDecimals)),
          pointsPips: parseFloat((r2.swapPoints.mid - r1.swapPoints.mid).toFixed(pair.pipDecimals)),
          rateDiffBps: Math.round((r2.rateDifferential - r1.rateDifferential) * 100)
        }
      };
    });

    return {
      pair: pair.symbol,
      lhs: pair.lhs,
      rhs: pair.rhs,
      date1: d1, date2: d2,
      spot1: c1.spot.mid, spot2: c2.spot.mid,
      spotDelta: parseFloat((c2.spot.mid - c1.spot.mid).toFixed(pair.quoteDecimals)),
      comparisons
    };
  }

  function brokenDate(pairKey, asOf, settle, applyXccy = true, customSpot = null, options = {}) {
    const pair = PAIRS[pairKey] || PAIRS.EURUSD;
    const tradeInfo = getEffectiveTradeDateInfo(asOf, options && options.tradeTime, options && options.timeZone);
    const spot = getSpotRate(pairKey, asOf, customSpot);
    const spotDate = getSpotDate(tradeInfo.effectiveDateStr, pair.spotLag);
    const mat = new Date(settle);
    const days = Math.max(1, Math.round((mat.getTime() - spotDate.getTime()) / 86400000));

    const baseCcy = CURRENCIES[pair.base];
    const quoteCcy = CURRENCIES[pair.quote];
    const baseCurve = getYieldCurve(pair.base, asOf);
    const quoteCurve = getYieldCurve(pair.quote, asOf);

    const bRate = (options && options.baseRate != null && !isNaN(parseFloat(options.baseRate)))
      ? parseFloat(options.baseRate)
      : interpolateRate(baseCurve, days);
    const qRate = (options && options.quoteRate != null && !isNaN(parseFloat(options.quoteRate)))
      ? parseFloat(options.quoteRate)
      : interpolateRate(quoteCurve, days);
    const basisTenor = days > 540 ? '2Y' : (days > 270 ? '1Y' : (days > 90 ? '6M' : '3M'));
    const xccy = applyXccy ? getBasisBps(pairKey, asOf, basisTenor) : 0;

    const fwd = calculateOutright(spot, bRate, qRate, days, baseCcy.dayCount, quoteCcy.dayCount, xccy, pairKey);
    const points = (fwd - spot) / pair.pipSize;
    const ann = ((fwd - spot) / spot) * (360 / days) * 100;

    const pointsSpread = (options && options.spreadPips != null)
      ? options.spreadPips
      : (pair.typicalSpreadPips && pair.typicalSpreadPips[days <= 14 ? '1W' : (days <= 45 ? '1M' : (days <= 100 ? '3M' : (days <= 200 ? '6M' : '1Y')))]) || 0.4;

    const pointsBid = points - (pointsSpread * 0.5);
    const pointsAsk = points + (pointsSpread * 0.5);

    const spotSpreadPips = pair.typicalSpreadPips['1M'] || 0.4;
    const spotBid = parseFloat((spot - spotSpreadPips * 0.5 * pair.pipSize).toFixed(pair.quoteDecimals));
    const spotAsk = parseFloat((spot + spotSpreadPips * 0.5 * pair.pipSize).toFixed(pair.quoteDecimals));

    const fwdBid = spotBid + (pointsBid * pair.pipSize);
    const fwdAsk = spotAsk + (pointsAsk * pair.pipSize);

    return {
      pair: pair.symbol,
      pairName: pair.name,
      lhs: pair.lhs,
      rhs: pair.rhs,
      tradeDate: asOf,
      effectiveTradeDate: tradeInfo.effectiveDateStr,
      rolledAfterNyCut: tradeInfo.rolledAfterNyCut,
      nyTimeStr: tradeInfo.nyTimeStr,
      spotDate: spotDate.toISOString().split('T')[0],
      maturityDate: settle,
      days,
      spot,
      spotBid,
      spotAsk,
      baseRate: parseFloat(bRate.toFixed(4)),
      quoteRate: parseFloat(qRate.toFixed(4)),
      xccyBps: parseFloat(xccy.toFixed(2)),
      swapPoints: parseFloat(points.toFixed(pair.pipDecimals)),
      pointsBid: parseFloat(pointsBid.toFixed(pair.pipDecimals)),
      pointsAsk: parseFloat(pointsAsk.toFixed(pair.pipDecimals)),
      outrightForward: parseFloat(fwd.toFixed(pair.quoteDecimals)),
      forwardBid: parseFloat(fwdBid.toFixed(pair.quoteDecimals)),
      forwardAsk: parseFloat(fwdAsk.toFixed(pair.quoteDecimals)),
      annPremiumPct: parseFloat(ann.toFixed(3))
    };
  }

  function windowForward(pairKey, asOf, windowStart, windowEnd, direction = 'BUY_LHS', options = {}) {
    const pair = PAIRS[pairKey] || PAIRS.EURUSD;
    const applyXccy = options.applyXccy !== false;
    const notional = parseFloat(options.notional) || 1000000;
    const customSpot = options.spot != null && parseFloat(options.spot) > 0 ? parseFloat(options.spot) : null;

    const startFwd = brokenDate(pairKey, asOf, windowStart, applyXccy, customSpot, options);
    const endFwd = brokenDate(pairKey, asOf, windowEnd, applyXccy, customSpot, options);

    const isUpward = endFwd.outrightForward >= startFwd.outrightForward;
    const isLHS = (direction === 'LHS' || direction === 'SELL_LHS' || direction === 'SELL_BASE' || direction === 'SELL');

    let windowRate;
    let worstCaseDate;
    let worstCaseDays;
    let windowPoints;
    let windowBid;
    let windowAsk;
    let windowPointsBid;
    let windowPointsAsk;

    if (!isUpward) {
      // REGIME: DEPORT (Downward Sloping, F_end < F_start)
      // "quand on est en déport la date de fin modifie le taux à la baisse"
      worstCaseDate = windowEnd;
      worstCaseDays = endFwd.days;
      windowBid = endFwd.forwardBid;
      windowAsk = endFwd.forwardAsk;
      windowPointsBid = (windowBid - startFwd.spotBid) / pair.pipSize;
      windowPointsAsk = (windowAsk - startFwd.spotAsk) / pair.pipSize;
      windowRate = isLHS ? windowBid : windowAsk;
      windowPoints = isLHS ? windowPointsBid : windowPointsAsk;
    } else {
      // REGIME: REPORT (Upward Sloping, F_end >= F_start)
      // "quand on est en report la date de début modifie le taux à la hausse"
      if (isLHS) {
        worstCaseDate = windowStart;
        worstCaseDays = startFwd.days;
        windowRate = startFwd.forwardBid;
        windowPoints = (startFwd.forwardBid - startFwd.spotBid) / pair.pipSize;
      } else {
        worstCaseDate = windowEnd;
        worstCaseDays = endFwd.days;
        windowRate = endFwd.forwardAsk;
        windowPoints = (endFwd.forwardAsk - startFwd.spotAsk) / pair.pipSize;
      }
      windowBid = startFwd.forwardBid;
      windowAsk = endFwd.forwardAsk;
      windowPointsBid = (windowBid - startFwd.spotBid) / pair.pipSize;
      windowPointsAsk = (windowAsk - startFwd.spotAsk) / pair.pipSize;
    }

    const benchmarkEndRate = isLHS ? endFwd.forwardBid : endFwd.forwardAsk;
    const carryCostPips = Math.abs(windowRate - benchmarkEndRate) / pair.pipSize;
    const carryCostCash = Math.abs(windowRate - benchmarkEndRate) * notional;
    const totalSettlementCash = notional * windowRate;

    const windowSchedule = [];
    const sDate = new Date(windowStart);
    const eDate = new Date(windowEnd);
    const step = Math.max(1, Math.floor((eDate - sDate) / (1000 * 86400 * 5)));

    let cur = new Date(sDate);
    while (cur <= eDate) {
      const dStr = cur.toISOString().split('T')[0];
      const sub = brokenDate(pairKey, asOf, dStr, applyXccy, customSpot, options);
      windowSchedule.push({
        date: dStr,
        days: sub.days,
        forwardBid: sub.forwardBid,
        forwardAsk: sub.forwardAsk,
        outrightForward: sub.outrightForward,
        swapPoints: sub.swapPoints,
        pointsBid: sub.pointsBid,
        pointsAsk: sub.pointsAsk
      });
      cur.setUTCDate(cur.getUTCDate() + step);
    }
    if (windowSchedule[windowSchedule.length - 1].date !== windowEnd) {
      windowSchedule.push({
        date: windowEnd,
        days: endFwd.days,
        forwardBid: endFwd.forwardBid,
        forwardAsk: endFwd.forwardAsk,
        outrightForward: endFwd.outrightForward,
        swapPoints: endFwd.swapPoints,
        pointsBid: endFwd.pointsBid,
        pointsAsk: endFwd.pointsAsk
      });
    }

    return {
      pair: pair.symbol,
      pairName: pair.name,
      base: pair.base,
      quote: pair.quote,
      lhs: pair.base,
      rhs: pair.quote,
      tradeDate: asOf,
      effectiveTradeDate: startFwd.effectiveTradeDate,
      rolledAfterNyCut: startFwd.rolledAfterNyCut,
      nyTimeStr: startFwd.nyTimeStr,
      spotDate: startFwd.spotDate,
      baseRate: startFwd.baseRate,
      quoteRate: startFwd.quoteRate,
      xccyBps: endFwd.xccyBps,
      baseCcy: { benchmark: CURRENCIES[pair.base].benchmarkRate },
      quoteCcy: { benchmark: CURRENCIES[pair.quote].benchmarkRate },
      spot: startFwd.spot,
      spotBid: startFwd.spotBid,
      spotAsk: startFwd.spotAsk,
      direction: isLHS ? 'LHS' : 'RHS',
      directionLabel: isLHS ? `LHS — Client SELLS ${pair.base} / BUYS ${pair.quote} (Bid)` : `RHS — Client BUYS ${pair.base} / SELLS ${pair.quote} (Ask)`,
      windowStart,
      windowEnd,
      windowDurationDays: endFwd.days - startFwd.days,
      windowBid: parseFloat(windowBid.toFixed(pair.quoteDecimals)),
      windowAsk: parseFloat(windowAsk.toFixed(pair.quoteDecimals)),
      windowPointsBid: parseFloat(windowPointsBid.toFixed(pair.pipDecimals)),
      windowPointsAsk: parseFloat(windowPointsAsk.toFixed(pair.pipDecimals)),
      windowRate: parseFloat(windowRate.toFixed(pair.quoteDecimals)),
      windowPoints: parseFloat(windowPoints.toFixed(pair.pipDecimals)),
      worstCaseDate,
      worstCaseDays,
      curveStructure: isUpward ? 'PREMIUM (Upward Sloping)' : 'DISCOUNT (Downward Sloping)',
      startDatePricing: {
        date: windowStart,
        days: startFwd.days,
        bid: startFwd.forwardBid,
        ask: startFwd.forwardAsk,
        mid: startFwd.outrightForward,
        pointsBid: startFwd.pointsBid,
        pointsAsk: startFwd.pointsAsk,
        pointsMid: startFwd.swapPoints
      },
      endDatePricing: {
        date: windowEnd,
        days: endFwd.days,
        bid: endFwd.forwardBid,
        ask: endFwd.forwardAsk,
        mid: endFwd.outrightForward,
        pointsBid: endFwd.pointsBid,
        pointsAsk: endFwd.pointsAsk,
        pointsMid: endFwd.swapPoints
      },
      windowCost: {
        pips: parseFloat(carryCostPips.toFixed(pair.pipDecimals)),
        cashflow: parseFloat(carryCostCash.toFixed(2)),
        currency: pair.quote
      },
      notional: {
        baseAmount: notional,
        baseCurrency: pair.base,
        settlementCashflow: parseFloat(totalSettlementCash.toFixed(2)),
        quoteCurrency: pair.quote,
        lhsAmount: notional,
        lhsCurrency: pair.base,
        rhsSettlementCashflow: parseFloat(totalSettlementCash.toFixed(2)),
        rhsCurrency: pair.quote
      },
      windowSchedule
    };
  }

  function tenorHistory(pairKey, tenor, startDate, endDate, stepDays = 14) {
    const series = [];
    let cur = new Date(startDate);
    const end = new Date(endDate);
    while (cur <= end) {
      const dStr = cur.toISOString().split('T')[0];
      const lad = computeLadder(pairKey, dStr);
      const row = lad.ladder.find(r => r.tenor === tenor) || lad.ladder[6];
      series.push({
        date: dStr,
        spot: lad.spot.mid,
        forward: row.outrightForward.mid,
        points: row.swapPoints.mid,
        rateDiff: row.rateDifferential
      });
      cur.setUTCDate(cur.getUTCDate() + stepDays);
    }
    return { pair: pairKey, tenor, series };
  }

  const clientSpotCache = new Map();

  async function fetchLiveSpot(pairKey, dateStr, customSpot = null, forceRefresh = false, options = {}) {
    if (customSpot != null && !isNaN(parseFloat(customSpot)) && parseFloat(customSpot) > 0) {
      return getSpotBidAsk(pairKey, dateStr, customSpot);
    }
    const pair = PAIRS[pairKey] || PAIRS.EURUSD;
    const tradeTime = options && options.tradeTime ? options.tradeTime : null;
    const timeZone = options && options.timeZone ? options.timeZone : 'Europe/Paris';
    const tradeInfo = getEffectiveTradeDateInfo(dateStr, tradeTime, timeZone);
    const cacheKey = tradeTime ? `${pairKey}_${dateStr}_${tradeTime}_${timeZone}` : `${pairKey}_${dateStr}`;
    const todayStr = new Date().toISOString().split('T')[0];
    const nowSec = Math.floor(Date.now() / 1000);
    const isHistoricalTimestamp = tradeInfo.utcTimestamp != null && (nowSec - tradeInfo.utcTimestamp > 900);
    const isToday = (dateStr >= todayStr) && !isHistoricalTimestamp;

    if (!forceRefresh && clientSpotCache.has(cacheKey)) {
      const cached = clientSpotCache.get(cacheKey);
      if (!isToday || (Date.now() - cached.timestamp < 30000)) {
        return cached;
      }
    }

    let fetchedRate = null;
    let source = 'INTERBANK_BASELINE';
    let isLive = false;

    // 1. Direct browser fetch from TradingView (CORS enabled, Real-time Interbank Streaming)
    if (isToday) {
      try {
        const tvRes = await fetch('https://scanner.tradingview.com/forex/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            symbols: { tickers: [`FX_IDC:${pairKey}`, `FX:${pairKey}`, `OANDA:${pairKey}`] },
            columns: ['close', 'bid', 'ask']
          }),
          signal: AbortSignal.timeout(3500)
        });
        if (tvRes.ok) {
          const tvJson = await tvRes.json();
          const item = tvJson.data && tvJson.data.find(d => d && d.d && d.d[0] > 0);
          if (item) {
            const tvClose = item.d[0];
            const tvBid = (item.d[1] && item.d[1] > 0) ? item.d[1] : null;
            const tvAsk = (item.d[2] && item.d[2] > 0) ? item.d[2] : null;

            const spotMid = parseFloat(tvClose.toFixed(pair.quoteDecimals));
            const spreadPips = pair.typicalSpreadPips['1M'] || 0.4;
            const spotBid = tvBid != null ? parseFloat(tvBid.toFixed(pair.quoteDecimals)) : parseFloat((spotMid - spreadPips * 0.5 * pair.pipSize).toFixed(pair.quoteDecimals));
            const spotAsk = tvAsk != null ? parseFloat(tvAsk.toFixed(pair.quoteDecimals)) : parseFloat((spotMid + spreadPips * 0.5 * pair.pipSize).toFixed(pair.quoteDecimals));

            const result = {
              pair: pairKey,
              date: dateStr,
              rate: spotMid,
              mid: spotMid,
              bid: spotBid,
              ask: spotAsk,
              spreadPips: parseFloat(((spotAsk - spotBid) / pair.pipSize).toFixed(2)),
              source: 'TRADINGVIEW_LIVE',
              isLive: true,
              timestamp: Date.now()
            };
            clientSpotCache.set(cacheKey, result);
            return result;
          }
        }
      } catch (e) {}

      // 2. Direct browser fetch from Coinbase (CORS enabled)
      try {
        const cbRes = await fetch(`https://api.coinbase.com/v2/exchange-rates?currency=${pair.base}`, {
          signal: AbortSignal.timeout(3000)
        });
        if (cbRes.ok) {
          const cbJson = await cbRes.json();
          const r = cbJson.data && cbJson.data.rates && cbJson.data.rates[pair.quote];
          if (r && parseFloat(r) > 0) {
            fetchedRate = parseFloat(parseFloat(r).toFixed(pair.quoteDecimals));
            source = 'COINBASE_LIVE';
            isLive = true;
          }
        }
      } catch (e) {}

      // 3. Try local server API if running
      if (!fetchedRate) {
        try {
          const res = await fetch(`/api/spot?pair=${pairKey}&date=${dateStr}${forceRefresh ? '&refresh=true' : ''}`, {
            signal: AbortSignal.timeout(2000)
          });
          if (res.ok) {
            const data = await res.json();
            if (data && data.mid > 0) {
              clientSpotCache.set(cacheKey, { ...data, timestamp: Date.now() });
              return data;
            }
          }
        } catch (e) {}
      }
    } else {
      // Historical / Intraday:
      // A. Try local server intraday Yahoo feed if available
      if (tradeTime) {
        try {
          const res = await fetch(`/api/spot?pair=${pairKey}&date=${dateStr}&time=${encodeURIComponent(tradeTime)}&tz=${encodeURIComponent(timeZone)}${forceRefresh ? '&refresh=true' : ''}`, {
            signal: AbortSignal.timeout(2500)
          });
          if (res.ok) {
            const data = await res.json();
            if (data && data.mid > 0) {
              clientSpotCache.set(cacheKey, { ...data, timestamp: Date.now() });
              return data;
            }
          }
        } catch (e) {}

        // B. Direct browser CORS intraday OHLC via Kraken (works on GitHub Pages!)
        if (tradeInfo.utcTimestamp) {
          try {
            const targetTs = tradeInfo.utcTimestamp;
            const ageDays = (nowSec - targetTs) / 86400;
            const krakenPair = pair.underlyingPair || pairKey;
            if (ageDays >= 0 && ageDays < 30 && ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'AUDUSD', 'EURGBP', 'EURJPY', 'EURCHF'].includes(krakenPair)) {
              const interval = ageDays < 2.2 ? 5 : (ageDays < 7.0 ? 15 : 60);
              const since = targetTs - (interval * 60 * 12);
              const kRes = await fetch(`https://api.kraken.com/0/public/OHLC?pair=${krakenPair}&interval=${interval}&since=${since}`, {
                signal: AbortSignal.timeout(3500)
              });
              if (kRes.ok) {
                const kJson = await kRes.json();
                const resKey = kJson.result && Object.keys(kJson.result).find(k => k !== 'last');
                const bars = resKey ? kJson.result[resKey] : null;
                if (bars && bars.length > 0) {
                  let bestBar = null;
                  let bestDiff = Infinity;
                  for (const b of bars) {
                    const diff = Math.abs(b[0] - targetTs);
                    if (diff < bestDiff) {
                      bestDiff = diff;
                      bestBar = b;
                    }
                  }
                  if (bestBar && bestDiff <= 7200) {
                    const rawClose = parseFloat(bestBar[4]);
                    if (rawClose > 0) {
                      const finalVal = pair.isInverted ? (1 / rawClose) : rawClose;
                      fetchedRate = parseFloat(finalVal.toFixed(pair.quoteDecimals));
                      source = `KRAKEN_INTRADAY_${interval}M`;
                      isLive = false;
                    }
                  }
                }
              }
            }
          } catch (e) {}
        }
      }
      // C. Historical ECB fixing (Frankfurter)
      if (!fetchedRate) {
        try {
          const res = await fetch(`https://api.frankfurter.dev/v1/${dateStr}?base=${pair.base}`, {
            signal: AbortSignal.timeout(3500)
          });
          if (res.ok) {
            const d = await res.json();
            if (d.rates && d.rates[pair.quote]) {
              fetchedRate = parseFloat(d.rates[pair.quote].toFixed(pair.quoteDecimals));
              source = 'ECB_HISTORICAL_FIXING';
              isLive = false;
            }
          }
        } catch (e) {}
      }
    }

    if (!fetchedRate) {
      fetchedRate = getSpotRate(pairKey, dateStr, null);
    }

    const spotSpread = pair.typicalSpreadPips['1M'] || 0.4;
    const spotBid = parseFloat((fetchedRate - spotSpread * 0.5 * pair.pipSize).toFixed(pair.quoteDecimals));
    const spotAsk = parseFloat((fetchedRate + spotSpread * 0.5 * pair.pipSize).toFixed(pair.quoteDecimals));

    const result = {
      pair: pairKey,
      date: dateStr,
      rate: fetchedRate,
      mid: fetchedRate,
      bid: spotBid,
      ask: spotAsk,
      spreadPips: spotSpread,
      source,
      isLive,
      timestamp: Date.now()
    };

    clientSpotCache.set(cacheKey, result);
    return result;
  }

  function getSpotBidAsk(pairKey, dateStr, customSpot = null, direction = 'RHS') {
    const pair = PAIRS[pairKey] || PAIRS.EURUSD;
    const spotMid = getSpotRate(pairKey, dateStr, customSpot);
    const spotSpreadPips = pair.typicalSpreadPips['1M'] || 0.4;
    const spotBid = parseFloat((spotMid - spotSpreadPips * 0.5 * pair.pipSize).toFixed(pair.quoteDecimals));
    const spotAsk = parseFloat((spotMid + spotSpreadPips * 0.5 * pair.pipSize).toFixed(pair.quoteDecimals));
    const isLHS = (direction === 'LHS' || direction === 'SELL_LHS' || direction === 'SELL');
    return {
      mid: spotMid,
      bid: spotBid,
      ask: spotAsk,
      rateForDirection: isLHS ? spotBid : spotAsk
    };
  }

  return {
    CURRENCIES,
    PAIRS,
    STANDARD_TENORS,
    getSpotRate,
    getSpotBidAsk,
    fetchLiveSpot,
    fetchLiveBenchmarkRates,
    getEffectiveTradeDateInfo,
    getYieldCurve,
    computeLadder,
    compareCurves,
    brokenDate,
    windowForward,
    tenorHistory
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CIP_CLIENT;
}

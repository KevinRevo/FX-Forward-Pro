/**
 * Covered Interest Rate Parity (CIP) Engine & FX Forward Ladder Calculator
 * Recreates Bloomberg FRD (Forward Rate Display) and FXFA (FX Forward Analytics).
 */

const { PAIRS, CURRENCIES, STANDARD_TENORS } = require('./conventions');
const { getSpotDate, getTenorMaturityDate, getDayCount, formatDateISO, getEffectiveTradeDateInfo } = require('./calendar');
const {
  getSpotRate,
  getYieldCurve,
  fetchLiveBenchmarkRates,
  getCrossCurrencyBasisBps,
  interpolateRateForDays
} = require('./market-data');

/**
 * Calculate Outright Forward Rate from Spot, Rates, and Day Count
 * Follows Bloomberg FXFA / Interbank Covered Interest Parity (CIP) standard:
 * Basis is applied to the non-USD currency against flat USD benchmark.
 */
function calculateOutrightForward(spot, baseRatePct, quoteRatePct, days, baseBasis, quoteBasis, xccyBps = 0, pairKey = 'EURUSD') {
  const pair = PAIRS[pairKey] || PAIRS.EURUSD;
  const baseCcy = pair.base;
  const quoteCcy = pair.quote;

  let rBase = baseRatePct / 100;
  let rQuote = quoteRatePct / 100;

  if (baseCcy !== 'USD' && quoteCcy === 'USD') {
    // Non-USD base (EURUSD, GBPUSD, AUDUSD, NZDUSD, CHFUSD): basis is on base leg
    rBase += (xccyBps / 10000);
  } else if (baseCcy === 'USD' && quoteCcy !== 'USD') {
    // Non-USD quote (USDEUR, USDJPY, USDCHF, USDCAD): basis is on quote leg
    rQuote += (xccyBps / 10000);
  } else if (pair.isInverted) {
    // Inverted non-USD cross (e.g. CHFEUR = 1/EURCHF): apply triangulated basis to base leg for exact parity
    rBase += (xccyBps / 10000);
  } else {
    // Direct non-USD cross (e.g. EURCHF, EURGBP, EURJPY): apply triangulated basis to quote leg
    rQuote += (xccyBps / 10000);
  }

  const tBase = days / baseBasis;
  const tQuote = days / quoteBasis;

  let forward;
  if (days <= 365) {
    // Money Market Simple Interest CIP
    const numerator = 1 + (rQuote * tQuote);
    const denominator = 1 + (rBase * tBase);
    forward = spot * (numerator / denominator);
  } else {
    // Multi-year compound CIP
    const numerator = Math.pow(1 + rQuote, tQuote);
    const denominator = Math.pow(1 + rBase, tBase);
    forward = spot * (numerator / denominator);
  }

  return forward;
}

/**
 * Build the full Forward Rate Display (FRD) ladder for a pair on a given date.
 */
async function getForwardLadder(pairKey, tradeDateStr, options = {}) {
  const pair = PAIRS[pairKey] || PAIRS.EURUSD;
  const applyXccy = options.applyXccy !== false; // Default true (matches real interbank market)

  await fetchLiveBenchmarkRates(tradeDateStr);
  const tradeInfo = getEffectiveTradeDateInfo(tradeDateStr, options.tradeTime, options.timeZone);
  const spotMid = await getSpotRate(pairKey, tradeDateStr);
  const spotDate = getSpotDate(tradeInfo.effectiveDateStr, pairKey);
  const spotDateStr = formatDateISO(spotDate);

  const baseCcy = CURRENCIES[pair.base];
  const quoteCcy = CURRENCIES[pair.quote];

  const baseCurve = getYieldCurve(pair.base, tradeDateStr);
  const quoteCurve = getYieldCurve(pair.quote, tradeDateStr);

  const spotSpreadPips = pair.typicalSpreadPips['1M'] || 0.5;
  const spotBid = parseFloat((spotMid - (spotSpreadPips * 0.5 * pair.pipSize)).toFixed(pair.quoteDecimals));
  const spotAsk = parseFloat((spotMid + (spotSpreadPips * 0.5 * pair.pipSize)).toFixed(pair.quoteDecimals));

  const ladder = [];

  for (const tenor of STANDARD_TENORS) {
    const maturityDate = getTenorMaturityDate(tradeDateStr, tenor, pairKey);
    const maturityDateStr = formatDateISO(maturityDate);

    let days = 0;
    if (tenor === 'ON' || tenor === 'TN' || tenor === 'SN') {
      days = 1;
    } else {
      days = Math.max(1, getDayCount(spotDate, maturityDate));
    }

    // Get interpolated rates along the curve
    const baseRate = interpolateRateForDays(baseCurve, days);
    const quoteRate = interpolateRateForDays(quoteCurve, days);

    const xccyBps = applyXccy ? getCrossCurrencyBasisBps(pairKey, tradeDateStr, tenor) : 0;

    // Outright Forward Mid
    const fwdMid = calculateOutrightForward(
      spotMid,
      baseRate,
      quoteRate,
      days,
      baseCcy.dayCount,
      quoteCcy.dayCount,
      xccyBps,
      pairKey
    );

    // Swap Points (in pips)
    const pointsMid = (fwdMid - spotMid) / pair.pipSize;

    // Bid/Ask spread for forward points
    const pointsSpread = pair.typicalSpreadPips[tenor] || 0.5;
    const pointsBid = pointsMid - (pointsSpread * 0.5);
    const pointsAsk = pointsMid + (pointsSpread * 0.5);

    const fwdBid = spotBid + (pointsBid * pair.pipSize);
    const fwdAsk = spotAsk + (pointsAsk * pair.pipSize);

    // Annualized forward premium/discount (% p.a.)
    const annPremiumPct = (days > 0) ? ((fwdMid - spotMid) / spotMid) * (360 / days) * 100 : 0;

    ladder.push({
      tenor,
      settlementDate: maturityDateStr,
      days,
      baseRate: parseFloat(baseRate.toFixed(3)),
      quoteRate: parseFloat(quoteRate.toFixed(3)),
      rateDifferential: parseFloat((quoteRate - baseRate).toFixed(3)),
      xccyBps: parseFloat(xccyBps.toFixed(1)),
      swapPoints: {
        bid: parseFloat(pointsBid.toFixed(pair.pipDecimals)),
        ask: parseFloat(pointsAsk.toFixed(pair.pipDecimals)),
        mid: parseFloat(pointsMid.toFixed(pair.pipDecimals))
      },
      outrightForward: {
        bid: parseFloat(fwdBid.toFixed(pair.quoteDecimals)),
        ask: parseFloat(fwdAsk.toFixed(pair.quoteDecimals)),
        mid: parseFloat(fwdMid.toFixed(pair.quoteDecimals))
      },
      annPremiumPct: parseFloat(annPremiumPct.toFixed(3))
    });
  }

  return {
    pair: pair.symbol,
    pairName: pair.name,
    tradeDate: tradeDateStr,
    effectiveTradeDate: tradeInfo.effectiveDateStr,
    rolledAfterNyCut: tradeInfo.rolledAfterNyCut,
    nyTimeStr: tradeInfo.nyTimeStr,
    spotDate: spotDateStr,
    spot: {
      bid: spotBid,
      ask: spotAsk,
      mid: spotMid
    },
    baseCcy: {
      code: baseCcy.code,
      dayCount: baseCcy.dayCount,
      benchmark: baseCcy.benchmarkRate
    },
    quoteCcy: {
      code: quoteCcy.code,
      dayCount: quoteCcy.dayCount,
      benchmark: quoteCcy.benchmarkRate
    },
    applyXccy,
    ladder
  };
}

/**
 * Broken-Date Forward Calculator
 */
async function calculateBrokenDateForward(pairKey, tradeDateStr, targetMaturityStr, options = {}) {
  const pair = PAIRS[pairKey] || PAIRS.EURUSD;
  const applyXccy = options.applyXccy !== false;

  await fetchLiveBenchmarkRates(tradeDateStr);
  const tradeInfo = getEffectiveTradeDateInfo(tradeDateStr, options.tradeTime, options.timeZone);

  const spotMid = (options.spot != null && parseFloat(options.spot) > 0)
    ? parseFloat(options.spot)
    : await getSpotRate(pairKey, tradeDateStr);

  const spotDate = getSpotDate(tradeInfo.effectiveDateStr, pairKey);
  const spotDateStr = formatDateISO(spotDate);

  const maturityDate = new Date(targetMaturityStr);
  const days = Math.max(1, getDayCount(spotDate, maturityDate));

  const baseCcy = CURRENCIES[pair.base];
  const quoteCcy = CURRENCIES[pair.quote];

  const baseCurve = getYieldCurve(pair.base, tradeDateStr);
  const quoteCurve = getYieldCurve(pair.quote, tradeDateStr);

  const baseRate = (options.baseRate != null && !isNaN(parseFloat(options.baseRate)))
    ? parseFloat(options.baseRate)
    : interpolateRateForDays(baseCurve, days);

  const quoteRate = (options.quoteRate != null && !isNaN(parseFloat(options.quoteRate)))
    ? parseFloat(options.quoteRate)
    : interpolateRateForDays(quoteCurve, days);

  const basisTenor = days > 540 ? '2Y' : (days > 270 ? '1Y' : (days > 90 ? '6M' : '3M'));
  const xccyBps = applyXccy ? getCrossCurrencyBasisBps(pairKey, tradeDateStr, basisTenor) : 0;

  const fwdMid = calculateOutrightForward(
    spotMid,
    baseRate,
    quoteRate,
    days,
    baseCcy.dayCount,
    quoteCcy.dayCount,
    xccyBps,
    pairKey
  );

  const pointsMid = (fwdMid - spotMid) / pair.pipSize;
  const annPremiumPct = ((fwdMid - spotMid) / spotMid) * (360 / days) * 100;

  // Interbank Bid / Ask pricing:
  // Points Spread is the market standard two-way spread on swap points
  const pointsSpread = (options.spreadPips != null)
    ? parseFloat(options.spreadPips)
    : (pair.typicalSpreadPips && pair.typicalSpreadPips[days <= 14 ? '1W' : (days <= 45 ? '1M' : (days <= 100 ? '3M' : (days <= 200 ? '6M' : '1Y')))]) || 0.4;

  const pointsBid = pointsMid - (pointsSpread * 0.5);
  const pointsAsk = pointsMid + (pointsSpread * 0.5);

  const spotSpreadPips = (pair.typicalSpreadPips && pair.typicalSpreadPips['1M']) || 0.4;
  const spotBid = parseFloat((spotMid - spotSpreadPips * 0.5 * pair.pipSize).toFixed(pair.quoteDecimals));
  const spotAsk = parseFloat((spotMid + spotSpreadPips * 0.5 * pair.pipSize).toFixed(pair.quoteDecimals));

  // Forward Bid = Spot Bid + Points Bid (in pips)
  // Forward Ask = Spot Ask + Points Ask (in pips)
  const fwdBid = spotBid + (pointsBid * pair.pipSize);
  const fwdAsk = spotAsk + (pointsAsk * pair.pipSize);

  return {
    pair: pair.symbol,
    pairName: pair.name,
    lhs: pair.lhs,
    rhs: pair.rhs,
    tradeDate: tradeDateStr,
    effectiveTradeDate: tradeInfo.effectiveDateStr,
    rolledAfterNyCut: tradeInfo.rolledAfterNyCut,
    nyTimeStr: tradeInfo.nyTimeStr,
    spotDate: spotDateStr,
    maturityDate: targetMaturityStr,
    days,
    spot: spotMid,
    spotBid,
    spotAsk,
    baseRate: parseFloat(baseRate.toFixed(4)),
    quoteRate: parseFloat(quoteRate.toFixed(4)),
    xccyBps: parseFloat(xccyBps.toFixed(2)),
    swapPoints: parseFloat(pointsMid.toFixed(pair.pipDecimals)),
    pointsBid: parseFloat(pointsBid.toFixed(pair.pipDecimals)),
    pointsAsk: parseFloat(pointsAsk.toFixed(pair.pipDecimals)),
    outrightForward: parseFloat(fwdMid.toFixed(pair.quoteDecimals)),
    forwardBid: parseFloat(fwdBid.toFixed(pair.quoteDecimals)),
    forwardAsk: parseFloat(fwdAsk.toFixed(pair.quoteDecimals)),
    forwardSpreadPips: parseFloat(pointsSpread.toFixed(2)),
    annPremiumPct: parseFloat(annPremiumPct.toFixed(3))
  };
}

/**
 * Historical Comparison between two dates (COMP functionality)
 */
async function compareForwardCurves(pairKey, date1Str, date2Str, options = {}) {
  const curve1 = await getForwardLadder(pairKey, date1Str, options);
  const curve2 = await getForwardLadder(pairKey, date2Str, options);

  const pair = PAIRS[pairKey] || PAIRS.EURUSD;

  const comparisons = curve1.ladder.map((row1, idx) => {
    const row2 = curve2.ladder[idx];
    const diffOutright = row2.outrightForward.mid - row1.outrightForward.mid;
    const diffPoints = row2.swapPoints.mid - row1.swapPoints.mid;
    const diffRateDiff = row2.rateDifferential - row1.rateDifferential;

    return {
      tenor: row1.tenor,
      days: row1.days,
      date1: {
        date: date1Str,
        forward: row1.outrightForward.mid,
        points: row1.swapPoints.mid,
        baseRate: row1.baseRate,
        quoteRate: row1.quoteRate,
        rateDiff: row1.rateDifferential
      },
      date2: {
        date: date2Str,
        forward: row2.outrightForward.mid,
        points: row2.swapPoints.mid,
        baseRate: row2.baseRate,
        quoteRate: row2.quoteRate,
        rateDiff: row2.rateDifferential
      },
      delta: {
        outright: parseFloat(diffOutright.toFixed(pair.quoteDecimals)),
        pointsPips: parseFloat(diffPoints.toFixed(pair.pipDecimals)),
        rateDiffBps: Math.round(diffRateDiff * 100)
      }
    };
  });

  return {
    pair: pair.symbol,
    date1: date1Str,
    date2: date2Str,
    spot1: curve1.spot.mid,
    spot2: curve2.spot.mid,
    spotDelta: parseFloat((curve2.spot.mid - curve1.spot.mid).toFixed(pair.quoteDecimals)),
    spotDeltaPct: parseFloat((((curve2.spot.mid - curve1.spot.mid) / curve1.spot.mid) * 100).toFixed(2)),
    comparisons
  };
}

/**
 * Historical time-series of a specific tenor forward rate vs spot.
 */
async function getTenorHistory(pairKey, tenor = '3M', startDateStr, endDateStr, stepDays = 7) {
  const pair = PAIRS[pairKey] || PAIRS.EURUSD;
  const start = new Date(startDateStr);
  const end = new Date(endDateStr);

  const series = [];
  let current = new Date(start);

  while (current <= end) {
    const curStr = formatDateISO(current);
    try {
      const ladder = await getForwardLadder(pairKey, curStr);
      const row = ladder.ladder.find(r => r.tenor === tenor) || ladder.ladder.find(r => r.tenor === '3M');

      series.push({
        date: curStr,
        spot: ladder.spot.mid,
        forward: row ? row.outrightForward.mid : ladder.spot.mid,
        points: row ? row.swapPoints.mid : 0,
        baseRate: row ? row.baseRate : 0,
        quoteRate: row ? row.quoteRate : 0,
        rateDiff: row ? row.rateDifferential : 0
      });
    } catch (e) {
      // skip errors on individual dates
    }

    current.setUTCDate(current.getUTCDate() + stepDays);
  }

  return {
    pair: pair.symbol,
    tenor,
    startDate: startDateStr,
    endDate: endDateStr,
    dataPoints: series.length,
    series
  };
}

/**
 * Window Forward Pricing (Forward à Fenêtre / Flexible Forward)
 * Prices an American-style delivery forward executable anytime between windowStart and windowEnd.
 * Applies the conservative interbank boundary principle (worst-case carry for client).
 */
async function calculateWindowForward(pairKey, tradeDateStr, windowStartStr, windowEndStr, direction = 'BUY_LHS', options = {}) {
  const pair = PAIRS[pairKey] || PAIRS.EURUSD;
  const applyXccy = options.applyXccy !== false;
  const notional = parseFloat(options.notional) || 1000000;
  const customSpot = options.spot != null && parseFloat(options.spot) > 0 ? parseFloat(options.spot) : null;

  // 1. Calculate pricing at Window Start & Window End
  const subOpts = {
    applyXccy,
    spot: customSpot,
    spreadPips: options.spreadPips,
    baseRate: options.baseRate,
    quoteRate: options.quoteRate,
    tradeTime: options.tradeTime,
    timeZone: options.timeZone
  };
  const startFwd = await calculateBrokenDateForward(pairKey, tradeDateStr, windowStartStr, subOpts);
  const endFwd = await calculateBrokenDateForward(pairKey, tradeDateStr, windowEndStr, subOpts);

  const isUpwardSloping = endFwd.outrightForward >= startFwd.outrightForward;

  let windowRate;
  let worstCaseDate;
  let worstCaseDays;
  let windowPoints;
  let windowBid;
  let windowAsk;
  let windowPointsBid;
  let windowPointsAsk;

  // Nomenclature:
  // LHS (Left-Hand Side / BID) = Client SELLS base currency / BUYS quote currency
  // RHS (Right-Hand Side / ASK) = Client BUYS base currency / SELLS quote currency
  const isLHS = (direction === 'LHS' || direction === 'SELL_LHS' || direction === 'SELL_BASE' || direction === 'SELL');

  if (!isUpwardSloping) {
    // REGIME: DEPORT (Downward Sloping, F_end < F_start)
    // "quand on est en déport la date de fin modifie le taux à la baisse"
    worstCaseDate = windowEndStr;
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
      worstCaseDate = windowStartStr;
      worstCaseDays = startFwd.days;
      windowRate = startFwd.forwardBid;
      windowPoints = (startFwd.forwardBid - startFwd.spotBid) / pair.pipSize;
    } else {
      worstCaseDate = windowEndStr;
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

  // 2. Generate intermediate pillar points across the window
  const windowSchedule = [];
  const startDate = new Date(windowStartStr);
  const endDate = new Date(windowEndStr);
  const stepDays = Math.max(1, Math.floor((endDate - startDate) / (1000 * 86400 * 5)));

  let current = new Date(startDate);
  while (current <= endDate) {
    const cStr = formatDateISO(current);
    const subFwd = await calculateBrokenDateForward(pairKey, tradeDateStr, cStr, subOpts);
    windowSchedule.push({
      date: cStr,
      days: subFwd.days,
      forwardBid: subFwd.forwardBid,
      forwardAsk: subFwd.forwardAsk,
      outrightForward: subFwd.outrightForward,
      swapPoints: subFwd.swapPoints,
      pointsBid: subFwd.pointsBid,
      pointsAsk: subFwd.pointsAsk
    });
    current.setUTCDate(current.getUTCDate() + stepDays);
  }
  if (windowSchedule[windowSchedule.length - 1].date !== windowEndStr) {
    windowSchedule.push({
      date: windowEndStr,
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
    tradeDate: tradeDateStr,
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
    windowStart: windowStartStr,
    windowEnd: windowEndStr,
    windowDurationDays: endFwd.days - startFwd.days,
    windowBid: parseFloat(windowBid.toFixed(pair.quoteDecimals)),
    windowAsk: parseFloat(windowAsk.toFixed(pair.quoteDecimals)),
    windowPointsBid: parseFloat(windowPointsBid.toFixed(pair.pipDecimals)),
    windowPointsAsk: parseFloat(windowPointsAsk.toFixed(pair.pipDecimals)),
    windowRate: parseFloat(windowRate.toFixed(pair.quoteDecimals)),
    windowPoints: parseFloat(windowPoints.toFixed(pair.pipDecimals)),
    worstCaseDate,
    worstCaseDays,
    curveStructure: isUpwardSloping ? 'PREMIUM (Upward Sloping)' : 'DISCOUNT (Downward Sloping)',
    startDatePricing: {
      date: windowStartStr,
      days: startFwd.days,
      bid: startFwd.forwardBid,
      ask: startFwd.forwardAsk,
      mid: startFwd.outrightForward,
      pointsBid: startFwd.pointsBid,
      pointsAsk: startFwd.pointsAsk,
      pointsMid: startFwd.swapPoints
    },
    endDatePricing: {
      date: windowEndStr,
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
      currency: pair.rhs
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

module.exports = {
  calculateOutrightForward,
  getForwardLadder,
  calculateBrokenDateForward,
  compareForwardCurves,
  getTenorHistory,
  calculateWindowForward
};

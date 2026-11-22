// tests/verify_pricing_engine.js
// Independent unit verification for Gold Price Platform mathematical engines

const TROY_OUNCE_IN_GRAMS = 31.1034768;
const USD_SAR_RATE = 3.75;
const ZAKAT_NISAB_PURE_GOLD_GRAMS = 85.0;
const ZAKAT_RATE = 0.025; // 2.5% (ربع العشر)

/**
 * 1. Raw 24K Gold Price per Gram
 */
function calculate24kPrice(spotPriceUSD, exchangeRate = USD_SAR_RATE) {
  if (spotPriceUSD <= 0 || exchangeRate <= 0) {
    throw new Error("Invalid price or exchange rate");
  }
  return (spotPriceUSD * exchangeRate) / TROY_OUNCE_IN_GRAMS;
}

/**
 * 2. Carat Price per Gram
 */
function calculateCaratPrice(price24k, carat) {
  if (price24k <= 0 || carat <= 0 || carat > 24) {
    throw new Error("Invalid carat parameters");
  }
  return price24k * (carat / 24);
}

/**
 * 3. Total Jewellery Purchase Price
 * Raw Gold + Making Charge (المصنعية) + VAT (ضريبة القيمة المضافة)
 */
function calculateJewelleryPrice(weightGrams, caratPrice, makingChargePerGram, isInvestmentBullion = false) {
  const rawGoldValue = weightGrams * caratPrice;
  const totalMakingCharge = weightGrams * makingChargePerGram;
  const subtotal = rawGoldValue + totalMakingCharge;
  
  // ZATCA VAT Rule:
  // Bullion >= 99% purity (24K) is 0% VAT.
  // Jewellery and lower carats (<99%) is 15% VAT on the total invoice.
  const vatRate = isInvestmentBullion ? 0.0 : 0.15;
  const vatAmount = subtotal * vatRate;
  const total = subtotal + vatAmount;

  return {
    rawGoldValue: Number(rawGoldValue.toFixed(2)),
    totalMakingCharge: Number(totalMakingCharge.toFixed(2)),
    vatRate: vatRate * 100,
    vatAmount: Number(vatAmount.toFixed(2)),
    total: Number(total.toFixed(2)),
    pricePerGramTotal: Number((total / weightGrams).toFixed(2))
  };
}

/**
 * 4. Zakat Calculator
 */
function calculateGoldZakat(items, goldUsageType = 'SAVINGS_INVESTMENT') {
  // items: array of { weightGrams, carat }
  // goldUsageType: 'SAVINGS_INVESTMENT' or 'PERSONAL_ADORNMENT_JUMHUR'
  
  let totalPureGoldGrams = 0;
  let totalGrossWeight = 0;

  for (const item of items) {
    totalGrossWeight += item.weightGrams;
    totalPureGoldGrams += item.weightGrams * (item.carat / 24);
  }

  const reachedNisab = totalPureGoldGrams >= ZAKAT_NISAB_PURE_GOLD_GRAMS;
  
  let zakatDueGrams24k = 0;
  if (reachedNisab && goldUsageType === 'SAVINGS_INVESTMENT') {
    zakatDueGrams24k = totalPureGoldGrams * ZAKAT_RATE;
  }

  return {
    totalGrossWeight: Number(totalGrossWeight.toFixed(3)),
    totalPureGoldGrams: Number(totalPureGoldGrams.toFixed(3)),
    nisabThresholdPureGold: ZAKAT_NISAB_PURE_GOLD_GRAMS,
    reachedNisab,
    goldUsageType,
    zakatDueGrams24k: Number(zakatDueGrams24k.toFixed(3)),
    // Calculate cash value given current 24k price:
    calculateCashDue: (price24k) => Number((zakatDueGrams24k * price24k).toFixed(2))
  };
}

/**
 * 5. Anomaly Detection Checker
 */
function checkPriceAnomaly(currentPriceUSD, previousPriceUSD, timeDiffSeconds) {
  if (!previousPriceUSD || previousPriceUSD <= 0) return { isAnomaly: false };
  const diffPercent = Math.abs((currentPriceUSD - previousPriceUSD) / previousPriceUSD) * 100;
  // If price jumps > 4% within 60 seconds -> flag anomaly
  if (timeDiffSeconds <= 60 && diffPercent > 4.0) {
    return {
      isAnomaly: true,
      diffPercent: Number(diffPercent.toFixed(2)),
      reason: `Unusual volatility spike: ${diffPercent.toFixed(2)}% in ${timeDiffSeconds}s`
    };
  }
  return { isAnomaly: false, diffPercent: Number(diffPercent.toFixed(2)) };
}

// ----------------------------------------------------
// RUN TEST CASES
// ----------------------------------------------------
console.log("=== RUNNING GOLD ENGINE VERIFICATION TESTS ===\n");

// Test Case 1: Spot Price = $2,700 USD/oz
const spotUSD = 2700.0;
const p24 = calculate24kPrice(spotUSD);
const p22 = calculateCaratPrice(p24, 22);
const p21 = calculateCaratPrice(p24, 21);
const p18 = calculateCaratPrice(p24, 18);
const p14 = calculateCaratPrice(p24, 14);

console.log(`[TEST 1] Pricing for Spot = $${spotUSD}/oz:`);
console.log(`- 24K: ${p24.toFixed(2)} SAR/g (Expected ~325.53)`);
console.log(`- 22K: ${p22.toFixed(2)} SAR/g (Expected ~298.40)`);
console.log(`- 21K: ${p21.toFixed(2)} SAR/g (Expected ~284.84)`);
console.log(`- 18K: ${p18.toFixed(2)} SAR/g (Expected ~244.14)`);
console.log(`- 14K: ${p14.toFixed(2)} SAR/g (Expected ~189.89)`);

// Test Case 2: Jewellery purchase (21k, 10g, making charge = 30 SAR/g)
const jewelleryOrder = calculateJewelleryPrice(10, p21, 30, false);
console.log(`\n[TEST 2] Jewellery Purchase (10g of 21K + 30 SAR making):`);
console.log(`- Raw Gold: ${jewelleryOrder.rawGoldValue} SAR`);
console.log(`- Total Making: ${jewelleryOrder.totalMakingCharge} SAR`);
console.log(`- VAT (15%): ${jewelleryOrder.vatAmount} SAR`);
console.log(`- Total Payable: ${jewelleryOrder.total} SAR`);
console.log(`- Total per Gram: ${jewelleryOrder.pricePerGramTotal} SAR/g`);

// Test Case 3: Bullion purchase (24k, 100g, making charge = 2 SAR/g, 0% VAT)
const bullionOrder = calculateJewelleryPrice(100, p24, 2, true);
console.log(`\n[TEST 3] Investment Bullion (100g of 24K, 0% VAT exempt):`);
console.log(`- Raw Gold: ${bullionOrder.rawGoldValue} SAR`);
console.log(`- Total Making: ${bullionOrder.totalMakingCharge} SAR`);
console.log(`- VAT (0%): ${bullionOrder.vatAmount} SAR`);
console.log(`- Total Payable: ${bullionOrder.total} SAR`);

// Test Case 4: Zakat calculation:
// Case 4a: User has 85g of 21K gold (pure gold = 74.375g -> Below Nisab)
const zakat4a = calculateGoldZakat([{ weightGrams: 85, carat: 21 }]);
console.log(`\n[TEST 4a] Zakat for 85g of 21K Gold:`);
console.log(`- Pure Gold: ${zakat4a.totalPureGoldGrams}g`);
console.log(`- Reached Nisab (85g Pure)? ${zakat4a.reachedNisab ? 'YES' : 'NO'}`);
console.log(`- Zakat Due: ${zakat4a.zakatDueGrams24k}g`);

// Case 4b: User has 100g of 21K gold (pure gold = 87.5g -> Above Nisab)
const zakat4b = calculateGoldZakat([{ weightGrams: 100, carat: 21 }]);
console.log(`\n[TEST 4b] Zakat for 100g of 21K Gold:`);
console.log(`- Pure Gold: ${zakat4b.totalPureGoldGrams}g`);
console.log(`- Reached Nisab (85g Pure)? ${zakat4b.reachedNisab ? 'YES' : 'NO'}`);
console.log(`- Zakat Due: ${zakat4b.zakatDueGrams24k}g (pure gold)`);
console.log(`- Cash Value Due @ 24k price (${p24.toFixed(2)} SAR): ${zakat4b.calculateCashDue(p24)} SAR`);

// Test Case 5: Anomaly Detection
console.log(`\n[TEST 5] Anomaly Detection:`);
const normalChange = checkPriceAnomaly(2710, 2700, 30);
console.log(`- Normal Change ($2700 -> $2710 in 30s): Anomaly=${normalChange.isAnomaly} (${normalChange.diffPercent}%)`);
const spikeChange = checkPriceAnomaly(2850, 2700, 30);
console.log(`- Spike Change ($2700 -> $2850 in 30s): Anomaly=${spikeChange.isAnomaly} (${spikeChange.diffPercent}%) Reason: ${spikeChange.reason}`);

console.log("\n=== ALL UNIT VERIFICATION TESTS EXECUTED SUCCESSFULLY ===");

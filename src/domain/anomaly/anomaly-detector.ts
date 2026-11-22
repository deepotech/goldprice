/**
 * Anomaly Detection Service (Task 5)
 * Multi-stage verification engine to distinguish legitimate market volatility
 * from single-provider feed anomalies without unconditional silent rejections.
 *
 * Rules:
 * - <= 3.5% volatility: Normal market fluctuation -> ACCEPT
 * - > 3.5% volatility + secondary provider confirms (diff <= 0.8%): Legitimate shock -> ACCEPT_VERIFIED
 * - > 3.5% volatility + secondary provider disagrees (diff > 0.8%): Corrupted tick -> REJECT_SUSPICIOUS
 * - > 3.5% volatility + NO secondary provider: High volatility unverified -> FLAG_FOR_VERIFICATION
 * - Original payload and timestamps always preserved for auditability.
 */

import { roundHalfUp } from '@/domain/pricing/decimal';

export type AnomalyAction =
  | 'ACCEPT'
  | 'ACCEPT_VERIFIED'
  | 'FLAG_FOR_VERIFICATION'
  | 'REJECT_SUSPICIOUS';

export type AnomalyStatus =
  | 'NORMAL_ACCEPTED'
  | 'FIRST_TICK_ACCEPTED'
  | 'LEGITIMATE_MARKET_SHOCK'
  | 'REQUIRING_VERIFICATION'
  | 'ANOMALY_DISCORDANCE';

export interface AnomalyEvaluationParams {
  candidatePriceUSD: number;
  candidateTimestamp: string;
  providerName: string;
  rawPayload?: unknown;
  previousPriceUSD?: number;
  previousTimestamp?: string;
  secondaryPriceUSD?: number;
  secondaryProviderName?: string;
  maxNormalVolatilityPercent?: number; // default: 3.5%
  maxSecondaryDiscordancePercent?: number; // default: 0.8%
}

export interface AnomalyReport {
  status: AnomalyStatus;
  action: AnomalyAction;
  isAnomaly: boolean;
  changePercent: number;
  candidatePriceUSD: number;
  previousPriceUSD?: number;
  secondaryPriceUSD?: number;
  secondaryDiffPercent?: number;
  providerName: string;
  candidateTimestamp: string;
  evaluatedAt: string;
  reasonAr: string;
  rawPayload?: unknown;
}

export class AnomalyDetector {
  private auditLog: AnomalyReport[] = [];

  /**
   * Evaluates a candidate price tick against historical and multi-provider baselines.
   */
  evaluateTick(params: AnomalyEvaluationParams): AnomalyReport {
    const evaluatedAt = new Date().toISOString();
    const maxNormalVol = params.maxNormalVolatilityPercent ?? 3.5;
    const maxSecondaryDisc = params.maxSecondaryDiscordancePercent ?? 0.8;

    // First tick baseline
    if (!params.previousPriceUSD || params.previousPriceUSD <= 0) {
      const report: AnomalyReport = {
        status: 'FIRST_TICK_ACCEPTED',
        action: 'ACCEPT',
        isAnomaly: false,
        changePercent: 0,
        candidatePriceUSD: params.candidatePriceUSD,
        providerName: params.providerName,
        candidateTimestamp: params.candidateTimestamp,
        evaluatedAt,
        reasonAr: 'تم قبول السعر كنقطة أساس أولى للمنظومة.',
        rawPayload: params.rawPayload,
      };
      return report;
    }

    const priceDiff = params.candidatePriceUSD - params.previousPriceUSD;
    const changePercent = roundHalfUp((priceDiff / params.previousPriceUSD) * 100, 3);
    const absChange = Math.abs(changePercent);

    // 1. Normal Movement (within 3.5%)
    if (absChange <= maxNormalVol) {
      return {
        status: 'NORMAL_ACCEPTED',
        action: 'ACCEPT',
        isAnomaly: false,
        changePercent,
        candidatePriceUSD: params.candidatePriceUSD,
        previousPriceUSD: params.previousPriceUSD,
        providerName: params.providerName,
        candidateTimestamp: params.candidateTimestamp,
        evaluatedAt,
        reasonAr: `حركة سعرية طبيعية ضمن النطاق المعتاد (${changePercent}%).`,
        rawPayload: params.rawPayload,
      };
    }

    // 2. High Volatility Spike (> 3.5%)
    // Check if secondary independent provider is available
    if (params.secondaryPriceUSD && params.secondaryPriceUSD > 0) {
      const secondaryDiff = Math.abs(params.candidatePriceUSD - params.secondaryPriceUSD);
      const secondaryDiffPercent = roundHalfUp(
        (secondaryDiff / params.candidatePriceUSD) * 100,
        3
      );

      if (secondaryDiffPercent <= maxSecondaryDisc) {
        // Both providers confirm the spike -> Legitimate Market Shock
        const report: AnomalyReport = {
          status: 'LEGITIMATE_MARKET_SHOCK',
          action: 'ACCEPT_VERIFIED',
          isAnomaly: true,
          changePercent,
          candidatePriceUSD: params.candidatePriceUSD,
          previousPriceUSD: params.previousPriceUSD,
          secondaryPriceUSD: params.secondaryPriceUSD,
          secondaryDiffPercent,
          providerName: params.providerName,
          candidateTimestamp: params.candidateTimestamp,
          evaluatedAt,
          reasonAr: `قفزة سعرية كبيرة مؤكدة (${changePercent}%) متطابقة مع المزود الثانوي (${secondaryDiffPercent}% فارق). صدمة سوقية معتمدة.`,
          rawPayload: params.rawPayload,
        };
        this.auditLog.push(report);
        return report;
      }

      // Secondary provider disagrees -> Corrupted or abnormal tick
      const report: AnomalyReport = {
        status: 'ANOMALY_DISCORDANCE',
        action: 'REJECT_SUSPICIOUS',
        isAnomaly: true,
        changePercent,
        candidatePriceUSD: params.candidatePriceUSD,
        previousPriceUSD: params.previousPriceUSD,
        secondaryPriceUSD: params.secondaryPriceUSD,
        secondaryDiffPercent,
        providerName: params.providerName,
        candidateTimestamp: params.candidateTimestamp,
        evaluatedAt,
        reasonAr: `شذوذ سعري غير معتمد: تغير بنسبة ${changePercent}% مع تعارض واضح مع المزود الثانوي (فارق ${secondaryDiffPercent}%).`,
        rawPayload: params.rawPayload,
      };
      this.auditLog.push(report);
      return report;
    }

    // 3. High Volatility without secondary provider -> Flag for verification
    const report: AnomalyReport = {
      status: 'REQUIRING_VERIFICATION',
      action: 'FLAG_FOR_VERIFICATION',
      isAnomaly: true,
      changePercent,
      candidatePriceUSD: params.candidatePriceUSD,
      previousPriceUSD: params.previousPriceUSD,
      providerName: params.providerName,
      candidateTimestamp: params.candidateTimestamp,
      evaluatedAt,
      reasonAr: `تغير سعري حاد بنسبة ${changePercent}% في غياب مزود ثانوي مستقل للتأكيد. تم وسم السعر كقيد التحقق.`,
      rawPayload: params.rawPayload,
    };
    this.auditLog.push(report);
    return report;
  }

  /**
   * Retrieves the full anomaly audit log for inspection.
   */
  getAuditLog(): readonly AnomalyReport[] {
    return this.auditLog;
  }

  /**
   * Clears the audit log (useful for testing).
   */
  clearAuditLog(): void {
    this.auditLog = [];
  }
}

export const defaultAnomalyDetector = new AnomalyDetector();

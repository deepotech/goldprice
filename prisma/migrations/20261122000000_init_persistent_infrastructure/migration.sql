-- ==============================================================================
-- Initial Migration: 20261122000000_init_persistent_infrastructure
-- Platform: PostgreSQL 16+
-- Schema: Gold Price Platform - Phase 3 Persistent Data Infrastructure
-- ==============================================================================

-- CreateTable: price_snapshots
CREATE TABLE "price_snapshots" (
    "id" TEXT NOT NULL,
    "market" VARCHAR(10) NOT NULL,
    "currency" VARCHAR(10) NOT NULL,
    "spotPriceUSD" DECIMAL(12,4) NOT NULL,
    "usdToCurrencyRate" DECIMAL(14,6) NOT NULL,
    "price24K" DECIMAL(12,4) NOT NULL,
    "price22K" DECIMAL(12,4) NOT NULL,
    "price21K" DECIMAL(12,4) NOT NULL,
    "price18K" DECIMAL(12,4) NOT NULL,
    "price14K" DECIMAL(12,4) NOT NULL,
    "priceOunceLocal" DECIMAL(14,4) NOT NULL,
    "sourceProvider" VARCHAR(50) NOT NULL,
    "sourceTimestamp" TIMESTAMP(3) NOT NULL,
    "retrievedAt" TIMESTAMP(3) NOT NULL,
    "validatedAt" TIMESTAMP(3) NOT NULL,
    "dataStatus" VARCHAR(30) NOT NULL,
    "environment" VARCHAR(20) NOT NULL,
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "validationMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable: historical_prices
CREATE TABLE "historical_prices" (
    "id" TEXT NOT NULL,
    "market" VARCHAR(10) NOT NULL,
    "carat" INTEGER NOT NULL,
    "pricePerGram" DECIMAL(12,4) NOT NULL,
    "currency" VARCHAR(10) NOT NULL,
    "spotPriceUSD" DECIMAL(12,4) NOT NULL,
    "exchangeRateToUSD" DECIMAL(14,6) NOT NULL,
    "sourceProvider" VARCHAR(50) NOT NULL,
    "sourceTimestamp" TIMESTAMP(3) NOT NULL,
    "retrievedAt" TIMESTAMP(3) NOT NULL,
    "validationStatus" VARCHAR(30) NOT NULL,
    "environment" VARCHAR(20) NOT NULL,
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historical_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable: provider_health
CREATE TABLE "provider_health" (
    "id" TEXT NOT NULL,
    "provider" VARCHAR(50) NOT NULL,
    "status" VARCHAR(30) NOT NULL,
    "isConfigured" BOOLEAN NOT NULL DEFAULT false,
    "isAvailable" BOOLEAN NOT NULL DEFAULT false,
    "lastSuccessfulRequestAt" TIMESTAMP(3),
    "lastFailedRequestAt" TIMESTAMP(3),
    "consecutiveFailures" INTEGER NOT NULL DEFAULT 0,
    "lastErrorCode" VARCHAR(50),
    "lastLatencyMs" INTEGER,
    "environment" VARCHAR(20) NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "provider_health_pkey" PRIMARY KEY ("id")
);

-- CreateTable: anomaly_events
CREATE TABLE "anomaly_events" (
    "id" TEXT NOT NULL,
    "provider" VARCHAR(50) NOT NULL,
    "eventType" VARCHAR(40) NOT NULL,
    "severity" VARCHAR(20) NOT NULL,
    "action" VARCHAR(30) NOT NULL,
    "originalPriceUSD" DECIMAL(12,4) NOT NULL,
    "referencePriceUSD" DECIMAL(12,4),
    "secondaryPriceUSD" DECIMAL(12,4),
    "changePercent" DECIMAL(8,4) NOT NULL,
    "secondaryDiffPercent" DECIMAL(8,4),
    "sourceTimestamp" TIMESTAMP(3) NOT NULL,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verificationStatus" VARCHAR(40) NOT NULL,
    "reasonAr" TEXT NOT NULL,
    "environment" VARCHAR(20) NOT NULL,
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "anomaly_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable: ingestion_batches
CREATE TABLE "ingestion_batches" (
    "id" TEXT NOT NULL,
    "batchId" VARCHAR(100) NOT NULL,
    "provider" VARCHAR(50) NOT NULL,
    "market" VARCHAR(10) NOT NULL,
    "sourceTimestamp" TIMESTAMP(3),
    "retrievedAt" TIMESTAMP(3) NOT NULL,
    "environment" VARCHAR(20) NOT NULL,
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "status" VARCHAR(30) NOT NULL,
    "recordCount" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ingestion_batches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "price_snapshots_market_environment_sourceTimestamp_idx" ON "price_snapshots"("market", "environment", "sourceTimestamp" DESC);

-- CreateIndex
CREATE INDEX "price_snapshots_environment_isSimulated_sourceTimestamp_idx" ON "price_snapshots"("environment", "isSimulated", "sourceTimestamp" DESC);

-- CreateIndex
CREATE INDEX "historical_prices_market_carat_environment_sourceTimestamp_idx" ON "historical_prices"("market", "carat", "environment", "sourceTimestamp" DESC);

-- CreateIndex
CREATE INDEX "historical_prices_environment_isSimulated_sourceTimestamp_idx" ON "historical_prices"("environment", "isSimulated", "sourceTimestamp" DESC);

-- CreateIndex
CREATE INDEX "historical_prices_sourceTimestamp_idx" ON "historical_prices"("sourceTimestamp" DESC);

-- CreateIndex: Defensible unique observation constraint
CREATE UNIQUE INDEX "historical_prices_market_carat_sourceProvider_sourceTimesta_key" ON "historical_prices"("market", "carat", "sourceProvider", "sourceTimestamp", "environment", "isSimulated");

-- CreateIndex
CREATE INDEX "provider_health_provider_checkedAt_idx" ON "provider_health"("provider", "checkedAt" DESC);

-- CreateIndex: Provider and environment unique constraint
CREATE UNIQUE INDEX "provider_health_provider_environment_key" ON "provider_health"("provider", "environment");

-- CreateIndex
CREATE INDEX "anomaly_events_provider_environment_detectedAt_idx" ON "anomaly_events"("provider", "environment", "detectedAt" DESC);

-- CreateIndex
CREATE INDEX "anomaly_events_verificationStatus_environment_idx" ON "anomaly_events"("verificationStatus", "environment");

-- CreateIndex
CREATE INDEX "anomaly_events_severity_detectedAt_idx" ON "anomaly_events"("severity", "detectedAt" DESC);

-- CreateIndex: Ingestion batch uniqueness
CREATE UNIQUE INDEX "ingestion_batches_batchId_key" ON "ingestion_batches"("batchId");

-- CreateIndex
CREATE INDEX "ingestion_batches_provider_environment_retrievedAt_idx" ON "ingestion_batches"("provider", "environment", "retrievedAt" DESC);

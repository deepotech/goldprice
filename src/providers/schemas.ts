/**
 * Provider Response Zod Schemas
 * Validates upstream external responses strictly before data ingestion.
 */

import { z } from 'zod';

/**
 * GoldAPI.io Payload Validation Schema
 */
export const goldApiResponseSchema = z.object({
  timestamp: z.number().int().positive({ message: 'Timestamp must be a positive integer Unix epoch' }),
  metal: z.string().min(1),
  currency: z.string().min(1),
  price: z.number().positive({ message: 'Spot price must be a positive number' }).finite(),
  exchange: z.string().optional(),
  symbol: z.string().optional(),
  prev_close_price: z.number().optional(),
  open_price: z.number().optional(),
  low_price: z.number().optional(),
  high_price: z.number().optional(),
  open_time: z.number().optional(),
  ch: z.number().optional(),
  chp: z.number().optional(),
  ask: z.number().positive().finite().optional(),
  bid: z.number().positive().finite().optional(),
  price_gram_24k: z.number().positive().finite().optional(),
  price_gram_22k: z.number().positive().finite().optional(),
  price_gram_21k: z.number().positive().finite().optional(),
  price_gram_20k: z.number().positive().finite().optional(),
  price_gram_18k: z.number().positive().finite().optional(),
  price_gram_14k: z.number().positive().finite().optional(),
  price_gram_10k: z.number().positive().finite().optional(),
});

export type GoldApiResponse = z.infer<typeof goldApiResponseSchema>;

/**
 * Metals-API Payload Validation Schema
 */
export const metalsApiResponseSchema = z.object({
  success: z.boolean(),
  timestamp: z.number().int().positive({ message: 'Timestamp must be a positive integer Unix epoch' }),
  date: z.string().optional(),
  base: z.string().optional(),
  rates: z.record(z.string(), z.number().positive().finite()),
  unit: z.string().optional(),
  error: z
    .object({
      code: z.number().optional(),
      type: z.string().optional(),
      info: z.string().optional(),
    })
    .optional(),
});

export type MetalsApiResponse = z.infer<typeof metalsApiResponseSchema>;

/**
 * gold-api.com Payload Validation Schema (GET https://api.gold-api.com/price/XAU)
 * Distinct from goldapi.io.
 */
export const goldApiComResponseSchema = z.object({
  symbol: z.string().min(1, { message: 'Symbol is required' }),
  currency: z.string().min(1, { message: 'Currency is required' }),
  price: z.number().positive({ message: 'Spot price must be a positive number' }).finite(),
  updatedAt: z.string().min(1, { message: 'updatedAt timestamp is required' }),
  name: z.string().optional(),
  currencySymbol: z.string().optional(),
  exchangeRate: z.number().positive().finite().optional(),
});

export type GoldApiComResponse = z.infer<typeof goldApiComResponseSchema>;

/**
 * ExchangeRate-API Open Access Payload Validation Schema
 * Endpoint: https://open.er-api.com/v6/latest/USD
 */
export const exchangeRateApiOpenResponseSchema = z.object({
  result: z.literal('success'),
  provider: z.string().optional(),
  documentation: z.string().optional(),
  terms_of_use: z.string().optional(),
  time_last_update_unix: z
    .number()
    .int({ message: 'time_last_update_unix must be an integer Unix epoch' })
    .positive({ message: 'time_last_update_unix must be positive' }),
  time_last_update_utc: z.string().min(1).optional(),
  time_next_update_unix: z.number().int().positive().optional(),
  time_next_update_utc: z.string().optional(),
  time_eol_unix: z.number().int().nonnegative().optional(),
  base_code: z.string().min(1, { message: 'base_code is required' }),
  rates: z.record(
    z.string().min(1),
    z.number().positive({ message: 'FX rate must be positive' }).finite({ message: 'FX rate must be finite' })
  ),
});

export type ExchangeRateApiOpenResponse = z.infer<typeof exchangeRateApiOpenResponseSchema>;

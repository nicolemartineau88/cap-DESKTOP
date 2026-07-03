/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface RawMarketData {
  price: number;
  change24h: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  marketCap?: number;
  circulatingSupply?: number;
  tradingPair: string;
  exchangeName: string;
  quoteCurrency: string;
  timestamp: string; // ISO string or epoch
  responseTime: number; // in ms
}

export class ResponseValidator {
  /**
   * Validates a market data object to ensure all required fields are present and valid.
   */
  static validate(data: any): RawMarketData {
    if (!data) {
      throw new Error('Response data is empty or null.');
    }

    const requiredFields = [
      'price',
      'change24h',
      'volume24h',
      'high24h',
      'low24h',
      'tradingPair',
      'exchangeName',
      'quoteCurrency',
      'timestamp',
      'responseTime'
    ];

    for (const field of requiredFields) {
      if (data[field] === undefined || data[field] === null) {
        throw new Error(`Validation failed: Missing required field "${field}".`);
      }
    }

    if (typeof data.price !== 'number' || isNaN(data.price) || data.price <= 0) {
      throw new Error(`Validation failed: Invalid price value "${data.price}".`);
    }

    if (typeof data.change24h !== 'number' || isNaN(data.change24h)) {
      throw new Error(`Validation failed: Invalid change24h value "${data.change24h}".`);
    }

    if (typeof data.volume24h !== 'number' || isNaN(data.volume24h) || data.volume24h < 0) {
      throw new Error(`Validation failed: Invalid volume24h value "${data.volume24h}".`);
    }

    // Verify freshness (older than 60 seconds is rejected)
    const dataTime = new Date(data.timestamp).getTime();
    const now = Date.now();
    const ageSeconds = (now - dataTime) / 1000;

    if (ageSeconds > 60) {
      throw new Error(`Market data is outdated. Age is ${ageSeconds.toFixed(1)}s (limit is 60s).`);
    }

    return {
      price: data.price,
      change24h: data.change24h,
      volume24h: data.volume24h,
      high24h: data.high24h,
      low24h: data.low24h,
      marketCap: typeof data.marketCap === 'number' && !isNaN(data.marketCap) ? data.marketCap : undefined,
      circulatingSupply: typeof data.circulatingSupply === 'number' && !isNaN(data.circulatingSupply) ? data.circulatingSupply : undefined,
      tradingPair: String(data.tradingPair),
      exchangeName: String(data.exchangeName),
      quoteCurrency: String(data.quoteCurrency),
      timestamp: data.timestamp,
      responseTime: Number(data.responseTime),
    };
  }
}

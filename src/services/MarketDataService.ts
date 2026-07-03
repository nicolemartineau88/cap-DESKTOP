/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import axios from 'axios';
import { ApiRepository, SettingsRepository } from '../database/repositories.ts';
import { LoggerService } from './logger.ts';
import { RateLimitMonitor } from './RateLimitMonitor.ts';
import { ResponseValidator, RawMarketData } from './ResponseValidator.ts';
import { ProviderHealthMonitor } from './ProviderHealthMonitor.ts';

export interface CoinMarketMetrics {
  symbol: string;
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
  timestamp: string;
  responseTime: number;
}

export class MarketDataService {
  private static cachedData: Record<string, CoinMarketMetrics> | null = null;
  private static cacheTimestamp: number = 0;
  private static activeProviderName: string = 'Binance';

  /**
   * Resets the price cache.
   */
  static clearCache(): void {
    this.cachedData = null;
    this.cacheTimestamp = 0;
  }

  /**
   * Gets the active provider name.
   */
  static getActiveProvider(): string {
    return this.activeProviderName;
  }

  /**
   * Retrieves the market metrics for all supported coins.
   * If forceFresh is false, can use cache (up to 30 seconds).
   */
  static async getPrices(forceFresh = false): Promise<Record<string, CoinMarketMetrics>> {
    const now = Date.now();
    
    // Enforce 30-second caching for dashboard/standard requests
    if (!forceFresh && this.cachedData && (now - this.cacheTimestamp) < 30000) {
      LoggerService.info('Returning cached market metrics (Dashboard standard 30s cache rules).', 'MarketDataService');
      return this.cachedData;
    }

    if (forceFresh) {
      LoggerService.info('Bypassing cache to retrieve completely fresh market metrics.', 'MarketDataService');
    }

    // Only use Binance as requested by the user
    const priority = ['Binance'];

    const providers = ApiRepository.getProviders(false);
    
    // Try each provider in priority order
    let lastError: Error | null = null;
    for (const providerName of priority) {
      const pConfig = providers.find((p) => p.name.toLowerCase() === providerName.toLowerCase());
      
      // Only use enabled providers
      if (!pConfig || !pConfig.enabled) {
        LoggerService.info(`Skipping provider ${providerName} - Not configured or disabled.`, 'MarketDataService');
        continue;
      }

      try {
        // Enforce rate limits check
        RateLimitMonitor.checkLimit(providerName);

        LoggerService.info(`Attempting market data retrieval from provider: ${providerName}...`, 'MarketDataService');
        this.activeProviderName = providerName;
        
        const startTime = Date.now();
        const rawResults = await this.fetchFromProvider(providerName, pConfig.apiKey, pConfig.apiSecret);
        const duration = Date.now() - startTime;

        // Validate and format results
        const validated: Record<string, CoinMarketMetrics> = {};
        for (const [sym, coinData] of Object.entries(rawResults)) {
          // Attach response time and timestamp for validation
          const fullRawData = {
            ...coinData,
            responseTime: duration,
            timestamp: new Date().toISOString()
          };

          const validatedItem = ResponseValidator.validate(fullRawData);
          validated[sym] = {
            symbol: sym,
            ...validatedItem
          };
        }

        // Update health metrics
        ProviderHealthMonitor.updateHealthMetrics(providerName, 'active', duration);
        LoggerService.success(`Market data successfully retrieved from ${providerName} in ${duration}ms.`, 'MarketDataService');

        // Cache results
        this.cachedData = validated;
        this.cacheTimestamp = Date.now();

        return validated;
      } catch (err: any) {
        lastError = err;
        LoggerService.error(`Failed to fetch from provider ${providerName}: ${err.message}`, 'MarketDataService');
        ProviderHealthMonitor.updateHealthMetrics(providerName, 'inactive', 0);
        // Fall back to next provider...
      }
    }

    // If all failed
    const errorMsg = lastError ? lastError.message : 'No market data provider configured or enabled.';
    LoggerService.error(`All market data providers failed. ${errorMsg}`, 'MarketDataService');
    throw new Error(`Failed to retrieve real cryptocurrency market data: ${errorMsg}`);
  }

  /**
   * Internal method to fetch from a specific provider.
   */
  private static async fetchFromProvider(
    provider: string,
    apiKey: string,
    apiSecret: string
  ): Promise<Record<string, any>> {
    const name = provider.toLowerCase();
    const symbols = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'ADA', 'TRX', 'AVAX', 'LINK'];

    if (name === 'binance') {
      // Binance public endpoint returns 24hr tickers for all pairs
      // We pass API Key in headers if present
      const headers: Record<string, string> = {};
      if (apiKey) {
        headers['X-MBX-APIKEY'] = apiKey;
      }

      const response = await axios.get('https://api.binance.com/api/v3/ticker/24hr', {
        headers,
        timeout: 8000
      });

      // Update rate limits from headers
      const weightHeader = response.headers['x-mbx-used-weight-1m'];
      if (weightHeader) {
        const used = parseInt(weightHeader, 10);
        const limit = 1200;
        RateLimitMonitor.updateLimit('Binance', limit - used, used, limit, null);
      }

      if (!Array.isArray(response.data)) {
        throw new Error('Invalid Binance response structure.');
      }

      const rawMap: Record<string, any> = {};
      for (const sym of symbols) {
        const ticker = response.data.find((t: any) => t.symbol === `${sym}USDT`);
        if (ticker) {
          rawMap[sym] = {
            price: parseFloat(ticker.lastPrice),
            change24h: parseFloat(ticker.priceChangePercent),
            volume24h: parseFloat(ticker.quoteVolume),
            high24h: parseFloat(ticker.highPrice),
            low24h: parseFloat(ticker.lowPrice),
            tradingPair: `${sym}/USDT`,
            exchangeName: 'Binance',
            quoteCurrency: 'USDT'
          };
        }
      }

      // Check if we captured key symbols
      if (Object.keys(rawMap).length === 0) {
        throw new Error('Binance response did not contain expected trading pairs.');
      }

      return rawMap;
    }

    throw new Error(`Unsupported market data provider: "${provider}"`);
  }
}

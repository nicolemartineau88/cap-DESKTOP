/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import axios from 'axios';
import { LoggerService } from './logger.ts';

export interface CryptoTickerData {
  symbol: string;
  price: number;
  change24h: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  tradingPair: string;
  exchangeName: string;
  quoteCurrency: string;
  timestamp: string;
}

export class CryptoApiService {
  private static readonly SUPPORTED_SYMBOLS = [
    'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'ADA', 'TRX', 'AVAX', 'LINK'
  ];

  /**
   * Fetches the 24-hour ticker statistics for a single symbol from Binance.
   * 
   * @param symbol The coin symbol (e.g., 'BTC', 'ETH')
   */
  static async getTicker(symbol: string): Promise<CryptoTickerData> {
    const symUpper = symbol.toUpperCase();
    const pair = `${symUpper}USDT`;

    LoggerService.info(`Fetching live ticker data for ${symUpper}...`, 'CryptoApiService');

    // 1. Try Binance Public Ticker API first
    try {
      const url = `https://api.binance.com/api/v3/ticker/24hr?symbol=${pair}`;
      const response = await axios.get(url, { timeout: 5000 });

      if (response.data && response.data.lastPrice) {
        const data = response.data;
        LoggerService.success(`Successfully fetched ${symUpper} ticker from Binance.`, 'CryptoApiService');
        return {
          symbol: symUpper,
          price: parseFloat(data.lastPrice),
          change24h: parseFloat(data.priceChangePercent),
          volume24h: parseFloat(data.quoteVolume),
          high24h: parseFloat(data.highPrice),
          low24h: parseFloat(data.lowPrice),
          tradingPair: `${symUpper}/USDT`,
          exchangeName: 'Binance',
          quoteCurrency: 'USDT',
          timestamp: new Date().toISOString()
        };
      }
    } catch (error: any) {
      LoggerService.error(`Binance ticker fetch failed for ${symUpper}: ${error.message}`, 'CryptoApiService');
    }

    throw new Error(`Failed to retrieve real-time market data for ${symUpper} from Binance API.`);
  }

  /**
   * Fetches real-time market tickers for all supported symbols in a single request,
   * using the Binance API.
   */
  static async getAllTickers(): Promise<Record<string, CryptoTickerData>> {
    LoggerService.info('Fetching live tickers for all supported assets...', 'CryptoApiService');

    // 1. Try Binance Public 24hr ticker API first
    try {
      const url = 'https://api.binance.com/api/v3/ticker/24hr';
      const response = await axios.get(url, { timeout: 6000 });

      if (Array.isArray(response.data)) {
        const results: Record<string, CryptoTickerData> = {};
        const timestamp = new Date().toISOString();

        for (const sym of this.SUPPORTED_SYMBOLS) {
          const ticker = response.data.find((t: any) => t.symbol === `${sym}USDT`);
          if (ticker) {
            results[sym] = {
              symbol: sym,
              price: parseFloat(ticker.lastPrice),
              change24h: parseFloat(ticker.priceChangePercent),
              volume24h: parseFloat(ticker.quoteVolume),
              high24h: parseFloat(ticker.highPrice),
              low24h: parseFloat(ticker.lowPrice),
              tradingPair: `${sym}/USDT`,
              exchangeName: 'Binance',
              quoteCurrency: 'USDT',
              timestamp
            };
          }
        }

        if (Object.keys(results).length > 0) {
          LoggerService.success(`Successfully loaded ${Object.keys(results).length} live tickers from Binance.`, 'CryptoApiService');
          return results;
        }
      }
    } catch (error: any) {
      LoggerService.error(`Binance bulk ticker fetch failed: ${error.message}`, 'CryptoApiService');
    }

    throw new Error('Binance real-time market ticker provider failed to respond.');
  }
}

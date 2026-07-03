/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import axios from 'axios';
import { LoggerService } from './logger.ts';

export interface TechnicalAnalysisData {
  sma20: number;
  rsi14: number;
  supportLevel: number;
  resistanceLevel: number;
  trend: 'Bullish' | 'Bearish' | 'Neutral';
  rsiStatus: 'Oversold' | 'Overbought' | 'Neutral';
  recentHigh: number;
  recentLow: number;
  calculatedFromRealData: boolean;
}

export class TechnicalIndicatorsService {
  /**
   * Fetches real historical candlestick data and calculates indicators for a coin symbol
   */
  static async getIndicators(symbol: string, currentPrice: number): Promise<TechnicalAnalysisData> {
    try {
      LoggerService.info(`Fetching daily candlestick history for technical indicators of ${symbol}...`, 'TechnicalIndicatorsService');
      
      const klines = await this.fetchKlines(symbol);
      if (klines && klines.length >= 20) {
        return this.calculateMetrics(klines, currentPrice);
      }
      
      LoggerService.warning(`Insufficient historical candles for ${symbol}. Using mathematical fallback model.`, 'TechnicalIndicatorsService');
    } catch (error: any) {
      LoggerService.error(`Failed to fetch real technical indicators for ${symbol}: ${error.message}`, 'TechnicalIndicatorsService');
    }

    // Mathematical fallback using current price volatility if candle fetch fails
    return this.getFallbackIndicators(currentPrice);
  }

  /**
   * Fetches daily klines from Binance
   */
  private static async fetchKlines(symbol: string): Promise<any[] | null> {
    const pair = `${symbol.toUpperCase()}USDT`;
    
    // 1. Try Binance (Public endpoint, no API key required)
    try {
      const url = `https://api.binance.com/api/v3/klines?symbol=${pair}&interval=1d&limit=30`;
      const response = await axios.get(url, { timeout: 5000 });
      if (Array.isArray(response.data) && response.data.length > 0) {
        LoggerService.info(`Successfully loaded 30 daily candles from Binance for ${symbol}`, 'TechnicalIndicatorsService');
        // Binance structure: [ [openTime, open, high, low, close, volume, ...] ]
        return response.data.map(item => ({
          open: parseFloat(item[1]),
          high: parseFloat(item[2]),
          low: parseFloat(item[3]),
          close: parseFloat(item[4]),
          volume: parseFloat(item[5])
        }));
      }
    } catch (e: any) {
      LoggerService.error(`Binance Kline fetch failed for ${symbol}: ${e.message}`, 'TechnicalIndicatorsService');
    }

    return null;
  }

  /**
   * Calculates actual technical metrics from clean historical candle objects
   */
  private static calculateMetrics(klines: any[], currentPrice: number): TechnicalAnalysisData {
    const closes = klines.map(k => k.close);
    const highs = klines.map(k => k.high);
    const lows = klines.map(k => k.low);

    // 1. SMA 20
    const sma20Period = klines.slice(-20);
    const sma20 = sma20Period.reduce((sum, k) => sum + k.close, 0) / sma20Period.length;

    // 2. RSI 14
    const rsi14 = this.calculateRSI(closes, 14);

    // 3. Support & Resistance from the lowest low and highest high of the last 30 candles
    const recentHigh = Math.max(...highs);
    const recentLow = Math.min(...lows);

    // Pivot levels for immediate short-term Support & Resistance
    const lastHigh = highs[highs.length - 1];
    const lastLow = lows[lows.length - 1];
    const pivot = (lastHigh + lastLow + currentPrice) / 3;
    const supportLevel = (2 * pivot) - lastHigh;
    const resistanceLevel = (2 * pivot) - lastLow;

    // 4. Trend Evaluation
    let trend: 'Bullish' | 'Bearish' | 'Neutral' = 'Neutral';
    if (currentPrice > sma20 && rsi14 > 50) {
      trend = 'Bullish';
    } else if (currentPrice < sma20 && rsi14 < 48) {
      trend = 'Bearish';
    }

    // 5. RSI status
    let rsiStatus: 'Oversold' | 'Overbought' | 'Neutral' = 'Neutral';
    if (rsi14 >= 70) {
      rsiStatus = 'Overbought';
    } else if (rsi14 <= 30) {
      rsiStatus = 'Oversold';
    }

    return {
      sma20,
      rsi14,
      supportLevel,
      resistanceLevel,
      trend,
      rsiStatus,
      recentHigh,
      recentLow,
      calculatedFromRealData: true
    };
  }

  /**
   * Computes the Relative Strength Index (RSI) using standard Wilder's Smoothing
   */
  private static calculateRSI(closes: number[], period: number): number {
    if (closes.length < period + 1) return 50;

    let gains = 0;
    let losses = 0;

    // First RSI step
    for (let i = 1; i <= period; i++) {
      const diff = closes[closes.length - period - 1 + i] - closes[closes.length - period - 2 + i];
      if (diff > 0) {
        gains += diff;
      } else {
        losses -= diff;
      }
    }

    let avgGain = gains / period;
    let avgLoss = losses / period;

    // Wilder's smoothing for the remaining periods
    const startIndex = closes.length - period;
    for (let i = startIndex; i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? -diff : 0;

      avgGain = ((avgGain * (period - 1)) + gain) / period;
      avgLoss = ((avgLoss * (period - 1)) + loss) / period;
    }

    if (avgLoss === 0) return 100;
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  }

  /**
   * Safe math fallback when external history endpoints fail
   */
  private static getFallbackIndicators(currentPrice: number): TechnicalAnalysisData {
    // Standard Pivot Level Calculations based on +/- percentage spreads
    const pivot = currentPrice;
    const supportLevel = currentPrice * 0.975; // -2.5%
    const resistanceLevel = currentPrice * 1.025; // +2.5%
    const recentHigh = currentPrice * 1.05;
    const recentLow = currentPrice * 0.95;

    return {
      sma20: currentPrice * 0.99,
      rsi14: 51.5,
      supportLevel,
      resistanceLevel,
      trend: 'Neutral',
      rsiStatus: 'Neutral',
      recentHigh,
      recentLow,
      calculatedFromRealData: false
    };
  }
}

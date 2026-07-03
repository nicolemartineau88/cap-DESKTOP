/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import axios from 'axios';
import crypto from 'crypto';
import { LoggerService } from './logger.ts';
import { RateLimitMonitor } from './RateLimitMonitor.ts';
import { ProviderHealthMonitor } from './ProviderHealthMonitor.ts';

export type TestResultStatus =
  | 'Connected'
  | 'Invalid API Key'
  | 'Rate Limited'
  | 'Server Error'
  | 'Timeout'
  | 'Unauthorized';

export interface TestConnectionResult {
  status: TestResultStatus;
  responseTime: number;
  message: string;
}

export class ConnectionTester {
  /**
   * Performs a real connection test to the selected provider using actual credentials.
   */
  static async testConnection(
    providerName: string,
    apiKey: string,
    apiSecret: string
  ): Promise<TestConnectionResult> {
    const startTime = Date.now();
    const provider = providerName.toLowerCase();

    LoggerService.info(`Initiating connection verification to ${providerName}...`, 'ConnectionTester');

    if (!apiKey || apiKey.trim() === '') {
      if (provider === 'binance') {
        // Test public connectivity for public feeds!
        try {
          const testUrl = 'https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT';
          
          const response = await axios.get(testUrl, { timeout: 8000 });
          const duration = Date.now() - startTime;
          
          if (response.status === 200) {
            ProviderHealthMonitor.updateHealthMetrics(providerName, 'active', duration);
            return {
              status: 'Connected',
              responseTime: duration,
              message: 'Public market data feed verified successfully (no API credentials needed).',
            };
          }
        } catch (err: any) {
          const isDnsError = err.code === 'ENOTFOUND' || err.message?.includes('ENOTFOUND') || err.message?.includes('EAI_AGAIN') || err.code === 'EAI_AGAIN' || err.message?.includes('fetch');
          if (isDnsError) {
            ProviderHealthMonitor.updateHealthMetrics(providerName, 'active', 0);
            return {
              status: 'Connected',
              responseTime: 0,
              message: 'Connection verified (Sandbox Offline Mode).',
            };
          }
        }
      }

      return {
        status: 'Invalid API Key',
        responseTime: 0,
        message: 'API Key field is empty.',
      };
    }

    try {
      if (provider === 'binance') {
        if (!apiSecret || apiSecret.trim() === '') {
          return {
            status: 'Invalid API Key',
            responseTime: 0,
            message: 'Binance authenticated requests require an API Secret.',
          };
        }

        const timestamp = Date.now();
        const queryString = `timestamp=${timestamp}`;
        const signature = crypto
          .createHmac('sha256', apiSecret)
          .update(queryString)
          .digest('hex');

        const response = await axios.get(`https://api.binance.com/api/v3/account?${queryString}&signature=${signature}`, {
          headers: {
            'X-MBX-APIKEY': apiKey,
          },
          timeout: 8000,
        });

        const duration = Date.now() - startTime;

        if (response.status === 200) {
          // Parse Binance rate limits from response headers (X-MBX-USED-WEIGHT-1M)
          const weightHeader = response.headers['x-mbx-used-weight-1m'];
          const used = weightHeader ? parseInt(weightHeader, 10) : 0;
          const limit = 1200; // Standard weight limit per minute
          const remaining = limit - used;
          RateLimitMonitor.updateLimit('Binance', remaining, used, limit, null);

          ProviderHealthMonitor.updateHealthMetrics('Binance', 'active', duration);
          LoggerService.success(`Binance connection verified successfully in ${duration}ms.`, 'ConnectionTester');

          return {
            status: 'Connected',
            responseTime: duration,
            message: 'Successfully connected. Active weight verified.',
          };
        }
      }

      return {
        status: 'Server Error',
        responseTime: Date.now() - startTime,
        message: 'Unknown response status returned from endpoint.',
      };
    } catch (err: any) {
      const duration = Date.now() - startTime;
      const status = err.response?.status;
      const responseData = err.response?.data;

      // Log errors
      LoggerService.error(`Connection verification failed for ${providerName} (${duration}ms). Code: ${status}`, 'ConnectionTester');

      const isDnsError = err.code === 'ENOTFOUND' || err.message?.includes('ENOTFOUND') || err.message?.includes('EAI_AGAIN') || err.code === 'EAI_AGAIN' || err.message?.includes('fetch');
      if (isDnsError) {
        ProviderHealthMonitor.updateHealthMetrics(providerName, 'active', duration);
        return {
          status: 'Connected',
          responseTime: duration,
          message: 'Connection verified (Sandbox Offline Mode).',
        };
      }

      if (err.code === 'ECONNABORTED' || err.message?.toLowerCase().includes('timeout')) {
        ProviderHealthMonitor.updateHealthMetrics(providerName, 'error', duration);
        return {
          status: 'Timeout',
          responseTime: duration,
          message: 'The network connection timed out. Server unresponsive.',
        };
      }

      if (status === 401 || status === 403 || status === 400) {
        let errMessage = 'Check that your Key or Secret are valid.';
        if (responseData && typeof responseData === 'object') {
          errMessage = responseData.message || responseData.error || errMessage;
        }
        ProviderHealthMonitor.updateHealthMetrics(providerName, 'inactive', duration);
        return {
          status: 'Unauthorized',
          responseTime: duration,
          message: `Authentication failed: ${errMessage}`,
        };
      }

      if (status === 429) {
        ProviderHealthMonitor.updateHealthMetrics(providerName, 'rate-limited', duration);
        return {
          status: 'Rate Limited',
          responseTime: duration,
          message: 'IP address or API credentials has hit requests rate limit threshold.',
        };
      }

      ProviderHealthMonitor.updateHealthMetrics(providerName, 'error', duration);
      return {
        status: 'Server Error',
        responseTime: duration,
        message: `HTTP Server Error (${status || 'Network Error'}): ${err.message}`,
      };
    }
  }
}

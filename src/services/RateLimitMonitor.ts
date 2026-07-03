/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ApiRepository } from '../database/repositories.ts';
import { LoggerService } from './logger.ts';

interface RateLimitInfo {
  remaining: number;
  used: number;
  limit: number;
  resetTime: string | null;
}

export class RateLimitMonitor {
  private static localLimits: Record<string, RateLimitInfo> = {};

  /**
   * Initializes rate limit state for a provider by pulling from the database.
   */
  private static loadProviderLimit(provider: string): RateLimitInfo {
    try {
      const providers = ApiRepository.getProviders(false);
      const matched = providers.find((p) => p.name.toLowerCase() === provider.toLowerCase());
      if (matched) {
        return {
          remaining: matched.requestsRemaining !== undefined ? matched.requestsRemaining : -1,
          used: matched.requestsUsed !== undefined ? matched.requestsUsed : -1,
          limit: matched.quotaLimit !== undefined ? matched.quotaLimit : -1,
          resetTime: matched.quotaReset || null,
        };
      }
    } catch (err) {
      console.error(`RateLimitMonitor failed to load database stats for ${provider}:`, err);
    }
    return { remaining: -1, used: -1, limit: -1, resetTime: null };
  }

  /**
   * Checks if requests can be made to a provider. Throws an error if limit is exceeded.
   */
  static checkLimit(provider: string): void {
    let limitInfo = this.localLimits[provider];
    if (!limitInfo) {
      limitInfo = this.loadProviderLimit(provider);
      this.localLimits[provider] = limitInfo;
    }

    // If limits are actively set and remaining requests hit zero, block further execution
    if (limitInfo.limit > 0 && limitInfo.remaining === 0) {
      const resetMsg = limitInfo.resetTime ? ` (Quota resets at: ${limitInfo.resetTime})` : '';
      const errMsg = `Rate limit exceeded for provider ${provider}. Quota fully consumed${resetMsg}.`;
      LoggerService.warning(errMsg, 'RateLimitMonitor');
      throw new Error(errMsg);
    }

    // Warn if approaching limit (less than 10% remaining)
    if (limitInfo.limit > 0 && limitInfo.remaining > 0 && (limitInfo.remaining / limitInfo.limit) <= 0.1) {
      const warnMsg = `Approaching rate limit for ${provider}: Only ${limitInfo.remaining}/${limitInfo.limit} requests remaining.`;
      LoggerService.warning(warnMsg, 'RateLimitMonitor');
    }
  }

  /**
   * Updates rate limits after an API request.
   */
  static updateLimit(
    provider: string,
    remaining: number,
    used: number,
    limit: number,
    resetTime: string | null
  ): void {
    const updatedInfo: RateLimitInfo = { remaining, used, limit, resetTime };
    this.localLimits[provider] = updatedInfo;

    try {
      // Sync with SQLite
      ApiRepository.updateProvider(provider, {
        requestsRemaining: remaining,
        requestsUsed: used,
        quotaLimit: limit,
        quotaReset: resetTime,
      });
    } catch (err: any) {
      console.error(`Failed to persist rate limit data for ${provider}:`, err);
    }
  }

  /**
   * Resets limit block (e.g. if the user refreshes or updates their keys).
   */
  static resetLocalCache(provider: string): void {
    delete this.localLimits[provider];
  }
}

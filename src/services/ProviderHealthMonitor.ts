/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ApiRepository } from '../database/repositories.ts';

export interface ProviderHealth {
  name: string;
  enabled: boolean;
  status: string;
  lastTest: string | null;
  responseTime: number;
  requestsRemaining: number;
  requestsUsed: number;
  quotaLimit: number;
}

export class ProviderHealthMonitor {
  /**
   * Retrieves full health status for all registered API Providers.
   */
  static getHealthStatus(): ProviderHealth[] {
    try {
      const providers = ApiRepository.getProviders(false);
      return providers.map((p) => ({
        name: p.name,
        enabled: p.enabled,
        status: p.status,
        lastTest: p.lastTest,
        responseTime: p.responseTime !== undefined ? p.responseTime : -1,
        requestsRemaining: p.requestsRemaining !== undefined ? p.requestsRemaining : -1,
        requestsUsed: p.requestsUsed !== undefined ? p.requestsUsed : -1,
        quotaLimit: p.quotaLimit !== undefined ? p.quotaLimit : -1,
      }));
    } catch (err) {
      console.error('Failed to query provider health monitor metrics:', err);
      return [];
    }
  }

  /**
   * Updates health metrics for a provider after an execution check.
   */
  static updateHealthMetrics(
    provider: string,
    status: 'active' | 'inactive' | 'rate-limited' | 'error',
    responseTimeMs: number
  ): void {
    try {
      ApiRepository.updateProvider(provider, {
        status,
        lastTest: new Date().toISOString(),
        responseTime: responseTimeMs,
      });
    } catch (err: any) {
      console.error(`Failed to record health metrics for ${provider}:`, err);
    }
  }
}

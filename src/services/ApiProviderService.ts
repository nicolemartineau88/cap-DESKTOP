/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ApiRepository } from '../database/repositories.ts';
import { ConnectionTester, TestConnectionResult } from './ConnectionTester.ts';
import { LoggerService } from './logger.ts';

export class ApiProviderService {
  /**
   * Retrieves all API Providers and decryption status.
   */
  static getProviders(maskKeys = true) {
    return ApiRepository.getProviders(maskKeys);
  }

  /**
   * Saves or updates a provider's settings.
   */
  static updateProvider(name: string, data: any): boolean {
    LoggerService.info(`Saving updated configurations for API provider: ${name}...`, 'ApiProviderService');
    const success = ApiRepository.updateProvider(name, data);
    if (success) {
      LoggerService.success(`Successfully saved API provider: ${name} configuration.`, 'ApiProviderService');
    } else {
      LoggerService.error(`Failed to save configuration for API provider: ${name}.`, 'ApiProviderService');
    }
    return success;
  }

  /**
   * Tests a provider's credentials and updates database status.
   */
  static async verifyAndTest(
    name: string,
    apiKey: string,
    apiSecret: string
  ): Promise<TestConnectionResult> {
    let finalApiKey = apiKey;
    let finalApiSecret = apiSecret;

    // If apiKey or apiSecret is masked, fetch the real decrypted keys from database
    const isKeyMasked = !apiKey || apiKey.includes('...') || apiKey === '••••••••' || apiKey === '********';
    const isSecretMasked = !apiSecret || apiSecret.includes('...') || apiSecret === '••••••••' || apiSecret === '********';

    if (isKeyMasked || isSecretMasked) {
      const providers = ApiRepository.getProviders(false);
      const matched = providers.find(p => p.name.toLowerCase() === name.toLowerCase());
      if (matched) {
        if (isKeyMasked && matched.apiKey) finalApiKey = matched.apiKey;
        if (isSecretMasked && matched.apiSecret) finalApiSecret = matched.apiSecret;
      }
    }

    const result = await ConnectionTester.testConnection(name, finalApiKey, finalApiSecret);
    
    // Save updated test status
    const statusMap: Record<string, 'active' | 'inactive' | 'rate-limited' | 'error'> = {
      'Connected': 'active',
      'Unauthorized': 'inactive',
      'Invalid API Key': 'inactive',
      'Rate Limited': 'rate-limited',
      'Timeout': 'error',
      'Server Error': 'error',
    };

    const status = statusMap[result.status] || 'error';

    try {
      ApiRepository.updateProvider(name, {
        status,
        lastTest: new Date().toISOString(),
        responseTime: result.responseTime,
      });
    } catch (err: any) {
      console.error(`Failed to record connection verification in database:`, err);
    }

    return result;
  }
}

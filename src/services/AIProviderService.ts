import { AIRepository } from '../database/repositories.ts';
import { AIConnectionTester, TestConnectionResult } from './AIConnectionTester.ts';
import { AIRequestManager } from './AIRequestManager.ts';
import { ModelService } from './ModelService.ts';
import { LoggerService } from './logger.ts';

export class AIProviderService {
  /**
   * Retrieves all AI providers from the database.
   */
  static getProviders(maskKeys = true) {
    return AIRepository.getProviders(maskKeys);
  }

  /**
   * Updates an AI provider's configuration.
   */
  static updateProvider(provider: string, data: any) {
    const success = AIRepository.updateProvider(provider, data);
    LoggerService.info(`AIProviderService: Updated configuration for ${provider}`);
    return success;
  }

  /**
   * Deletes an AI provider.
   */
  static deleteProvider(provider: string) {
    const success = AIRepository.deleteProvider(provider);
    LoggerService.info(`AIProviderService: Deleted AI provider ${provider}`);
    return success;
  }

  /**
   * Tests the connection for a provider and updates its status in the database.
   */
  static async testConnection(provider: string): Promise<TestConnectionResult> {
    const providers = AIRepository.getProviders(false);
    const config = providers.find((p) => p.provider === provider);

    if (!config) {
      return {
        status: 'Server Error',
        responseTime: 0,
        message: `Provider ${provider} not found in database.`,
      };
    }

    const result = await AIConnectionTester.testConnection(
      provider,
      config.apiKey,
      config.selectedModel,
      {
        organizationId: config.organizationId,
        baseUrl: config.baseUrl,
        timeout: config.timeout,
      }
    );

    // Update DB with results
    AIRepository.updateProvider(provider, {
      status: result.status,
      responseTime: result.responseTime,
      lastTest: new Date().toISOString(),
      lastSuccess: result.status === 'Connected' ? new Date().toISOString() : undefined,
    });

    LoggerService.success(
      `AIProviderService: Tested connection for ${provider}. Status: ${result.status} Latency: ${result.responseTime}ms`
    );

    return result;
  }

  /**
   * Dynamically retrieves available models from the provider's official API endpoint.
   */
  static async fetchAvailableModels(provider: string, apiKeyOverride?: string): Promise<string[]> {
    let apiKey = apiKeyOverride;

    if (!apiKey) {
      const providers = AIRepository.getProviders(false);
      const config = providers.find((p) => p.provider === provider);
      apiKey = config?.apiKey;
    }

    if (!apiKey) {
      LoggerService.warning(`AIProviderService: Cannot fetch models for ${provider}, missing API Key.`);
      return ModelService.getPredefinedModels(provider);
    }

    const normalizedProvider = provider.trim();
    LoggerService.info(`AIProviderService: Fetching dynamic models list from ${normalizedProvider} API`);

    try {
      if (normalizedProvider === 'Google Gemini') {
        const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
        const response = await AIRequestManager.request({ method: 'GET', url, timeout: 10000 });
        if (response.data && Array.isArray(response.data.models)) {
          // Filter to generation/content-supporting models
          const models = response.data.models
            .map((m: any) => m.name.replace('models/', ''))
            .filter((name: string) => name.startsWith('gemini') || name.startsWith('learnlm'));
          if (models.length > 0) return models;
        }
      } else if (normalizedProvider === 'Claude (Anthropic)') {
        const url = 'https://api.anthropic.com/v1/models';
        const headers = {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        };
        const response = await AIRequestManager.request({ method: 'GET', url, headers, timeout: 10000 });
        if (response.data && Array.isArray(response.data.data)) {
          const models = response.data.data.map((m: any) => m.id);
          if (models.length > 0) return models;
        }
      } else {
        // OpenAI, Grok (xAI), DeepSeek, OpenRouter
        let url = '';
        const headers: Record<string, string> = {
          'Authorization': `Bearer ${apiKey}`,
        };

        if (normalizedProvider === 'OpenAI') {
          url = 'https://api.openai.com/v1/models';
        } else if (normalizedProvider === 'Grok (xAI)') {
          url = 'https://api.x.ai/v1/models';
        } else if (normalizedProvider === 'DeepSeek') {
          url = 'https://api.deepseek.com/v1/models';
        } else if (normalizedProvider === 'OpenRouter') {
          url = 'https://openrouter.ai/api/v1/models';
        }

        if (url) {
          const response = await AIRequestManager.request({ method: 'GET', url, headers, timeout: 10000 });
          if (response.data && Array.isArray(response.data.data)) {
            let models = response.data.data.map((m: any) => m.id);
            // Apply light filtering to keep UI clean if it's OpenAI
            if (normalizedProvider === 'OpenAI') {
              models = models.filter((id: string) => id.startsWith('gpt') || id.startsWith('o1') || id.startsWith('o3'));
            }
            if (models.length > 0) return models;
          }
        }
      }
    } catch (err: any) {
      LoggerService.error(`AIProviderService: Dynamic model retrieval failed for ${normalizedProvider}: ${err.message}`);
    }

    // Fallback to local predefined models if API call fails
    LoggerService.info(`AIProviderService: Falling back to predefined models list for ${normalizedProvider}`);
    return ModelService.getPredefinedModels(provider);
  }
}

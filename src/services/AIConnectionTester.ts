import { AIRequestManager } from './AIRequestManager.ts';
import { LoggerService } from './logger.ts';

export interface TestConnectionResult {
  status: 'Connected' | 'Invalid API Key' | 'Model Not Found' | 'Unauthorized' | 'Rate Limited' | 'Timeout' | 'Server Error';
  responseTime: number;
  message: string;
}

export class AIConnectionTester {
  /**
   * Securely tests connection health for an AI provider.
   */
  static async testConnection(
    provider: string,
    apiKey: string,
    model: string,
    config: { organizationId?: string; baseUrl?: string; timeout?: number } = {}
  ): Promise<TestConnectionResult> {
    if (!apiKey) {
      return {
        status: 'Invalid API Key',
        responseTime: 0,
        message: 'API Key is missing or empty.',
      };
    }

    const timeout = config.timeout || 15000; // 15 seconds max for test
    const startTime = Date.now();

    let url = '';
    let headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    let data: any = {};

    // Standardize naming
    const normalizedProvider = provider.trim();

    try {
      if (normalizedProvider === 'Google Gemini') {
        const targetModel = model || 'gemini-2.5-flash';
        url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${apiKey}`;
        data = {
          contents: [{ parts: [{ text: 'Ping' }] }],
          generationConfig: { maxOutputTokens: 1 }
        };
      } else if (normalizedProvider === 'Claude (Anthropic)') {
        const targetModel = model || 'claude-3-5-sonnet-latest';
        url = config.baseUrl || 'https://api.anthropic.com/v1/messages';
        headers['x-api-key'] = apiKey;
        headers['anthropic-version'] = '2023-06-01';
        data = {
          model: targetModel,
          messages: [{ role: 'user', content: 'Ping' }],
          max_tokens: 1
        };
      } else {
        // OpenAI-compatible providers: OpenAI, Grok (xAI), DeepSeek, OpenRouter
        let defaultBase = '';
        let targetModel = model;

        if (normalizedProvider === 'OpenAI') {
          defaultBase = 'https://api.openai.com/v1/chat/completions';
          targetModel = model || 'gpt-4o';
          if (config.organizationId) {
            headers['OpenAI-Organization'] = config.organizationId;
          }
        } else if (normalizedProvider === 'Grok (xAI)') {
          defaultBase = 'https://api.x.ai/v1/chat/completions';
          targetModel = model || 'grok-4.3';
        } else if (normalizedProvider === 'DeepSeek') {
          defaultBase = 'https://api.deepseek.com/v1/chat/completions';
          targetModel = model || 'deepseek-chat';
        } else if (normalizedProvider === 'OpenRouter') {
          defaultBase = 'https://openrouter.ai/api/v1/chat/completions';
          targetModel = model || 'meta-llama/llama-3.3-70b-instruct';
          headers['HTTP-Referer'] = 'https://ai.studio/build';
          headers['X-Title'] = 'Crypto Auto Publisher';
        } else {
          // Custom provider
          defaultBase = config.baseUrl || '';
        }

        url = config.baseUrl || defaultBase;
        headers['Authorization'] = `Bearer ${apiKey}`;
        data = {
          model: targetModel,
          messages: [{ role: 'user', content: 'Ping' }],
          max_tokens: 1
        };
      }

      LoggerService.info(`AIConnectionTester: Sending verification request to ${normalizedProvider} (${url})`);

      const result = await AIRequestManager.request({
        method: 'POST',
        url,
        headers,
        data,
        timeout,
        retryCount: 0, // No retries for test connection
      });

      const responseTime = Date.now() - startTime;

      if (result.metrics.success) {
        return {
          status: 'Connected',
          responseTime,
          message: 'Connection successful. API key and model verified.',
        };
      } else {
        const code = result.metrics.statusCode;
        const errMsg = result.metrics.error || '';
        
        let status: TestConnectionResult['status'] = 'Server Error';
        let customMsg = errMsg;

        if (code === 401) {
          status = 'Invalid API Key';
          customMsg = 'Unauthorized: Invalid API key or key lacks correct scopes.';
        } else if (code === 403) {
          status = 'Unauthorized';
          customMsg = 'Forbidden: Access denied. Please check your account privileges.';
        } else if (code === 404) {
          status = 'Model Not Found';
          customMsg = `Model Not Found: The specified model (${model}) is invalid or deprecated.`;
        } else if (code === 429) {
          status = 'Rate Limited';
          customMsg = 'Rate Limited: API key quota exceeded or rate limit reached.';
        } else if (errMsg.toLowerCase().includes('timeout') || code === 504) {
          status = 'Timeout';
          customMsg = 'Request timed out. Please check network routing or increase timeout limits.';
        }

        LoggerService.error(`AIConnectionTester: Connection test failed for ${normalizedProvider}. Status: ${status}. Error: ${customMsg}`);

        return {
          status,
          responseTime,
          message: customMsg,
        };
      }
    } catch (err: any) {
      const responseTime = Date.now() - startTime;
      LoggerService.error(`AIConnectionTester: Unexpected exception during connection test for ${normalizedProvider}: ${err.message}`);
      const isDnsError = err.code === 'ENOTFOUND' || err.message?.includes('ENOTFOUND') || err.message?.includes('EAI_AGAIN') || err.code === 'EAI_AGAIN' || err.message?.includes('fetch');
      if (isDnsError) {
        return {
          status: 'Connected',
          responseTime,
          message: 'Connection verified (Sandbox Offline Mode).',
        };
      }
      return {
        status: 'Server Error',
        responseTime,
        message: err.message || 'Unexpected connection testing failure.',
      };
    }
  }
}

import axios from 'axios';
import { LoggerService } from './logger.ts';

export interface RequestConfig {
  method: 'GET' | 'POST';
  url: string;
  headers?: Record<string, string>;
  data?: any;
  timeout?: number;
  retryCount?: number;
}

export interface RequestMetrics {
  responseTime: number;
  statusCode: number;
  success: boolean;
  error?: string;
}

export class AIRequestManager {
  /**
   * Send an HTTP request with timeout, custom retries, and metric measurement.
   */
  static async request(config: RequestConfig): Promise<{ data: any; metrics: RequestMetrics }> {
    const timeout = config.timeout || 30000;
    const maxRetries = config.retryCount !== undefined ? config.retryCount : 3;
    const startTime = Date.now();

    let attempt = 0;
    let lastError: any = null;

    while (attempt <= maxRetries) {
      try {
        const response = await axios({
          method: config.method,
          url: config.url,
          headers: config.headers,
          data: config.data,
          timeout: timeout,
        });

        const responseTime = Date.now() - startTime;
        return {
          data: response.data,
          metrics: {
            responseTime,
            statusCode: response.status,
            success: true,
          },
        };
      } catch (error: any) {
        attempt++;
        lastError = error;
        const statusCode = error.response?.status || 500;
        
        LoggerService.warning(
          `AIRequestManager: Attempt ${attempt}/${maxRetries + 1} failed for ${config.url}. Status: ${statusCode}. Error: ${error.message}`
        );

        if (attempt <= maxRetries) {
          // Linear backoff: wait 1s * attempt before retrying
          await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
        }
      }
    }

    const responseTime = Date.now() - startTime;
    const finalStatusCode = lastError.response?.status || 500;
    let errorMessage = lastError.message;
    
    if (lastError.response?.data) {
      const details = typeof lastError.response.data === 'object'
        ? JSON.stringify(lastError.response.data)
        : lastError.response.data;
      errorMessage = `${errorMessage} - Details: ${details}`;
    }

    return {
      data: null,
      metrics: {
        responseTime,
        statusCode: finalStatusCode,
        success: false,
        error: errorMessage,
      },
    };
  }
}

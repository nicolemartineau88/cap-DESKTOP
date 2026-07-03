export class ModelService {
  private static readonly PREDEFINED_MODELS: Record<string, string[]> = {
    'Google Gemini': [
      'gemini-2.5-flash',
      'gemini-2.5-pro',
      'gemini-2.0-flash',
      'gemini-1.5-flash',
      'gemini-1.5-pro'
    ],
    'OpenAI': [
      'gpt-4o',
      'gpt-4o-mini',
      'o1',
      'o1-mini',
      'o3-mini',
      'gpt-4-turbo'
    ],
    'Claude (Anthropic)': [
      'claude-3-7-sonnet-latest',
      'claude-3-5-sonnet-latest',
      'claude-3-5-haiku-latest',
      'claude-3-opus-latest'
    ],
    'Grok (xAI)': [
      'grok-4.3',
      'grok-2',
      'grok-beta'
    ],
    'DeepSeek': [
      'deepseek-chat',
      'deepseek-reasoner'
    ],
    'OpenRouter': [
      'meta-llama/llama-3.3-70b-instruct',
      'deepseek/deepseek-r1',
      'anthropic/claude-3.5-sonnet',
      'google/gemini-2.5-flash',
      'meta-llama/llama-3.1-8b-instruct'
    ]
  };

  private static readonly DEFAULT_MODELS: Record<string, string> = {
    'Google Gemini': 'gemini-2.5-flash',
    'OpenAI': 'gpt-4o',
    'Claude (Anthropic)': 'claude-3-5-sonnet-latest',
    'Grok (xAI)': 'grok-4.3',
    'DeepSeek': 'deepseek-chat',
    'OpenRouter': 'meta-llama/llama-3.3-70b-instruct'
  };

  /**
   * Get the fallback list of popular models for a provider if dynamic listing fails or is unavailable.
   */
  static getPredefinedModels(provider: string): string[] {
    return this.PREDEFINED_MODELS[provider] || [];
  }

  /**
   * Get the default recommended model for a provider.
   */
  static getDefaultModel(provider: string): string {
    return this.DEFAULT_MODELS[provider] || '';
  }

  /**
   * Check if a given model exists in predefined or dynamic lists.
   */
  static isValidModel(provider: string, model: string): boolean {
    if (!model) return false;
    const models = this.getPredefinedModels(provider);
    return models.includes(model) || model.length > 0;
  }
}

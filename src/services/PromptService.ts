import { PromptRepository } from '../database/repositories.ts';
import { PromptValidator, ValidationResult } from './PromptValidator.ts';
import { LoggerService } from './logger.ts';

export interface PromptItem {
  id?: number;
  name: string;
  content: string;
  createdAt?: string;
  updatedAt?: string;
}

export class PromptService {
  private static readonly DEFAULT_PROMPTS_CONTENT: Record<string, string> = {
    'System Prompt': 'You are an expert financial journalist and cryptocurrency analyst. Maintain a highly professional tone.',
    'Article Prompt': 'Write a comprehensive market analysis article about {{coin}} based on the latest metrics: price is {{price}}, 24h change is {{change24h}}%, volume is {{volume}}.',
    'Title Prompt': '{{coin}} Technical Analysis: Price approaches critical resistance at {{price}}',
    'Subtitle Prompt': 'A deep dive into recent trade volumes, 24h delta, and {{coin}} market dynamics',
    'SEO Prompt': 'cryptocurrency, financial analysis, {{coin}}, price action, {{exchange}}',
    'Summary Prompt': 'This market update explores the current metrics of {{coin}}, currently priced at {{price}} with a 24h volume of {{volume}}.',
    'Introduction Prompt': 'As of {{date}} {{time}}, {{coin}} is experiencing notable fluctuations. We review key levels and technical indicators on {{exchange}}.',
    'Conclusion Prompt': 'Based on the metrics, {{coin}} remains in a crucial consolidation pattern, making the next few sessions key for trend validation.',
    'Body Prompt': 'Analyzing the volume metrics, {{coin}} has a 24h trading volume of {{volume}} against a market capitalization of {{marketcap}}.',
    'Technical Analysis Prompt': 'From a technical standpoint, {{coin}} is demonstrating significant volatility with a 24h change of {{change24h}}%.',
    'Market Analysis Prompt': 'Taking a broader market perspective, the trading activity on {{exchange}} represents robust volume patterns.',
    'Image Prompt': 'An abstract, elegant representation of a candlestick chart depicting bullish momentum for {{coin}}.',
    'Cover Image Prompt': 'Generate a funny editorial cartoon cover. Comic newspaper style, bold outlines, vibrant colors, speech bubbles, funny facial expressions, large readable text headline.',
    'Inline Image Prompt': 'A minimalist horizontal diagram displaying moving average crossovers and trading volume indicators.',
    'Tags Prompt': 'crypto {{coin}} analysis trading finance {{community}}',
    'Category Prompt': 'Market Analysis',
    'Writing Style Prompt': 'Professional, objective, precise, and analytical with no speculative hype.',
    'Grammar Prompt': 'Perfect grammatical construction, active voice, and clear concise sentences.',
    'Formatting Prompt': 'Strict markdown layout including clear subheaders, bold keywords, and key stats tables.',
    'Publishing Prompt': 'Prepare the generated draft for direct publication on the Hive/Blurt blockchain with target tag {{community}}.'
  };

  /**
   * List all prompts.
   */
  static getPrompts(): PromptItem[] {
    return PromptRepository.getPrompts();
  }

  /**
   * Search prompts by name or content.
   */
  static searchPrompts(query: string): PromptItem[] {
    const prompts = this.getPrompts();
    if (!query) return prompts;
    const lowerQuery = query.toLowerCase();
    return prompts.filter(
      (p) => p.name.toLowerCase().includes(lowerQuery) || p.content.toLowerCase().includes(lowerQuery)
    );
  }

  /**
   * Updates a prompt with validation.
   */
  static updatePrompt(name: string, content: string): { success: boolean; validation: ValidationResult } {
    const validation = PromptValidator.validatePrompt(content, name);
    if (!validation.valid) {
      LoggerService.error(`PromptService: Failed to update prompt ${name}. Errors: ${validation.errors.join(', ')}`);
      return { success: false, validation };
    }

    const success = PromptRepository.updatePrompt(name, content);
    if (success) {
      LoggerService.success(`PromptService: Saved prompt template for ${name}`);
    }
    return { success, validation };
  }

  /**
   * Adds a new prompt.
   */
  static addPrompt(name: string, content: string): { success: boolean; validation: ValidationResult } {
    const validation = PromptValidator.validatePrompt(content, name);
    if (!validation.valid) {
      LoggerService.error(`PromptService: Failed to add prompt ${name}. Errors: ${validation.errors.join(', ')}`);
      return { success: false, validation };
    }

    const success = PromptRepository.addPrompt(name, content);
    if (success) {
      LoggerService.success(`PromptService: Added new prompt template: ${name}`);
    }
    return { success, validation };
  }

  /**
   * Deletes a prompt template.
   */
  static deletePrompt(name: string): boolean {
    const success = PromptRepository.deletePrompt(name);
    if (success) {
      LoggerService.success(`PromptService: Deleted prompt template ${name}`);
    }
    return success;
  }

  /**
   * Duplicates an existing prompt to a new name.
   */
  static duplicatePrompt(sourceName: string, destinationName: string): { success: boolean; validation: ValidationResult } {
    const prompts = this.getPrompts();
    const source = prompts.find((p) => p.name === sourceName);

    if (!source) {
      return {
        success: false,
        validation: { valid: false, errors: [`Source prompt '${sourceName}' not found`], warnings: [] },
      };
    }

    return this.addPrompt(destinationName, source.content);
  }

  /**
   * Restores a prompt to its seeded default value.
   */
  static restoreDefault(name: string): { success: boolean; content: string } {
    const defaultContent = this.DEFAULT_PROMPTS_CONTENT[name];
    if (!defaultContent) {
      LoggerService.error(`PromptService: No default found for prompt ${name}`);
      return { success: false, content: '' };
    }

    const success = PromptRepository.updatePrompt(name, defaultContent);
    if (success) {
      LoggerService.success(`PromptService: Restored prompt ${name} to default`);
    }
    return { success, content: defaultContent };
  }

  /**
   * Exports all prompt templates as a JSON string.
   */
  static exportAllPrompts(): string {
    const prompts = this.getPrompts();
    LoggerService.info('PromptService: Exported all prompt templates.');
    return JSON.stringify(prompts, null, 2);
  }

  /**
   * Imports prompt templates from a JSON string.
   */
  static importPrompts(jsonString: string): { success: boolean; importedCount: number; errors: string[] } {
    const errors: string[] = [];
    let importedCount = 0;

    try {
      const data = JSON.parse(jsonString);
      if (!Array.isArray(data)) {
        throw new Error('Import format must be a JSON array of prompts.');
      }

      for (const item of data) {
        if (!item.name || typeof item.content !== 'string') {
          errors.push(`Skipped malformed prompt item: ${JSON.stringify(item)}`);
          continue;
        }

        const validation = PromptValidator.validatePrompt(item.content, item.name);
        if (!validation.valid) {
          errors.push(`Skipped '${item.name}': ${validation.errors.join('; ')}`);
          continue;
        }

        // Try updating first, if not exists, create
        const prompts = this.getPrompts();
        const exists = prompts.some((p) => p.name === item.name);

        if (exists) {
          PromptRepository.updatePrompt(item.name, item.content);
        } else {
          PromptRepository.addPrompt(item.name, item.content);
        }
        importedCount++;
      }

      LoggerService.success(`PromptService: Successfully imported ${importedCount} prompt templates.`);
      return { success: true, importedCount, errors };
    } catch (err: any) {
      LoggerService.error(`PromptService: Prompt import failed: ${err.message}`);
      return { success: false, importedCount: 0, errors: [err.message] };
    }
  }
}

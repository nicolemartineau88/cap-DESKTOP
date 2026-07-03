export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export class PromptValidator {
  private static readonly ALLOWED_VARIABLES = new Set([
    'coin',
    'asset',
    'price',
    'change24h',
    'volume',
    'marketcap',
    'exchange',
    'community',
    'date',
    'time',
    'author',
  ]);

  /**
   * Validate a prompt content's template variables and structure.
   */
  static validatePrompt(content: string, name?: string): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!content || content.trim().length === 0) {
      errors.push('Prompt content cannot be empty.');
      return { valid: false, errors, warnings };
    }

    // 1. Detect unclosed delimiters
    const openBracesCount = (content.match(/{{/g) || []).length;
    const closeBracesCount = (content.match(/}}/g) || []).length;

    if (openBracesCount !== closeBracesCount) {
      errors.push(`Mismatched template braces detected: found ${openBracesCount} opening '{{' and ${closeBracesCount} closing '}}'.`);
    }

    // Detect unclosed brackets via regex
    const unclosedOpenRegex = /{{(?![^}]+}})/g;
    const unclosedCloseRegex = /(?<!{{[^}]+)}}/g;

    const unclosedOpenCount = (content.match(unclosedOpenRegex) || []).length;
    const unclosedCloseCount = (content.match(unclosedCloseRegex) || []).length;

    if (unclosedOpenCount > 0) {
      errors.push(`Found ${unclosedOpenCount} unclosed '{{' template tag(s). Ensure all variables are fully closed with '}}'.`);
    }

    // 2. Parse and validate variable names
    const varRegex = /{{([^}]+)}}/g;
    let match;
    const foundVariables = new Set<string>();

    while ((match = varRegex.exec(content)) !== null) {
      const varNameRaw = match[1];
      const varName = varNameRaw.trim().toLowerCase();

      if (varName.length === 0) {
        errors.push('Empty template variable placeholder "{{}}" detected.');
        continue;
      }

      foundVariables.add(varName);

      if (!this.ALLOWED_VARIABLES.has(varName)) {
        warnings.push(`Variable '{{${varNameRaw}}}' is not in the standard set of supported variables. Ensure the system provides this value.`);
      }
    }

    // 3. Category/Tag prompt specific checks
    if (name) {
      const lowerName = name.toLowerCase();
      if (lowerName.includes('tag')) {
        // Splitting tags by spaces or commas to check duplicates
        const words = content
          .replace(/[{}]/g, '') // strip brackets for validation
          .split(/[\s,]+/)
          .map((w) => w.trim().toLowerCase())
          .filter((w) => w.length > 0);

        const duplicates = words.filter((item, index) => words.indexOf(item) !== index);
        if (duplicates.length > 0) {
          warnings.push(`Duplicate tags detected: ${Array.from(new Set(duplicates)).join(', ')}`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Returns the list of standard supported variables for templates.
   */
  static getAllowedVariables(): string[] {
    return Array.from(this.ALLOWED_VARIABLES);
  }
}

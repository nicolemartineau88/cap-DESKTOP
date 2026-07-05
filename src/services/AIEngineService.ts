/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { 
  AIRepository, 
  PromptRepository, 
  SupabaseRepository, 
  LogRepository, 
  DraftsRepository,
  TemplateRepository,
  ApiRepository,
  TopicRepository
} from '../database/repositories.ts';
import { MarketDataService } from './MarketDataService.ts';
import { StorageService } from './StorageService.ts';
import { decrypt } from '../database/encryption.ts';
import { LoggerService } from './logger.ts';
import { CryptoNewsService } from './CryptoNewsService.ts';
import { TechnicalIndicatorsService } from './TechnicalIndicatorsService.ts';
import axios from 'axios';
import { Resvg } from '@resvg/resvg-js';
import fs from 'fs';
import path from 'path';

export interface GenerationStep {
  step: string;
  progress: number;
  message: string;
  details?: string;
}

export class AIEngineService {
  /**
   * Run the complete AI Article Generation sequence
   */
  static async generateArticle(
    symbol: string, 
    community: string, 
    logProgress: (step: GenerationStep) => void,
    liveMarketData: any,
    topic?: { title: string; category?: string; promptOverride?: string },
    templateId?: string,
    presetChartImageUrl?: string
  ): Promise<any> {
    const timestamp = Date.now();
    const dateStr = new Date().toISOString().split('T')[0];
    const timeStr = new Date().toLocaleTimeString();

    // -------------------------------------------------------------
    // PHASE 1: Verify and Validate Real Market Data (Passed from single source)
    // -------------------------------------------------------------
    const activeMarketProvider = liveMarketData?.exchangeName || MarketDataService.getActiveProvider();
    logProgress({
      step: 'init',
      progress: 5,
      message: 'Initiating AI article generation workflow using live Dashboard market object...',
      details: `Target asset: ${symbol} | Community: ${community}${topic ? ` | Topic: ${topic.title}` : ''}`
    });
    LogRepository.addLog('info', `Initiated article generation for ${symbol} targeting ${community}.`, 'AI Engine');

    logProgress({
      step: 'market-fetch',
      progress: 15,
      message: `[Phase 1/4] Verifying and validating live market object injected directly from Dashboard...`
    });
    LogRepository.addLog('info', `Phase 1/4: Ingesting live market metrics for ${symbol} from Dashboard's active market feed.`, 'AI Engine');

    const coinData = liveMarketData;
    if (!coinData || !coinData.price || typeof coinData.price !== 'number' || coinData.price <= 0) {
      const msg = `Market data is unavailable or invalid for ${symbol} during Phase 1. Article generation cancelled to prevent incorrect prices.`;
      LogRepository.addLog('error', msg, 'AI Engine');
      throw new Error(msg);
    }

    // -------------------------------------------------------------
    // PHASE 2: Verify and Validate Real Market Data
    // -------------------------------------------------------------
    logProgress({
      step: 'verify-validate',
      progress: 25,
      message: `[Phase 2/4] Verifying and validating real-time market metrics to prevent incorrect prices...`
    });
    LogRepository.addLog('info', `Phase 2/4: Commencing rigorous validation on raw metrics retrieved from ${activeMarketProvider} API.`, 'AI Engine');

    try {
      // 1. Run rigorous validation to check that none of the values are null, undefined or zero
      if (!coinData.price || typeof coinData.price !== 'number' || isNaN(coinData.price) || coinData.price <= 0) {
        throw new Error(`Invalid real-time price verified: ${coinData.price}. Price must be greater than zero.`);
      }
      if (coinData.change24h === undefined || coinData.change24h === null || typeof coinData.change24h !== 'number' || isNaN(coinData.change24h)) {
        throw new Error(`Invalid daily percentage change: ${coinData.change24h}`);
      }
      if (coinData.volume24h === undefined || coinData.volume24h === null || typeof coinData.volume24h !== 'number' || isNaN(coinData.volume24h) || coinData.volume24h < 0) {
        throw new Error(`Invalid daily trading volume: ${coinData.volume24h}`);
      }

      LogRepository.addLog(
        'success', 
        `Phase 2/4 Verification Complete. Metrics verified: Price = $${coinData.price}, 24h Change = ${coinData.change24h}%, Volume = $${coinData.volume24h}.`, 
        'AI Engine'
      );
    } catch (valError: any) {
      const msg = `Market metrics validation failed in Phase 2: ${valError.message}`;
      LogRepository.addLog('error', msg, 'AI Engine');
      throw new Error(msg);
    }

    logProgress({
      step: 'market-data-ok',
      progress: 32,
      message: `[Phase 2/4 Status] Data verification passed: Real-time price verified at $${coinData.price}`,
      details: JSON.stringify(coinData)
    });

    // -------------------------------------------------------------
    // STEP 2.5: Retrieve Real-Time News and Technical Indicators
    // -------------------------------------------------------------
    const coinFullNameMap: Record<string, string> = {
      BTC: 'Bitcoin',
      ETH: 'Ethereum',
      SOL: 'Solana',
      BNB: 'BNB Coin',
      XRP: 'XRP Ripple',
      DOGE: 'Dogecoin',
      ADA: 'Cardano',
      TRX: 'TRON',
      AVAX: 'Avalanche',
      LINK: 'Chainlink'
    };
    const coinFullName = coinFullNameMap[symbol] || symbol;

    logProgress({
      step: 'news-indicators',
      progress: 38,
      message: `Retrieving latest cryptocurrency news and calculated technical indicators for ${coinFullName}...`
    });

    let liveNews: any[] = [];
    let techIndicators: any = null;

    try {
      liveNews = await CryptoNewsService.getNews(symbol, coinFullName);
      techIndicators = await TechnicalIndicatorsService.getIndicators(symbol, coinData.price);
      
      LogRepository.addLog(
        'success',
        `Retrieved ${liveNews.length} relevant news articles and completed indicator calculations (SMA20: $${techIndicators.sma20.toFixed(2)}, RSI14: ${techIndicators.rsi14.toFixed(1)}) for ${symbol}.`,
        'AI Engine'
      );
    } catch (e: any) {
      LoggerService.warning(`Failed to retrieve live news or indicators: ${e.message}`, 'AI Engine');
    }

    // -------------------------------------------------------------
    // PHASE 3: Select AI Provider & Load Prompts
    // -------------------------------------------------------------
    logProgress({
      step: 'ai-provider',
      progress: 45,
      message: '[Phase 3/4] Selecting active AI provider and loading prompt templates...'
    });

    const aiProviders = AIRepository.getProviders(false);
    // Prefer any enabled provider, or fall back to first provider
    const activeProvider = aiProviders.find(p => p.enabled) || aiProviders[0];

    if (!activeProvider) {
      const msg = 'No AI providers configured in the system. Please add an AI provider first.';
      LogRepository.addLog('error', msg, 'AI Engine');
      throw new Error(msg);
    }

    const apiKey = activeProvider.apiKey ? decrypt(activeProvider.apiKey) : '';
    const modelName = activeProvider.selectedModel || 'grok-4.3';

    LogRepository.addLog(
      'info', 
      `Selected AI Provider: ${activeProvider.provider} | Model: ${modelName}`, 
      'AI Engine'
    );

    // Load activeTopic
    let activeTopic: any = null;
    if (topic) {
      if (typeof topic === 'object' && topic.title) {
        activeTopic = topic;
      } else {
        const idNum = parseInt(topic as any);
        if (!isNaN(idNum)) {
          activeTopic = TopicRepository.getTopicById(idNum);
        }
      }
    }
    if (!activeTopic) {
      // Load the currently selected Topic from the database (prefer first uncompleted, or first topic overall)
      const topics = TopicRepository.getTopics();
      activeTopic = topics.find(t => !t.completed) || topics[0];
    }

    // Load dbTemplate
    let dbTemplate: any = null;
    if (templateId) {
      const idNum = parseInt(templateId);
      if (!isNaN(idNum)) {
        dbTemplate = TemplateRepository.getTemplate(idNum);
      } else {
        dbTemplate = TemplateRepository.getTemplateByName(templateId);
      }
    }
    if (!dbTemplate) {
      // Load currently selected Template (first available)
      const templates = TemplateRepository.getTemplates();
      dbTemplate = templates[0];
    }

    // MANDATORY INPUT CHECKS: If either Topic or Template is empty, stop generation and throw error.
    if (!activeTopic || !activeTopic.title || activeTopic.title.trim() === '') {
      const msg = 'Selected Topic is empty or not found. A valid Topic is a mandatory dynamic input for article generation.';
      LogRepository.addLog('error', msg, 'AI Engine');
      throw new Error(msg);
    }

    if (!dbTemplate || !dbTemplate.structure_instructions || dbTemplate.structure_instructions.trim() === '') {
      const msg = 'Selected Template is empty or not found. A valid Template is a mandatory dynamic input for article generation.';
      LogRepository.addLog('error', msg, 'AI Engine');
      throw new Error(msg);
    }

    // Get prompt manager content
    const prompts = PromptRepository.getPrompts();

    // Set variable replacements
    const templateVariables: Record<string, string> = {
      coin: coinFullName,
      symbol: symbol,
      price: `$${coinData.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      current_price: `$${coinData.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      change24h: `${coinData.change24h >= 0 ? '+' : ''}${coinData.change24h.toFixed(2)}%`,
      change_24h: `${coinData.change24h >= 0 ? '+' : ''}${coinData.change24h.toFixed(2)}%`,
      volume: `$${coinData.volume24h.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
      volume24h: `$${coinData.volume24h.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
      high24h: `$${coinData.high24h.toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
      low24h: `$${coinData.low24h.toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
      exchange: coinData.exchangeName,
      date: dateStr,
      time: timeStr,
      community: community,
      topic: activeTopic ? activeTopic.title : '',
      marketcap: coinData.marketCap ? `$${coinData.marketCap.toLocaleString()}` : 'Not Available',
      market_cap: coinData.marketCap ? `$${coinData.marketCap.toLocaleString()}` : 'Not Available',
      sma20: techIndicators?.sma20 ? `$${techIndicators.sma20.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Not Available',
      rsi14: techIndicators?.rsi14 ? techIndicators.rsi14.toFixed(1) : 'Not Available',
      support: techIndicators?.supportLevel ? `$${techIndicators.supportLevel.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Not Available',
      resistance: techIndicators?.resistanceLevel ? `$${techIndicators.resistanceLevel.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Not Available'
    };

    const replaceVars = (tmpl: string) => {
      let text = tmpl;
      for (const [k, v] of Object.entries(templateVariables)) {
        const reg = new RegExp(`{{\\s*${k}\\s*}}`, 'gi');
        text = text.replace(reg, v);
      }
      return text;
    };

    const stylePromptTemplate = prompts.find(p => p.name === 'Writing Style Prompt')?.content || 'Professional, objective, precise, and analytical with no speculative hype.';
    const formattingPromptTemplate = prompts.find(p => p.name === 'Formatting Prompt')?.content || 'Strict markdown layout including clear subheaders, bold keywords, and key stats tables.';
    const coverImagePromptTemplate = prompts.find(p => p.name === 'Cover Image Prompt')?.content || 'Generate a funny editorial cartoon cover. Comic newspaper style, bold outlines, vibrant colors, speech bubbles, funny facial expressions, large readable text headline.';
    const inlineImagePromptTemplate = prompts.find(p => p.name === 'Inline Image Prompt')?.content || 'A minimalist horizontal diagram displaying moving average crossovers and trading volume indicators.';
    const tagsPromptTemplate = prompts.find(p => p.name === 'Tags Prompt')?.content || 'crypto {{coin}} analysis trading finance {{community}}';

    const systemPromptTemplate = prompts.find(p => p.name === 'System Prompt')?.content || 'You are an expert financial journalist and cryptocurrency analyst. Maintain a highly professional tone.';
    const stylePrompt = replaceVars(stylePromptTemplate);
    const formattingPrompt = replaceVars(formattingPromptTemplate);
    const coverPromptRaw = replaceVars(coverImagePromptTemplate);
    const inlinePromptRaw = replaceVars(inlineImagePromptTemplate);
    const tagsPrompt = replaceVars(tagsPromptTemplate);

    logProgress({
      step: 'prompts-loaded',
      progress: 55,
      message: 'Prompt templates loaded and fully customized with verified real-time variables.',
      details: 'System instructions and template structures assembled successfully.'
    });

    // -------------------------------------------------------------
    // PHASE 4: AI Model Writes Article ONLY (Strictly using verified context)
    // -------------------------------------------------------------
    logProgress({
      step: 'ai-text-gen',
      progress: 60,
      message: `[Phase 4/4] Activating ${activeProvider.provider} to write article ONLY (using strictly verified data)...`
    });
    LogRepository.addLog('info', `Phase 4/4: Triggering model ${modelName} to write the article using verified numbers.`, 'AI Engine');

    let generatedJson: any;

    // Prepare live news context block
    let newsContextText = '';
    if (liveNews && liveNews.length > 0) {
      newsContextText = liveNews.map((n, idx) => {
        return `[Live Article Headline #${idx + 1}]
Source: ${n.source} (Date: ${n.publishedOn})
Title: ${n.title}
Factual Snippet: ${n.body}`;
      }).join('\n\n');
    } else {
      newsContextText = 'No recent verified cryptocurrency news reports found for this asset in the current block.';
    }

    // Prepare live technical indicators block
    let indicatorContextText = '';
    if (techIndicators) {
      indicatorContextText = `
- Current Factual Asset Price: $${coinData.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
- 24h Price Change Percentage: ${coinData.change24h >= 0 ? '+' : ''}${coinData.change24h.toFixed(2)}%
- 24h Trading Volume (USD): $${coinData.volume24h.toLocaleString(undefined, { maximumFractionDigits: 0 })}
- 24h Trading Range High: $${coinData.high24h.toLocaleString(undefined, { minimumFractionDigits: 2 })}
- 24h Trading Range Low: $${coinData.low24h.toLocaleString(undefined, { minimumFractionDigits: 2 })}
- 20-Day Simple Moving Average (SMA 20): $${techIndicators.sma20.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (The asset is trading ${coinData.price > techIndicators.sma20 ? 'ABOVE' : 'BELOW'} SMA 20, demonstrating a ${techIndicators.trend.toLowerCase()} trend)
- 14-Day Relative Strength Index (RSI 14): ${techIndicators.rsi14.toFixed(1)} (Indicating a "${techIndicators.rsiStatus}" market posture)
- Immediate Key Support Level: $${techIndicators.supportLevel.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
- Immediate Key Resistance Level: $${techIndicators.resistanceLevel.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
- 30-Day Historical High Boundary: $${techIndicators.recentHigh.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
- 30-Day Historical Low Boundary: $${techIndicators.recentLow.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
- Source Exchange / Index: ${coinData.exchangeName}`;
    } else {
      indicatorContextText = `
- Current Factual Asset Price: $${coinData.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
- 24h Price Change Percentage: ${coinData.change24h >= 0 ? '+' : ''}${coinData.change24h.toFixed(2)}%
- 24h Trading Volume (USD): $${coinData.volume24h.toLocaleString(undefined, { maximumFractionDigits: 0 })}
- 24h Trading Range High: $${coinData.high24h.toLocaleString(undefined, { minimumFractionDigits: 2 })}
- 24h Trading Range Low: $${coinData.low24h.toLocaleString(undefined, { minimumFractionDigits: 2 })}
- Source Exchange / Index: ${coinData.exchangeName}`;
    }

    // Build Prompt sections precisely following the requested strict order:
    // System Instructions -> Selected Topic -> Selected Template -> Current Market Data -> Generate the Article

    // Section 1: System Instructions
    const systemPrompt = `[SYSTEM INSTRUCTIONS]
Role: You are a professional financial editor and expert cryptocurrency analyst. Your sole purpose is to compile and write a high-quality analysis article.
Base System Instructions: ${replaceVars(systemPromptTemplate)}
Writing Style: ${stylePrompt}
Formatting: ${formattingPrompt}

CRITICAL RULES FOR ACCURACY AND COMPLIANCE:
1. You MUST ONLY use the real, verified prices, volumes, percentage changes, technical indicators, and news provided in the CURRENT MARKET DATA section.
2. Under NO circumstances are you allowed to invent, guess, estimate, or alter any numbers, prices, or statistics.
3. If a metric or a news item is "Not Available", you must explicitly state that it is currently unavailable, or omit it from the article. NEVER fabricate a placeholder value.
4. Do NOT act as a forecasting engine. Your mission is strictly writing, styling, and formatting the article based on verified facts.
5. Do NOT include any horizontal separator lines, hyphens blocks, dividers, or '---' markers inside the generated article body. Content sections must flow directly into each other using headings and paragraphs.`;

    // Section 2: Selected Topic
    const selectedTopic = `[SELECTED TOPIC]
Central Theme/Topic Focus: "${activeTopic.title}"
Category: ${activeTopic.category || 'Market Analysis'}
${activeTopic.promptOverride ? `Topic Specific Guidelines:\n${replaceVars(activeTopic.promptOverride)}` : ''}

Ensure the article's title, subtitles, arguments, and analysis are deeply structured around and explicitly centered on this topic theme. Do not write a generic summary; make this specific topic the absolute focal point of the article content.`;

    // Section 3: Selected Template
    const selectedTemplate = `[SELECTED TEMPLATE]
Template Name: ${dbTemplate.name}
Language: ${dbTemplate.language || 'en'}
Structure Instructions:
${replaceVars(dbTemplate.structure_instructions)}`;

    // Section 4: Current Market Data
    const currentMarketData = `[CURRENT MARKET DATA]
=== REAL-TIME FACTUAL MARKET CONTEXT (STRICT TRUTH) ===
- Target Asset: ${coinFullName} (${symbol})
- Live Price (USD): $${coinData.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
- 24h Price Change: ${coinData.change24h >= 0 ? '+' : ''}${coinData.change24h.toFixed(2)}%
- 24h Trading Volume (USD): $${coinData.volume24h.toLocaleString(undefined, { maximumFractionDigits: 0 })}
- 24h High (USD): $${coinData.high24h.toLocaleString(undefined, { minimumFractionDigits: 2 })}
- 24h Low (USD): $${coinData.low24h.toLocaleString(undefined, { minimumFractionDigits: 2 })}
- Active Exchange Feed: ${coinData.exchangeName}
- Market Cap (USD): ${coinData.marketCap ? '$' + coinData.marketCap.toLocaleString() : 'Not Available'}
- Circulating Supply: ${coinData.circulatingSupply ? coinData.circulatingSupply.toLocaleString() : 'Not Available'}

=== CALCULATED TECHNICAL INDICATORS (VERIFIED) ===
${indicatorContextText}

=== LATEST VERIFIED NEWS HEADLINES ===
${newsContextText}`;

    // Section 5: Generate the Article
    const languageInstruction = dbTemplate.language === 'ar'
      ? 'Write the entire article (title, subtitle, body content, and SEO title) in Arabic (اللغة العربية). All content, headings, metrics descriptions, and concluding thoughts must be written in high-quality Arabic.'
      : 'Write the entire article (title, subtitle, body content, and SEO title) in English.';

    const generateTheArticle = `[GENERATE THE ARTICLE]
Please write the article now. Ensure that all the following criteria are met perfectly:
1. Language requirement: ${languageInstruction}
2. Incorporate between 3 and 5 relevant tags: "${tagsPrompt}"
3. Generate detailed English text descriptions for the following images (do NOT generate HTML or SVG, just clear English text prompts for an AI image generation model):
   - Cover Image Prompt: base it on: "${coverPromptRaw}"
   - Inline Image Prompt: base it on: "${inlinePromptRaw}"

You MUST return your output strictly as a JSON object matching the following TypeScript schema:
{
  "title": "string",
  "subtitle": "string",
  "seoTitle": "string",
  "body": "string", // FULL markdown body including all requested sections and '[inline_image_1]'
  "tags": "string", // comma-separated tags
  "coverImagePrompt": "string", // specific text description for image generator
  "inlineImagePrompt": "string" // specific text description for image generator
}`;

    // Construct the final prompt exactly in this order: System Instructions -> Selected Topic -> Selected Template -> Current Market Data -> Generate the Article
    const userMessageContent = `
${selectedTopic}

=========================================

${selectedTemplate}

=========================================

${currentMarketData}

=========================================

${generateTheArticle}
`;


    try {
      // Handle standard API models (Grok, OpenAI, Anthropic, DeepSeek, OpenRouter)
      let url = activeProvider.baseUrl || '';
      if (!url) {
        if (activeProvider.provider === 'OpenAI') {
          url = 'https://api.openai.com/v1/chat/completions';
        } else if (activeProvider.provider === 'Grok (xAI)') {
          url = 'https://api.x.ai/v1/chat/completions';
        } else if (activeProvider.provider === 'DeepSeek') {
          url = 'https://api.deepseek.com/v1/chat/completions';
        } else if (activeProvider.provider === 'OpenRouter') {
          url = 'https://openrouter.ai/api/v1/chat/completions';
        }
      }

      let headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      };

      if (activeProvider.provider === 'OpenRouter') {
        headers['HTTP-Referer'] = 'https://ai.studio/build';
        headers['X-Title'] = 'Blurt publisher';
      }

      let requestBody: any = {
        model: modelName,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessageContent }
        ],
        temperature: activeProvider.temperature !== undefined ? activeProvider.temperature : 0.85,
        response_format: { type: 'json_object' }
      };

      if (activeProvider.provider === 'Claude (Anthropic)') {
        url = activeProvider.baseUrl || 'https://api.anthropic.com/v1/messages';
        headers = {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01'
        };
        requestBody = {
          model: modelName,
          system: systemPrompt,
          messages: [
            { role: 'user', content: userMessageContent + ' (Return raw JSON string)' }
          ],
          temperature: activeProvider.temperature !== undefined ? activeProvider.temperature : 0.85,
          max_tokens: 4000
        };
      }

      const res = await axios.post(url, requestBody, { headers, timeout: 35000 });
      let contentStr = '';
      if (activeProvider.provider === 'Claude (Anthropic)') {
        contentStr = res.data.content?.[0]?.text || '{}';
      } else {
        contentStr = res.data.choices?.[0]?.message?.content || '{}';
      }

      generatedJson = JSON.parse(contentStr);
    } catch (error: any) {
      const msg = `AI generation failed: ${error.message}`;
      LogRepository.addLog('error', msg, 'AI Engine');
      throw new Error(msg);
    }

    LogRepository.addLog('success', 'AI text content and structured article body successfully generated.', 'AI Engine');

    logProgress({
      step: 'images-gen',
      progress: 75,
      message: 'Article draft content generated. Launching specialized AI Image Generation Engine...'
    });

    // -------------------------------------------------------------
    // STEP 5: Generate Cover and Inline Images using Grok Imagine
    // -------------------------------------------------------------
    let coverImageUrl = '';
    let inlineImageUrl = '';
    const inlineImageUrls: string[] = [];

    // Check if Supabase storage is active
    const supabaseAccounts = SupabaseRepository.getAccounts(false);
    const defaultSupabase = supabaseAccounts.find(acc => acc.defaultAccount && acc.enabled) || supabaseAccounts.find(acc => acc.enabled);

    const isSupabaseEnabled = !!defaultSupabase;

    const generateAndUploadImage = async (promptText: string, filePrefix: string): Promise<string> => {
      const currentYear = "2026";
      let cleanedPrompt = promptText;
      
      // Sanitization step: strip any mention of newspaper headlines or text writing to prevent model from writing text
      cleanedPrompt = cleanedPrompt
        .replace(/large readable text headline/gi, "visually engaging composition without any written text or labels")
        .replace(/comic newspaper style/gi, "comic cartoon illustration style")
        .replace(/newspaper style/gi, "cartoon art style")
        .replace(/speech bubbles/gi, "cartoon characters with funny facial expressions")
        .replace(/text headline/gi, "art illustration focus");

      const finalImagePrompt = `${cleanedPrompt}\n\nCRITICAL NEGATIVE PARAMETERS: Do NOT write any letters, words, titles, labels, dates, or years (strictly avoid writing '2024' or '2025' or '2026' or any numbers as text). The image must be 100% purely visual and artistic without any text, letters, words, or numbers. Specific asset reference: ${symbol}, Theme: "${topic ? topic.title : 'General'}".`;

      // Main and Sole Image Generator: Grok Imagine (xAI)
      const providers = AIRepository.getProviders(false);
      const grokProvider = providers.find(p => p.provider === 'Grok (xAI)');
      const grokApiKey = grokProvider && grokProvider.apiKey ? decrypt(grokProvider.apiKey) : '';

      if (!grokApiKey) {
        const keyError = `Grok Imagine (xAI) API Key is not configured. Please go to Settings / AI Providers, add your xAI API key, and save.`;
        LogRepository.addLog('error', keyError, 'AI Engine');
        throw new Error(keyError);
      }

      try {
        LogRepository.addLog('info', `Attempting Grok Imagine generation (${filePrefix}): "${finalImagePrompt}"`, 'AI Engine');
        
        const aspect_ratio = filePrefix === 'cover' ? "4:3" : "1:1";
        
        const apiModel = 'grok-imagine-image';
        
        const response = await axios.post(
          'https://api.x.ai/v1/images/generations',
          {
            model: apiModel,
            prompt: finalImagePrompt,
            n: 1,
            aspect_ratio: aspect_ratio
          },
          {
            headers: {
              'Authorization': `Bearer ${grokApiKey}`,
              'Content-Type': 'application/json'
            },
            timeout: 45000
          }
        );

        const imageUrl = response.data.data?.[0]?.url;
        if (!imageUrl) {
          throw new Error("No image URL was returned in the Grok Imagine response payload.");
        }

        LogRepository.addLog('success', `Grok Imagine successfully generated image! Download URL retrieved.`, 'AI Engine');

        if (isSupabaseEnabled && defaultSupabase) {
          LogRepository.addLog('info', `Downloading Grok Imagine generated image for persistent Supabase upload...`, 'AI Engine');
          const downloadRes = await axios.get(imageUrl, { responseType: 'arraybuffer' });
          const buffer = Buffer.from(downloadRes.data);

          const client = StorageService.getClient(defaultSupabase.projectUrl, defaultSupabase.serviceRoleKey || defaultSupabase.anonKey);
          const filePath = `ai_generated/${filePrefix}_${timestamp}.png`;
          
          LogRepository.addLog('info', `Uploading Grok Imagine generated image to Supabase bucket: ${defaultSupabase.bucketName}...`, 'AI Engine');
          const publicUrl = await StorageService.uploadImage(client, defaultSupabase.bucketName, filePath, buffer, 'image/png');
          
          SupabaseRepository.updateAccount(defaultSupabase.id, {
            lastUpload: new Date().toISOString()
          });

          return publicUrl;
        } else {
          // If Supabase is disabled, return xAI CDN URL directly
          LogRepository.addLog('info', `Supabase is disabled. Returning Grok Imagine direct URL.`, 'AI Engine');
          return imageUrl;
        }
      } catch (error: any) {
        let errMsg = error.response?.data?.error?.message || error.message;
        if (error.response?.status === 403 || errMsg?.toLowerCase().includes('forbidden') || errMsg?.toLowerCase().includes('privileges') || errMsg?.toLowerCase().includes('access denied')) {
          errMsg = "Access Denied (403): Your xAI API Key does not have privileges to run image generation. Please ensure you have active billing credits on your xAI account at console.x.ai.";
        }
        const finalError = `Grok Imagine image generation failed: ${errMsg}`;
        LogRepository.addLog('error', finalError, 'AI Engine');
        throw new Error(finalError);
      }
    };

    // Combine the user's custom Style Template with the AI-generated subject/scene details for the article.
    // This guarantees that the user's selected style (e.g., Editorial Comic Cartoon) is strictly and consistently applied.
    let finalCoverPrompt = coverPromptRaw;
    let finalInlinePrompt = inlinePromptRaw;

    // Use cover style if defined
    if (dbTemplate && dbTemplate.style_description && dbTemplate.style_description.trim()) {
      const coverStyleDesc = dbTemplate.style_description.trim();
      LogRepository.addLog('info', `Using custom template cover image style: "${coverStyleDesc}"`, 'AI Engine');
      
      if (generatedJson.coverImagePrompt && generatedJson.coverImagePrompt.trim()) {
        finalCoverPrompt = `Artistic style of: ${coverStyleDesc}\n\nSubject matter to render: ${generatedJson.coverImagePrompt}`;
      } else {
        finalCoverPrompt = `Artistic style of: ${coverStyleDesc}\n\nSubject matter to render: ${coverPromptRaw}`;
      }
    } else {
      if (generatedJson.coverImagePrompt && generatedJson.coverImagePrompt.trim()) {
        finalCoverPrompt = `${coverPromptRaw}\n\nSubject matter to render: ${generatedJson.coverImagePrompt}`;
      }
    }

    // Use inline style if defined, with a smart fallback to cover style
    const inlineStyleDesc = (dbTemplate && dbTemplate.inline_style_description && dbTemplate.inline_style_description.trim())
      ? dbTemplate.inline_style_description.trim()
      : (dbTemplate && dbTemplate.style_description && dbTemplate.style_description.trim() ? dbTemplate.style_description.trim() : null);

    if (inlineStyleDesc) {
      LogRepository.addLog('info', `Using custom template inline image style: "${inlineStyleDesc}"`, 'AI Engine');
      if (generatedJson.inlineImagePrompt && generatedJson.inlineImagePrompt.trim()) {
        finalInlinePrompt = `Artistic style of: ${inlineStyleDesc}\n\nSubject matter to render: ${generatedJson.inlineImagePrompt}`;
      } else {
        finalInlinePrompt = `Artistic style of: ${inlineStyleDesc}\n\nSubject matter to render: ${inlinePromptRaw}`;
      }
    } else {
      if (generatedJson.inlineImagePrompt && generatedJson.inlineImagePrompt.trim()) {
        finalInlinePrompt = `${inlinePromptRaw}\n\nSubject matter to render: ${generatedJson.inlineImagePrompt}`;
      }
    }

    // Generate Cover Image
    coverImageUrl = await generateAndUploadImage(finalCoverPrompt, 'cover');

    // Generate Inline Image (Actual real chart instead of slop)
    if (presetChartImageUrl) {
      LogRepository.addLog('info', `Using preset chart screenshot image provided from frontend client: ${presetChartImageUrl}`, 'AI Engine');
      inlineImageUrl = presetChartImageUrl;
    } else {
      LogRepository.addLog('info', `No preset chart screenshot image provided. Generating real-time candlestick SVG fallback from Binance data...`, 'AI Engine');
      inlineImageUrl = await AIEngineService.generateFallbackSvgChart(symbol, defaultSupabase);
    }
    inlineImageUrls.push(inlineImageUrl);

    logProgress({
      step: 'assembling',
      progress: 90,
      message: 'Images processed. Assembling finalized Markdown drafts and calculations...'
    });

    // -------------------------------------------------------------
    // STEP 6: Assemble final Markdown and calculate stats
    // -------------------------------------------------------------
    let markdownBody = generatedJson.body || '';

    // Strip any occurrences of [inline_image_2] from the article body to prevent it from appearing as raw text
    markdownBody = markdownBody.replace(/\[inline_image_2\]/gi, '');
    
    // Replace inline image placeholder with actual rendered inline image markdown
    if (markdownBody.includes('[inline_image_1]')) {
      markdownBody = markdownBody.replace('[inline_image_1]', `\n\n![Market Momentum Technical Diagram](${inlineImageUrl})\n\n`);
    } else {
      markdownBody = markdownBody + `\n\n![Market Momentum Technical Diagram](${inlineImageUrl})\n`;
    }

    // Add cover image at the very top of the markdown if requested or as a standard header
    const completeBody = `![Article Cover Banner](${coverImageUrl})\n\n${markdownBody}`;

    // Word and Token estimations
    const wordCount = completeBody.split(/\s+/).filter(Boolean).length;
    const estReadingTime = Math.max(1, Math.round(wordCount / 225)); // average reading speed 225 wpm
    const tokenUsage = Math.round(wordCount * 1.35 + systemPrompt.length / 4);

    const rawTitle = generatedJson.title || `Comprehensive ${symbol} Technical Analysis`;
    const rawSubtitle = generatedJson.subtitle || `A professional examination of $${coinData.price} metrics`;
    const rawSeoTitle = generatedJson.seoTitle || `${symbol} Market Outlook`;

    const draftData = {
      title: rawTitle.replace(/^#+\s*/, ''),
      subtitle: rawSubtitle.replace(/^#+\s*/, ''),
      seoTitle: rawSeoTitle.replace(/^#+\s*/, ''),
      coinName: coinFullName,
      currentPrice: `$${coinData.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
      change24h: `${coinData.change24h >= 0 ? '+' : ''}${coinData.change24h.toFixed(2)}%`,
      volume24h: `$${coinData.volume24h.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
      body: completeBody,
      tags: generatedJson.tags || tagsPrompt || 'crypto, market-update',
      category: topic && topic.category ? topic.category : 'Market Analysis',
      coverImageUrl: coverImageUrl,
      inlineImageUrls: inlineImageUrls,
      tokenUsage: tokenUsage,
      wordCount: wordCount,
      estReadingTime: estReadingTime
    };

    // Save draft persistently in database
    const newDraftId = DraftsRepository.addDraft(draftData);

    LogRepository.addLog(
      'success', 
      `Saved generated article as dynamic Draft ID: ${newDraftId} ("${draftData.title}")`, 
      'AI Engine'
    );

    logProgress({
      step: 'completed',
      progress: 100,
      message: 'Article generation workflow successfully completed!',
      details: `Generated draft ID: ${newDraftId}`
    });

    return {
      id: newDraftId,
      ...draftData
    };
  }

  /**
   * Use Grok model to analyze the style of an uploaded reference image and return a style prompt.
   */
  static async analyzeImageStyle(imageBuffer: Buffer, mimeType: string): Promise<string> {
    const aiProviders = AIRepository.getProviders(false);
    const activeProvider = aiProviders.find(p => p.enabled) || aiProviders[0];
    
    if (!activeProvider) {
      return 'Modern clean cartoon illustration style.';
    }

    const apiKey = activeProvider.apiKey ? decrypt(activeProvider.apiKey) : '';
    const prompt = `Analyze the artistic style, medium, color palette, lighting, texture, mood, and compositional techniques of this image.
Write a detailed, concise (2-4 sentences) description of this style in English.
This description will be appended to text-to-image prompts to generate new, different images in the EXACT SAME visual style.
Focus purely on stylistic traits (e.g., "Minimalist 3D render with soft pastel lighting, clay textures, and isometric composition"), NOT on the specific subjects inside this specific image.
Do not include any introductory or concluding text; return only the style description itself.`;

    if (activeProvider.provider === 'Grok (xAI)') {
      if (!apiKey) {
        return 'Modern clean cartoon illustration style.';
      }
      try {
        const url = activeProvider.baseUrl || 'https://api.x.ai/v1/chat/completions';
        const base64Image = imageBuffer.toString('base64');
        const res = await axios.post(url, {
          model: activeProvider.selectedModel || 'grok-2-vision',
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                {
                  type: 'image_url',
                  image_url: {
                    url: `data:${mimeType};base64,${base64Image}`
                  }
                }
              ]
            }
          ],
          temperature: 0.5,
          max_tokens: 150
        }, {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          },
          timeout: 15000
        });

        const resultText = res.data.choices?.[0]?.message?.content || '';
        if (resultText.trim()) {
          return resultText.trim();
        }
      } catch (err: any) {
        LoggerService.error(`Grok style analysis failed, using fallback: ${err.message}`);
      }
    }

    return 'Modern clean cartoon illustration style.';
  }

  /**
   * Generates a styled image using Grok Imagine.
   * Consolidates custom style prompt description + optional coin symbol & subject prompt.
   */
  static async generateStyledImage(
    styleDescription: string,
    subjectPrompt: string,
    symbol: string,
    topicTitle?: string,
    aspectRatio: string = "1:1"
  ): Promise<string> {
    const timestamp = Math.floor(Date.now() / 1000);
    const supabaseAccounts = SupabaseRepository.getAccounts(false);
    const defaultSupabase = supabaseAccounts.find(acc => acc.defaultAccount && acc.enabled) || supabaseAccounts.find(acc => acc.enabled);
    const isSupabaseEnabled = !!defaultSupabase;

    let finalPrompt = `Artistic style of: ${styleDescription}\n\nSubject matter to render: ${subjectPrompt}`;
    
    // Sanitization step: strip any mention of newspaper headlines or text writing to prevent model from writing text
    finalPrompt = finalPrompt
      .replace(/large readable text headline/gi, "visually engaging composition without any written text or labels")
      .replace(/comic newspaper style/gi, "comic cartoon illustration style")
      .replace(/newspaper style/gi, "cartoon art style")
      .replace(/speech bubbles/gi, "cartoon characters with funny facial expressions")
      .replace(/text headline/gi, "art illustration focus");

    const finalImagePrompt = `${finalPrompt}\n\nCRITICAL NEGATIVE PARAMETERS: Do NOT write any letters, words, titles, labels, dates, or years (strictly avoid writing '2024' or '2025' or '2026' or any numbers as text). The image must be 100% purely visual and artistic without any text, letters, words, or numbers. Specific asset reference: ${symbol}, Theme: "${topicTitle || 'General'}".`;

    const providers = AIRepository.getProviders(false);
    const grokProvider = providers.find(p => p.provider === 'Grok (xAI)');
    const grokApiKey = grokProvider && grokProvider.apiKey ? decrypt(grokProvider.apiKey) : '';

    if (!grokApiKey) {
      const keyError = `Grok Imagine (xAI) API Key is not configured. Please go to Settings / AI Providers, add your xAI API key, and save.`;
      LogRepository.addLog('error', keyError, 'AI Engine');
      throw new Error(keyError);
    }

    try {
      LogRepository.addLog('info', `Attempting Grok Imagine custom style generation: "${finalImagePrompt}"`, 'AI Engine');
      
      const response = await axios.post(
        'https://api.x.ai/v1/images/generations',
        {
          model: 'grok-imagine-image',
          prompt: finalImagePrompt,
          n: 1,
          aspect_ratio: aspectRatio
        },
        {
          headers: {
            'Authorization': `Bearer ${grokApiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 45000
        }
      );

      const imageUrl = response.data.data?.[0]?.url;
      if (!imageUrl) {
        throw new Error("No image URL was returned in the Grok Imagine response payload.");
      }

      LogRepository.addLog('success', `Grok Imagine successfully generated styled image!`, 'AI Engine');

      if (isSupabaseEnabled && defaultSupabase) {
        LogRepository.addLog('info', `Downloading Grok Imagine generated image for persistent Supabase upload...`, 'AI Engine');
        const downloadRes = await axios.get(imageUrl, { responseType: 'arraybuffer' });
        const buffer = Buffer.from(downloadRes.data);

        const client = StorageService.getClient(defaultSupabase.projectUrl, defaultSupabase.serviceRoleKey || defaultSupabase.anonKey);
        const filePath = `ai_generated/custom_styled_${timestamp}.png`;
        
        LogRepository.addLog('info', `Uploading generated styled image to Supabase bucket: ${defaultSupabase.bucketName}...`, 'AI Engine');
        const publicUrl = await StorageService.uploadImage(client, defaultSupabase.bucketName, filePath, buffer, 'image/png');
        
        SupabaseRepository.updateAccount(defaultSupabase.id, {
          lastUpload: new Date().toISOString()
        });

        return publicUrl;
      } else {
        LogRepository.addLog('info', `Supabase is disabled. Returning Grok Imagine direct URL.`, 'AI Engine');
        return imageUrl;
      }
    } catch (error: any) {
      let errMsg = error.response?.data?.error?.message || error.message;
      if (error.response?.status === 403 || errMsg?.toLowerCase().includes('forbidden') || errMsg?.toLowerCase().includes('privileges') || errMsg?.toLowerCase().includes('access denied')) {
        errMsg = "Access Denied (403): Your xAI API Key does not have privileges to run image generation. Please ensure you have active billing credits on your xAI account at console.x.ai.";
      }
      const finalError = `Grok Imagine style image generation failed: ${errMsg}`;
      LogRepository.addLog('error', finalError, 'AI Engine');
      throw new Error(finalError);
    }
  }

  /**
   * Generates a beautiful professional TradingView-style candlestick PNG chart using live exchange data and uploads it to Supabase.
   */
  static async generateFallbackSvgChart(symbol: string, defaultSupabase: any): Promise<string> {
    const targetSymbol = (symbol || 'BTC').toUpperCase();

    // 1. Detect selected exchange from API Providers
    let exchangeName = 'Binance';
    try {
      const providers = ApiRepository.getProviders(false);
      const activeProvider = providers.find(p => p.enabled && (p.name.toLowerCase().includes('binance') || p.name.toLowerCase().includes('gate')));
      if (activeProvider) {
        exchangeName = activeProvider.name.toLowerCase().includes('gate') ? 'Gate.io' : 'Binance';
      }
    } catch (dbErr: any) {
      LoggerService.error(`Failed to read API Providers from DB: ${dbErr.message}. Defaulting to Binance.`);
    }

    // 2. Fetch real OHLC (1D) candlesticks directly from exchange API
    let klines: any[] = [];
    try {
      if (exchangeName === 'Gate.io') {
        LoggerService.info(`[Chart Capture Engine] Fetching 1D candlesticks from Gate.io for ${targetSymbol}_USDT`, 'AI Engine');
        const response = await axios.get('https://api.gateio.ws/api/v4/spot/candlesticks', {
          params: {
            currency_pair: `${targetSymbol}_USDT`,
            interval: '1d',
            limit: 50
          },
          timeout: 10000
        });
        klines = response.data;
      } else {
        LoggerService.info(`[Chart Capture Engine] Fetching 1D candlesticks from Binance for ${targetSymbol}USDT`, 'AI Engine');
        const response = await axios.get('https://api.binance.com/api/v3/klines', {
          params: {
            symbol: `${targetSymbol}USDT`,
            interval: '1d',
            limit: 50
          },
          timeout: 10000
        });
        klines = response.data;
      }
    } catch (fetchErr: any) {
      const errMsg = fetchErr.response?.data?.message || fetchErr.message;
      throw new Error(`Failed to download live market data from ${exchangeName} for ${targetSymbol}: ${errMsg}`);
    }

    if (!Array.isArray(klines) || klines.length === 0) {
      throw new Error(`Exchange ${exchangeName} returned an empty or invalid kline dataset for ${targetSymbol}`);
    }

    // 3. Parse candle data according to the exchange format
    let parsedCandles: Array<{ time: number; open: number; high: number; low: number; close: number; volume: number; ma9?: number | null }> = [];
    
    if (exchangeName === 'Gate.io') {
      // Gate.io: [ "timestamp", "volume", "close", "high", "low", "open", "amount" ]
      parsedCandles = klines.map((k: any) => ({
        time: parseInt(k[0], 10) * 1000,
        volume: parseFloat(k[1]),
        close: parseFloat(k[2]),
        high: parseFloat(k[3]),
        low: parseFloat(k[4]),
        open: parseFloat(k[5]),
      }));
    } else {
      // Binance: [ openTime, open, high, low, close, volume, closeTime, ... ]
      parsedCandles = klines.map((k: any) => ({
        time: parseInt(k[0], 10),
        open: parseFloat(k[1]),
        high: parseFloat(k[2]),
        low: parseFloat(k[3]),
        close: parseFloat(k[4]),
        volume: parseFloat(k[5]),
      }));
    }

    // Sort chronologically
    parsedCandles.sort((a, b) => a.time - b.time);

    // 4. Calculate MA9 (9-period Simple Moving Average)
    for (let i = 0; i < parsedCandles.length; i++) {
      if (i >= 8) {
        const slice = parsedCandles.slice(i - 8, i + 1);
        const sum = slice.reduce((acc, c) => acc + c.close, 0);
        parsedCandles[i].ma9 = sum / 9;
      } else {
        parsedCandles[i].ma9 = null;
      }
    }

    // Determine bounds and price ranges
    const highs = parsedCandles.map(p => p.high);
    const lows = parsedCandles.map(p => p.low);
    const ma9Values = parsedCandles.map(p => p.ma9).filter(v => v !== null && v !== undefined) as number[];

    let absoluteMinPrice = Math.min(...lows);
    let absoluteMaxPrice = Math.max(...highs);
    if (ma9Values.length > 0) {
      absoluteMinPrice = Math.min(absoluteMinPrice, ...ma9Values);
      absoluteMaxPrice = Math.max(absoluteMaxPrice, ...ma9Values);
    }

    const priceDiff = absoluteMaxPrice - absoluteMinPrice || 1;
    const minPrice = absoluteMinPrice - priceDiff * 0.05;
    const maxPrice = absoluteMaxPrice + priceDiff * 0.05;
    const priceRange = maxPrice - minPrice;

    const maxVolume = Math.max(...parsedCandles.map(p => p.volume)) || 1;

    // SVG Dimensions
    const width = 1000;
    const height = 600;
    const leftPadding = 40;
    const rightPadding = 100;
    const topPadding = 70;
    const bottomPadding = 60;

    const chartWidth = width - leftPadding - rightPadding; // 860px
    const chartHeight = 350;
    const volumeHeight = 90;
    const volumeYStart = 430;

    const spacing = chartWidth / parsedCandles.length;
    const candleWidth = spacing * 0.7;

    // Render Grid Lines & Axis Labels
    let gridLinesSvg = '';
    const gridLevels = 6;
    for (let i = 0; i < gridLevels; i++) {
      const ratio = i / (gridLevels - 1);
      const price = maxPrice - ratio * priceRange;
      const y = topPadding + ratio * chartHeight;
      
      gridLinesSvg += `<line x1="${leftPadding}" y1="${y}" x2="${width - rightPadding}" y2="${y}" stroke="#1f222e" stroke-dasharray="3 3" stroke-width="1" />`;
      gridLinesSvg += `<text x="${width - rightPadding + 10}" y="${y + 4}" fill="#707a8a" font-size="11" font-family="'Inter', sans-serif" font-weight="500">${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</text>`;
    }

    // Render Time Grid & Labels
    let timeGridSvg = '';
    parsedCandles.forEach((p, idx) => {
      if (idx % 10 === 0) {
        const x = leftPadding + idx * spacing + spacing / 2;
        timeGridSvg += `<line x1="${x}" y1="${topPadding}" x2="${x}" y2="${volumeYStart + volumeHeight}" stroke="#1f222e" stroke-dasharray="3 3" stroke-width="1" />`;
        
        const dateObj = new Date(p.time);
        const dateStr = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        timeGridSvg += `<text x="${x}" y="${volumeYStart + volumeHeight + 20}" fill="#707a8a" font-size="11" font-family="'Inter', sans-serif" font-weight="500" text-anchor="middle">${dateStr}</text>`;
      }
    });

    // Render Volume Bars
    let volumeBarsSvg = '';
    parsedCandles.forEach((p, idx) => {
      const x = leftPadding + idx * spacing + spacing / 2;
      const isBullish = p.close >= p.open;
      const color = isBullish ? '#26a69a' : '#ef5350';
      const vHeight = (p.volume / maxVolume) * volumeHeight;
      const yVolume = volumeYStart + volumeHeight - vHeight;
      
      volumeBarsSvg += `<rect x="${x - candleWidth / 2}" y="${yVolume}" width="${candleWidth}" height="${vHeight}" fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-opacity="0.4" stroke-width="1" rx="1" />`;
    });

    // Render Candlesticks
    let candlestickWicksSvg = '';
    let candlestickBodiesSvg = '';
    parsedCandles.forEach((p, idx) => {
      const x = leftPadding + idx * spacing + spacing / 2;
      const yOpen = topPadding + (1 - (p.open - minPrice) / priceRange) * chartHeight;
      const yClose = topPadding + (1 - (p.close - minPrice) / priceRange) * chartHeight;
      const yHigh = topPadding + (1 - (p.high - minPrice) / priceRange) * chartHeight;
      const yLow = topPadding + (1 - (p.low - minPrice) / priceRange) * chartHeight;

      const isBullish = p.close >= p.open;
      const color = isBullish ? '#26a69a' : '#ef5350';

      // Draw Wick
      candlestickWicksSvg += `<line x1="${x}" y1="${yHigh}" x2="${x}" y2="${yLow}" stroke="${color}" stroke-width="1.5" stroke-linecap="round" />`;
      
      // Draw Body
      const bodyY = Math.min(yOpen, yClose);
      const bodyH = Math.max(2, Math.abs(yClose - yOpen));
      candlestickBodiesSvg += `<rect x="${x - candleWidth / 2}" y="${bodyY}" width="${candleWidth}" height="${bodyH}" fill="${color}" stroke="${color}" stroke-width="1" rx="1.5" />`;
    });

    // Render MA9 line
    let ma9Points = '';
    parsedCandles.forEach((p, idx) => {
      if (p.ma9 !== null && p.ma9 !== undefined) {
        const x = leftPadding + idx * spacing + spacing / 2;
        const y = topPadding + (1 - (p.ma9 - minPrice) / priceRange) * chartHeight;
        ma9Points += `${x},${y} `;
      }
    });
    let ma9Svg = '';
    if (ma9Points.trim()) {
      ma9Svg = `<polyline points="${ma9Points.trim()}" fill="none" stroke="#2196f3" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />`;
    }

    // Formulate Header elements
    const latestCandle = parsedCandles[parsedCandles.length - 1];
    const currentPriceStr = latestCandle.close.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const datasetHighStr = Math.max(...highs).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const datasetLowStr = Math.min(...lows).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const lastIsUp = latestCandle.close >= latestCandle.open;
    const priceColor = lastIsUp ? '#26a69a' : '#ef5350';

    const headerSvg = `
      <!-- Pair & exchange metadata -->
      <text x="40" y="38" fill="#ffffff" font-size="20" font-family="'Inter', system-ui, sans-serif" font-weight="800" letter-spacing="-0.5">${targetSymbol}/USDT</text>
      
      <rect x="165" y="21" width="30" height="20" fill="#2196f3" fill-opacity="0.15" rx="3" />
      <text x="180" y="35" fill="#2196f3" font-size="11" font-family="'Inter', system-ui, sans-serif" font-weight="bold" text-anchor="middle">1D</text>
      
      <text x="210" y="35" fill="#848e9c" font-size="13" font-family="'Inter', system-ui, sans-serif" font-weight="500">${exchangeName}</text>

      <!-- Technical Indicator Indicator label -->
      <rect x="40" y="85" width="60" height="18" fill="#2196f3" fill-opacity="0.1" rx="3" />
      <text x="70" y="98" fill="#2196f3" font-size="10" font-family="'Inter', system-ui, sans-serif" font-weight="bold" text-anchor="middle">MA (9)</text>
      <text x="110" y="98" fill="#ffffff" font-size="11" font-family="'Inter', system-ui, sans-serif" font-weight="bold">${latestCandle.ma9 ? latestCandle.ma9.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'N/A'}</text>

      <!-- Live Price / Stats Header Panel -->
      <text x="440" y="35" fill="#848e9c" font-size="12" font-family="'Inter', system-ui, sans-serif" font-weight="bold">LAST PRICE: <tspan fill="${priceColor}" font-weight="800" font-size="16">$${currentPriceStr}</tspan></text>
      <text x="650" y="35" fill="#848e9c" font-size="12" font-family="'Inter', system-ui, sans-serif" font-weight="bold">HIGH: <tspan fill="#ffffff" font-weight="800">$${datasetHighStr}</tspan></text>
      <text x="800" y="35" fill="#848e9c" font-size="12" font-family="'Inter', system-ui, sans-serif" font-weight="bold">LOW: <tspan fill="#ffffff" font-weight="800">$${datasetLowStr}</tspan></text>
    `;

    // Final SVG compilation
    const svgString = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background-color: #0c0f12; font-family: 'Inter', system-ui, sans-serif;">
      <!-- Dark canvas background -->
      <rect width="${width}" height="${height}" fill="#0c0f12" />
      
      <!-- Grid backdrop -->
      ${gridLinesSvg}
      ${timeGridSvg}
      
      <!-- Outline Panels -->
      <rect x="${leftPadding}" y="${topPadding}" width="${chartWidth}" height="${chartHeight}" fill="none" stroke="#1f2230" stroke-width="1.5" />
      <rect x="${leftPadding}" y="${volumeYStart}" width="${chartWidth}" height="${volumeHeight}" fill="none" stroke="#1f2230" stroke-width="1.5" />
      
      <!-- Volumeric Chart -->
      ${volumeBarsSvg}
      
      <!-- Candlestick chart -->
      ${candlestickWicksSvg}
      ${candlestickBodiesSvg}
      
      <!-- Simple moving average indicator -->
      ${ma9Svg}
      
      <!-- Dynamic header metrics -->
      ${headerSvg}
    </svg>
    `.trim();

    // 5. Convert SVG to high-quality PNG using `@resvg/resvg-js`
    LoggerService.info(`[Chart Capture Engine] Compiling TradingView SVG to high-quality PNG image via Resvg...`, 'AI Engine');
    let pngBuffer: Buffer;
    try {
      const resvg = new Resvg(svgString, {
        background: '#0c0f12',
        fitTo: {
          mode: 'width',
          value: 1200 // 1200px wide high-resolution output
        }
      });
      const rendered = resvg.render();
      pngBuffer = rendered.asPng();
    } catch (renderErr: any) {
      throw new Error(`Failed to capture and compile chart PNG: ${renderErr.message}`);
    }

    // 6. Upload the PNG image automatically to Supabase storage or save locally as fallback
    if (defaultSupabase) {
      LoggerService.info(`[Chart Capture Engine] Uploading real-time PNG chart image to Supabase Storage account...`, 'AI Engine');
      try {
        const client = StorageService.getClient(defaultSupabase.projectUrl, defaultSupabase.serviceRoleKey || defaultSupabase.anonKey);
        const filePath = `charts/chart_${targetSymbol.toLowerCase()}_${Date.now()}.png`;
        const publicUrl = await StorageService.uploadImage(client, defaultSupabase.bucketName, filePath, pngBuffer, 'image/png');
        
        LoggerService.success(`[Chart Capture Engine] Upload successful! Chart public URL: ${publicUrl}`, 'AI Engine');
        return publicUrl;
      } catch (uploadErr: any) {
        throw new Error(`Failed to upload captured chart PNG to Supabase Storage: ${uploadErr.message}`);
      }
    } else {
      LoggerService.info(`[Chart Capture Engine] Supabase is not configured. Saving chart locally...`, 'AI Engine');
      try {
        const filename = `chart_${targetSymbol.toLowerCase()}_${Date.now()}.png`;
        const chartsDir = path.join(process.cwd(), 'charts');
        if (!fs.existsSync(chartsDir)) {
          fs.mkdirSync(chartsDir, { recursive: true });
        }
        const localFilePath = path.join(chartsDir, filename);
        fs.writeFileSync(localFilePath, pngBuffer);
        LoggerService.success(`[Chart Capture Engine] Local chart saved! URL: /charts/${filename}`, 'AI Engine');
        return `/charts/${filename}`;
      } catch (saveErr: any) {
        throw new Error(`Failed to save generated chart PNG locally: ${saveErr.message}`);
      }
    }
  }
}

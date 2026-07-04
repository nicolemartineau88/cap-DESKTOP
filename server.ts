/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { initDatabase, closeDatabase } from './src/database/db.ts';
import { LoggerService } from './src/services/logger.ts';
import { DatabaseSyncService } from './src/services/DatabaseSyncService.ts';
import {
  SettingsRepository,
  ApiRepository,
  AIRepository,
  PromptRepository,
  BlurtRepository,
  SupabaseRepository,
  SchedulerRepository,
  LogRepository,
  DraftsRepository,
  PublishingHistoryRepository,
  PublishingQueueRepository,
  TopicRepository,
  TemplateRepository
} from './src/database/repositories.ts';
import { BackupService } from './src/services/backup.ts';
import { ApiProviderService } from './src/services/ApiProviderService.ts';
import { MarketDataService } from './src/services/MarketDataService.ts';
import { ProviderHealthMonitor } from './src/services/ProviderHealthMonitor.ts';
import { AIProviderService } from './src/services/AIProviderService.ts';
import { PromptService } from './src/services/PromptService.ts';
import { BlurtService } from './src/services/BlurtService.ts';
import { StorageService } from './src/services/StorageService.ts';
import { AIEngineService } from './src/services/AIEngineService.ts';
import { PublishingService } from './src/services/PublishingService.ts';
import { SchedulerEngine } from './src/services/SchedulerEngine.ts';
import multer from 'multer';
import axios from 'axios';

async function startServer() {
  // Pull latest SQLite database from Supabase Cloud Storage if credentials are configured
  try {
    await DatabaseSyncService.pullDatabase();
  } catch (error: any) {
    LoggerService.error(`Failed to sync database from cloud storage: ${error.message}`);
  }

  // Initialize SQLite Connection
  try {
    initDatabase();
    LoggerService.success('SQLite Database successfully initialized.');
    
    // Start background Scheduler Engine daemon
    SchedulerEngine.start();
  } catch (error: any) {
    LoggerService.error(`Failed to initialize SQLite: ${error.message}`);
  }

  LoggerService.info('Starting Crypto Auto Publisher backend server...');

  // Ensure local charts folder exists for server-side chart fallbacks/local storage
  // In production, we use the writeable user data directory instead of process.cwd()
  const baseDir = process.env.USER_DATA_PATH || process.cwd();
  const chartsDir = path.join(baseDir, 'charts');
  if (!fs.existsSync(chartsDir)) {
    fs.mkdirSync(chartsDir, { recursive: true });
  }

  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // Serve local chart image files statically
  app.use('/charts', express.static(chartsDir));

  const upload = multer({
    limits: { fileSize: 20 * 1024 * 1024 } // 20 MB size limit
  });

  // Standard security and CORS headers
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
    next();
  });

  // Automatic Cloud Sync middleware for database changes
  app.use((req, res, next) => {
    res.on('finish', () => {
      if (['POST', 'PUT', 'DELETE'].includes(req.method) && !req.path.startsWith('/api/backups')) {
        DatabaseSyncService.triggerSync();
      }
    });
    next();
  });

  // GET /api/health - Strict Requirement
  app.get('/api/health', (req, res) => {
    res.json({
      applicationName: 'Crypto Auto Publisher',
      version: '1.0.0',
      status: 'healthy',
      timestamp: new Date().toISOString(),
    });
  });

  // ==========================================
  // PHASE 3 — DATABASE & REPOSITORY API ROUTES
  // ==========================================

  // Settings API
  app.get('/api/settings', (req, res) => {
    try {
      const settings = SettingsRepository.getSettings();
      res.json(settings);
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve settings: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve settings', details: error.message });
    }
  });

  app.put('/api/settings', (req, res) => {
    try {
      const success = SettingsRepository.updateSettings(req.body);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to update settings: ${error.message}`);
      res.status(500).json({ error: 'Failed to update settings', details: error.message });
    }
  });

  // Updates & Auto-Update Architecture Check
  app.get('/api/updates/check', (req, res) => {
    try {
      res.json({
        currentVersion: '1.0.0',
        latestVersion: '1.0.0',
        updateAvailable: false,
        releaseNotes: 'Production-ready stable version releases are now live with automated SQLite WAL configurations, robust child-process threading, and advanced asset builders.',
        checkTimestamp: new Date().toISOString()
      });
    } catch (error: any) {
      LoggerService.error(`Failed to execute update architecture check: ${error.message}`);
      res.status(500).json({ error: 'Failed to verify updates', details: error.message });
    }
  });

  // API Providers
  app.get('/api/api-providers', (req, res) => {
    try {
      const providers = ApiRepository.getProviders(true);
      res.json(providers);
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve api providers: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve api providers', details: error.message });
    }
  });

  app.put('/api/api-providers/:name', (req, res) => {
    try {
      const { name } = req.params;
      const success = ApiRepository.updateProvider(name, req.body);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to update api provider: ${error.message}`);
      res.status(500).json({ error: 'Failed to update api provider', details: error.message });
    }
  });

  app.post('/api/api-providers/:name/test', async (req, res) => {
    try {
      const { name } = req.params;
      const { apiKey, apiSecret } = req.body;
      const result = await ApiProviderService.verifyAndTest(name, apiKey, apiSecret);
      res.json(result);
    } catch (error: any) {
      LoggerService.error(`Failed to test connection for api provider ${req.params.name}: ${error.message}`);
      res.status(500).json({ error: 'Failed to test connection', details: error.message });
    }
  });

  app.get('/api/market-data', async (req, res) => {
    try {
      const fresh = req.query.fresh === 'true';
      const prices = await MarketDataService.getPrices(fresh);
      res.json({
        success: true,
        activeProvider: MarketDataService.getActiveProvider(),
        timestamp: new Date().toISOString(),
        prices
      });
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve cryptocurrency market data: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve market data', details: error.message });
    }
  });

  app.get('/api/market-data/klines', async (req, res) => {
    try {
      const symbol = (req.query.symbol as string || 'BTC').toUpperCase();
      const interval = (req.query.interval as string || '1h');
      const limit = parseInt(req.query.limit as string || '50', 10);
      
      const tradingPair = `${symbol}USDT`;
      LoggerService.info(`Fetching Binance klines proxy for ${tradingPair} (interval: ${interval}, limit: ${limit})`);
      
      const response = await axios.get(`https://api.binance.com/api/v3/klines`, {
        params: {
          symbol: tradingPair,
          interval,
          limit
        },
        timeout: 8000
      });
      
      res.json({
        success: true,
        data: response.data
      });
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve Binance klines proxy: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve kline data from Binance', details: error.message });
    }
  });

  app.get('/api/provider-health', (req, res) => {
    try {
      const health = ProviderHealthMonitor.getHealthStatus();
      res.json(health);
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve provider health status: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve provider health status', details: error.message });
    }
  });

  // AI Providers
  app.get('/api/ai-providers', (req, res) => {
    try {
      const providers = AIProviderService.getProviders(true);
      res.json(providers);
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve ai providers: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve ai providers', details: error.message });
    }
  });

  app.put('/api/ai-providers/:provider', (req, res) => {
    try {
      const { provider } = req.params;
      const success = AIProviderService.updateProvider(provider, req.body);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to update ai provider: ${error.message}`);
      res.status(500).json({ error: 'Failed to update ai provider', details: error.message });
    }
  });

  app.delete('/api/ai-providers/:provider', (req, res) => {
    try {
      const { provider } = req.params;
      const success = AIProviderService.deleteProvider(provider);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to delete ai provider: ${error.message}`);
      res.status(500).json({ error: 'Failed to delete ai provider', details: error.message });
    }
  });

  app.post('/api/ai-providers/:provider/test', async (req, res) => {
    try {
      const { provider } = req.params;
      const result = await AIProviderService.testConnection(provider);
      res.json(result);
    } catch (error: any) {
      LoggerService.error(`Failed to test connection for ai provider ${req.params.provider}: ${error.message}`);
      res.status(500).json({ error: 'Failed to test connection', details: error.message });
    }
  });

  app.get('/api/ai-providers/:provider/models', async (req, res) => {
    try {
      const { provider } = req.params;
      const { apiKey } = req.query;
      const models = await AIProviderService.fetchAvailableModels(provider, apiKey as string);
      res.json(models);
    } catch (error: any) {
      LoggerService.error(`Failed to fetch models for ai provider ${req.params.provider}: ${error.message}`);
      res.status(500).json({ error: 'Failed to fetch models', details: error.message });
    }
  });

  // Prompts Manager
  app.get('/api/prompts', (req, res) => {
    try {
      const query = (req.query.q || '') as string;
      const prompts = PromptService.searchPrompts(query);
      res.json(prompts);
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve prompts: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve prompts', details: error.message });
    }
  });

  app.post('/api/prompts', (req, res) => {
    try {
      const { name, content, sourceName } = req.body;
      if (sourceName) {
        const result = PromptService.duplicatePrompt(sourceName, name);
        return res.json(result);
      }
      const result = PromptService.addPrompt(name, content);
      res.json(result);
    } catch (error: any) {
      LoggerService.error(`Failed to add prompt: ${error.message}`);
      res.status(500).json({ error: 'Failed to add prompt', details: error.message });
    }
  });

  app.put('/api/prompts/:name', (req, res) => {
    try {
      const { name } = req.params;
      const { content } = req.body;
      const result = PromptService.updatePrompt(name, content);
      res.json(result);
    } catch (error: any) {
      LoggerService.error(`Failed to update prompt: ${error.message}`);
      res.status(500).json({ error: 'Failed to update prompt', details: error.message });
    }
  });

  app.delete('/api/prompts/:name', (req, res) => {
    try {
      const { name } = req.params;
      const success = PromptService.deletePrompt(name);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to delete prompt: ${error.message}`);
      res.status(500).json({ error: 'Failed to delete prompt', details: error.message });
    }
  });

  app.post('/api/prompts/:name/restore', (req, res) => {
    try {
      const { name } = req.params;
      const result = PromptService.restoreDefault(name);
      res.json(result);
    } catch (error: any) {
      LoggerService.error(`Failed to restore prompt default: ${error.message}`);
      res.status(500).json({ error: 'Failed to restore prompt default', details: error.message });
    }
  });

  // Template Manager
  app.get('/api/templates', (req, res) => {
    try {
      const templates = TemplateRepository.getTemplates();
      res.json(templates);
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve templates: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve templates', details: error.message });
    }
  });

  app.post('/api/templates/analyze-style', upload.single('image'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No image file uploaded' });
      }
      const buffer = req.file.buffer;
      const mimeType = req.file.mimetype;
      
      const style_description = await AIEngineService.analyzeImageStyle(buffer, mimeType);
      
      // Convert buffer to data URI for storing in database
      const base64Image = buffer.toString('base64');
      const style_image = `data:${mimeType};base64,${base64Image}`;

      res.json({
        style_image,
        style_description,
        success: true
      });
    } catch (error: any) {
      LoggerService.error(`Failed to analyze template style image: ${error.message}`);
      res.status(500).json({ error: error.message || 'Failed to analyze style image' });
    }
  });

  app.post('/api/templates/generate-styled-image', async (req, res) => {
    try {
      const { style_description, subject_prompt, symbol, topic_title, aspect_ratio } = req.body;
      if (!style_description || !subject_prompt) {
        return res.status(400).json({ error: 'Style description and subject prompt are required' });
      }

      const imageUrl = await AIEngineService.generateStyledImage(
        style_description,
        subject_prompt,
        symbol || 'BTC',
        topic_title || 'General Analysis',
        aspect_ratio || '1:1'
      );

      res.json({
        imageUrl,
        success: true
      });
    } catch (error: any) {
      LoggerService.error(`Failed to generate styled image: ${error.message}`);
      res.status(500).json({ error: error.message || 'Failed to generate styled image' });
    }
  });

  app.post('/api/templates', (req, res) => {
    try {
      const { name, description, language, structure_instructions, style_image, style_description, inline_style_image, inline_style_description } = req.body;
      if (!name || !structure_instructions) {
        return res.status(400).json({ error: 'Name and structure instructions are required' });
      }
      const id = TemplateRepository.addTemplate({ name, description, language, structure_instructions, style_image, style_description, inline_style_image, inline_style_description });
      res.json({ id, name, success: true });
    } catch (error: any) {
      LoggerService.error(`Failed to add template: ${error.message}`);
      res.status(500).json({ error: 'Failed to add template', details: error.message });
    }
  });

  app.put('/api/templates/:id', (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { name, description, language, structure_instructions, style_image, style_description, inline_style_image, inline_style_description } = req.body;
      const success = TemplateRepository.updateTemplate(id, { name, description, language, structure_instructions, style_image, style_description, inline_style_image, inline_style_description });
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to update template: ${error.message}`);
      res.status(500).json({ error: 'Failed to update template', details: error.message });
    }
  });

  app.delete('/api/templates/:id', (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const success = TemplateRepository.deleteTemplate(id);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to delete template: ${error.message}`);
      res.status(500).json({ error: 'Failed to delete template', details: error.message });
    }
  });

  app.get('/api/prompts-io/export', (req, res) => {
    try {
      const json = PromptService.exportAllPrompts();
      res.setHeader('Content-disposition', 'attachment; filename=crypto-prompts-export.json');
      res.set('Content-Type', 'application/json');
      res.status(200).send(json);
    } catch (error: any) {
      LoggerService.error(`Failed to export prompts: ${error.message}`);
      res.status(500).json({ error: 'Failed to export prompts', details: error.message });
    }
  });

  app.post('/api/prompts-io/import', (req, res) => {
    try {
      const { json } = req.body;
      const result = PromptService.importPrompts(json);
      res.json(result);
    } catch (error: any) {
      LoggerService.error(`Failed to import prompts: ${error.message}`);
      res.status(500).json({ error: 'Failed to import prompts', details: error.message });
    }
  });

  // Blurt Accounts
  app.get('/api/blurt-accounts', (req, res) => {
    try {
      const accounts = BlurtRepository.getAccounts(true);
      res.json(accounts);
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve blurt accounts: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve blurt accounts', details: error.message });
    }
  });

  app.post('/api/blurt-accounts', (req, res) => {
    try {
      const id = BlurtRepository.addAccount(req.body);
      res.status(201).json({ id, success: true });
    } catch (error: any) {
      LoggerService.error(`Failed to add blurt account: ${error.message}`);
      res.status(400).json({ error: 'Failed to add blurt account', details: error.message });
    }
  });

  app.put('/api/blurt-accounts/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const success = BlurtRepository.updateAccount(id, req.body);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to update blurt account: ${error.message}`);
      res.status(400).json({ error: 'Failed to update blurt account', details: error.message });
    }
  });

  app.delete('/api/blurt-accounts/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const success = BlurtRepository.deleteAccount(id);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to delete blurt account: ${error.message}`);
      res.status(400).json({ error: 'Failed to delete blurt account', details: error.message });
    }
  });

  app.post('/api/blurt-accounts/test-direct', async (req, res) => {
    try {
      const { username, postingKey } = req.body;
      const result = await BlurtService.testConnection(username, postingKey);
      if (result.success) {
        // Automatically fetch communities on direct pre-validation test
        const communities = await BlurtService.getJoinedCommunities(username);
        res.json({ ...result, communities });
      } else {
        res.json(result);
      }
    } catch (error: any) {
      LoggerService.error(`Direct connection test failed: ${error.message}`);
      res.status(500).json({ error: 'Failed to test connection', details: error.message });
    }
  });

  app.post('/api/blurt-accounts/:id/test', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const accounts = BlurtRepository.getAccounts(false);
      const account = accounts.find((acc) => acc.id === id);
      if (!account) {
        return res.status(404).json({ error: 'Blurt account not found' });
      }

      const result = await BlurtService.testConnection(account.username, account.postingKey);
      
      const updateData: any = { status: result.status };
      if (result.success) {
        updateData.displayName = result.displayName || account.displayName;
        updateData.lastLogin = new Date().toISOString();
        if (result.lastPublishDate) {
          updateData.lastPublishDate = result.lastPublishDate;
        }
        
        // Automatically synchronize the community cache during validation test
        const communities = await BlurtService.getJoinedCommunities(account.username);
        updateData.communityCache = communities;
        updateData.communityCacheUpdatedAt = new Date().toISOString();

        LogRepository.addLog('success', `Connection verified for @${account.username}. Status: ${result.status}`, 'Blurt Accounts');
      } else {
        LogRepository.addLog('error', `Connection test failed for @${account.username}: ${result.message}`, 'Blurt Accounts');
      }

      BlurtRepository.updateAccount(id, updateData);
      res.json(result);
    } catch (error: any) {
      LoggerService.error(`Failed to test connection: ${error.message}`);
      res.status(500).json({ error: 'Failed to test connection', details: error.message });
    }
  });

  app.post('/api/blurt-accounts/:id/communities/refresh', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const accounts = BlurtRepository.getAccounts(false);
      const account = accounts.find((acc) => acc.id === id);
      if (!account) {
        return res.status(404).json({ error: 'Blurt account not found' });
      }

      const communities = await BlurtService.getJoinedCommunities(account.username);
      
      BlurtRepository.updateAccount(id, {
        communityCache: communities,
        communityCacheUpdatedAt: new Date().toISOString()
      });

      LogRepository.addLog('info', `Synchronized ${communities.length} communities for @${account.username}`, 'Community Sync');
      res.json({ success: true, communities, count: communities.length, lastSyncTime: new Date().toISOString() });
    } catch (error: any) {
      LoggerService.error(`Failed to refresh communities: ${error.message}`);
      res.status(500).json({ error: 'Failed to refresh communities', details: error.message });
    }
  });

  // Supabase Accounts
  app.get('/api/supabase', (req, res) => {
    try {
      const accounts = SupabaseRepository.getAccounts(true);
      res.json(accounts);
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve supabase connections: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve supabase connections', details: error.message });
    }
  });

  app.post('/api/supabase', (req, res) => {
    try {
      const id = SupabaseRepository.addAccount(req.body);
      res.status(201).json({ id, success: true });
    } catch (error: any) {
      LoggerService.error(`Failed to add supabase connection: ${error.message}`);
      res.status(400).json({ error: 'Failed to add supabase connection', details: error.message });
    }
  });

  app.put('/api/supabase/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const success = SupabaseRepository.updateAccount(id, req.body);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to update supabase connection: ${error.message}`);
      res.status(400).json({ error: 'Failed to update supabase connection', details: error.message });
    }
  });

  app.delete('/api/supabase/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const success = SupabaseRepository.deleteAccount(id);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to delete supabase connection: ${error.message}`);
      res.status(400).json({ error: 'Failed to delete supabase connection', details: error.message });
    }
  });

  app.post('/api/supabase/test-direct', async (req, res) => {
    try {
      const { projectUrl, anonKey, bucketName, serviceRoleKey } = req.body;
      const result = await StorageService.validateConnection(projectUrl, anonKey, bucketName, serviceRoleKey);
      res.json(result);
    } catch (error: any) {
      LoggerService.error(`Supabase direct test failed: ${error.message}`);
      res.status(500).json({ error: 'Failed to test Supabase connection', details: error.message });
    }
  });

  app.post('/api/supabase/:id/test', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const accounts = SupabaseRepository.getAccounts(false);
      const account = accounts.find(acc => acc.id === id);
      if (!account) {
        return res.status(404).json({ error: 'Supabase connection configuration not found' });
      }

      const result = await StorageService.validateConnection(
        account.projectUrl,
        account.anonKey,
        account.bucketName,
        account.serviceRoleKey
      );

      // Update connection status in DB
      SupabaseRepository.updateAccount(id, { connectionStatus: result.status });

      // Log status
      if (result.success) {
        LogRepository.addLog(
          'success',
          `Supabase backup connection verified for "${account.projectName || account.projectUrl}". Status: ${result.status}`,
          'Supabase Manager'
        );
      } else {
        LogRepository.addLog(
          'error',
          `Supabase backup connection verification failed for "${account.projectName || account.projectUrl}": ${result.message}`,
          'Supabase Manager'
        );
      }

      res.json(result);
    } catch (error: any) {
      LoggerService.error(`Failed to test Supabase connection: ${error.message}`);
      res.status(500).json({ error: 'Failed to test connection', details: error.message });
    }
  });

  // Storage API Routes (Decoupled from client, all secrets server-side)
  app.post('/api/storage/upload', upload.single('image'), async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'No image file provided' });
      }

      // Check format
      const allowedMimeTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
      if (!allowedMimeTypes.includes(file.mimetype)) {
        return res.status(400).json({ error: 'Unsupported format. Supported: PNG, JPG, JPEG, WEBP.' });
      }

      let folder = req.body.folder || 'articles';
      folder = folder.replace(/^\/+|\/+$/g, ''); // strip leading/trailing slashes

      const accounts = SupabaseRepository.getAccounts(false);
      const defaultAccount = accounts.find(acc => acc.defaultAccount && acc.enabled) || accounts.find(acc => acc.enabled);

      if (!defaultAccount) {
        return res.status(400).json({ error: 'No enabled Supabase storage account available.' });
      }

      const client = StorageService.getClient(defaultAccount.projectUrl, defaultAccount.serviceRoleKey || defaultAccount.anonKey);
      
      const timestamp = Date.now();
      const cleanOriginalName = file.originalname.replace(/[^a-zA-Z0-9.]/g, '_');
      const filePath = folder ? `${folder}/${timestamp}_${cleanOriginalName}` : `${timestamp}_${cleanOriginalName}`;

      const publicUrl = await StorageService.uploadImage(
        client,
        defaultAccount.bucketName,
        filePath,
        file.buffer,
        file.mimetype
      );

      // Update last upload timestamp in DB
      SupabaseRepository.updateAccount(defaultAccount.id, {
        lastUpload: new Date().toISOString()
      });

      LogRepository.addLog(
        'success',
        `Successfully uploaded image /${filePath} (Size: ${(file.size / 1024 / 1024).toFixed(2)} MB) to bucket "${defaultAccount.bucketName}".`,
        'Storage Manager'
      );

      res.json({
        success: true,
        url: publicUrl,
        filePath,
        bucket: defaultAccount.bucketName,
        projectName: defaultAccount.projectName
      });
    } catch (error: any) {
      LoggerService.error(`Failed to upload image: ${error.message}`);
      LogRepository.addLog('error', `Failed to upload image: ${error.message}`, 'Storage Manager');
      res.status(500).json({ error: 'Failed to upload image', details: error.message });
    }
  });

  app.post('/api/storage/delete', async (req, res) => {
    try {
      const { filePath } = req.body;
      if (!filePath) {
        return res.status(400).json({ error: 'File path is required' });
      }

      const accounts = SupabaseRepository.getAccounts(false);
      const defaultAccount = accounts.find(acc => acc.defaultAccount && acc.enabled) || accounts.find(acc => acc.enabled);
      if (!defaultAccount) {
        return res.status(400).json({ error: 'No enabled Supabase account found.' });
      }

      const client = StorageService.getClient(defaultAccount.projectUrl, defaultAccount.serviceRoleKey || defaultAccount.anonKey);
      await StorageService.deleteImage(client, defaultAccount.bucketName, filePath);

      LogRepository.addLog('warning', `Deleted file /${filePath} from bucket "${defaultAccount.bucketName}".`, 'Storage Manager');
      res.json({ success: true });
    } catch (error: any) {
      LoggerService.error(`Failed to delete file: ${error.message}`);
      res.status(500).json({ error: 'Failed to delete file', details: error.message });
    }
  });

  app.post('/api/storage/create-folder', async (req, res) => {
    try {
      const { folderPath } = req.body;
      if (!folderPath) {
        return res.status(400).json({ error: 'Folder path is required' });
      }

      const accounts = SupabaseRepository.getAccounts(false);
      const defaultAccount = accounts.find(acc => acc.defaultAccount && acc.enabled) || accounts.find(acc => acc.enabled);
      if (!defaultAccount) {
        return res.status(400).json({ error: 'No enabled Supabase storage account.' });
      }

      const client = StorageService.getClient(defaultAccount.projectUrl, defaultAccount.serviceRoleKey || defaultAccount.anonKey);
      await StorageService.createFolder(client, defaultAccount.bucketName, folderPath);

      LogRepository.addLog('info', `Created folder "${folderPath}" in bucket "${defaultAccount.bucketName}".`, 'Storage Manager');
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/storage/delete-folder', async (req, res) => {
    try {
      const { folderPath } = req.body;
      if (!folderPath) {
        return res.status(400).json({ error: 'Folder path is required' });
      }

      const accounts = SupabaseRepository.getAccounts(false);
      const defaultAccount = accounts.find(acc => acc.defaultAccount && acc.enabled) || accounts.find(acc => acc.enabled);
      if (!defaultAccount) {
        return res.status(400).json({ error: 'No enabled Supabase storage account.' });
      }

      const client = StorageService.getClient(defaultAccount.projectUrl, defaultAccount.serviceRoleKey || defaultAccount.anonKey);
      await StorageService.deleteFolder(client, defaultAccount.bucketName, folderPath);

      LogRepository.addLog('warning', `Deleted folder "${folderPath}" from bucket "${defaultAccount.bucketName}".`, 'Storage Manager');
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/storage/files', async (req, res) => {
    try {
      const folder = (req.query.folder as string) || '';
      const accounts = SupabaseRepository.getAccounts(false);
      const defaultAccount = accounts.find(acc => acc.defaultAccount && acc.enabled) || accounts.find(acc => acc.enabled);
      if (!defaultAccount) {
        return res.json({ files: [], folders: [], bucket: '' });
      }

      const client = StorageService.getClient(defaultAccount.projectUrl, defaultAccount.serviceRoleKey || defaultAccount.anonKey);
      const { data, error } = await client.storage.from(defaultAccount.bucketName).list(folder, {
        limit: 100,
        sortBy: { column: 'name', order: 'asc' }
      });

      if (error) throw error;

      const files: any[] = [];
      const folders: any[] = [];

      (data || []).forEach(item => {
        if (item.id === undefined || item.id === null || item.metadata === null) {
          // Virtual folder / directory
          if (item.name !== '.emptyFolderPlaceholder' && item.name !== '.connection_test') {
            folders.push(item.name);
          }
        } else {
          // Actual file
          if (!item.name.startsWith('.') && item.name !== '.placeholder') {
            const filePath = folder ? `${folder}/${item.name}` : item.name;
            const url = StorageService.generatePublicUrl(client, defaultAccount.bucketName, filePath);
            files.push({
              name: item.name,
              path: filePath,
              url,
              metadata: item.metadata,
              createdAt: item.created_at
            });
          }
        }
      });

      res.json({ files, folders, bucket: defaultAccount.bucketName, projectName: defaultAccount.projectName });
    } catch (error: any) {
      LoggerService.error(`Failed to list storage files: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  });

  // Scheduler Settings
  app.get('/api/scheduler', (req, res) => {
    try {
      const schedulerSettings = SchedulerRepository.getSettings();
      res.json(schedulerSettings);
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve scheduler settings: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve scheduler settings', details: error.message });
    }
  });

  app.put('/api/scheduler', (req, res) => {
    try {
      const success = SchedulerRepository.updateSettings(req.body);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to update scheduler settings: ${error.message}`);
      res.status(500).json({ error: 'Failed to update scheduler settings', details: error.message });
    }
  });

  // -------------------------------------------------------------
  // Topic Manager REST API
  // -------------------------------------------------------------
  app.get('/api/topics', (req, res) => {
    try {
      const topics = TopicRepository.getTopics();
      res.json(topics);
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve topics: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve topics', details: error.message });
    }
  });

  app.get('/api/topics/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const topic = TopicRepository.getTopicById(id);
      if (!topic) {
        return res.status(404).json({ error: 'Topic not found' });
      }
      res.json(topic);
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve topic: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve topic', details: error.message });
    }
  });

  app.post('/api/topics', (req, res) => {
    try {
      const { title, category, promptOverride } = req.body;
      if (!title || !category) {
        return res.status(400).json({ error: 'Title and Category are required' });
      }
      const id = TopicRepository.addTopic({ title, category, promptOverride });
      res.json({ success: true, id });
    } catch (error: any) {
      LoggerService.error(`Failed to add topic: ${error.message}`);
      res.status(500).json({ error: 'Failed to add topic', details: error.message });
    }
  });

  app.put('/api/topics/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const success = TopicRepository.updateTopic(id, req.body);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to update topic: ${error.message}`);
      res.status(500).json({ error: 'Failed to update topic', details: error.message });
    }
  });

  app.delete('/api/topics/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const success = TopicRepository.deleteTopic(id);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to delete topic: ${error.message}`);
      res.status(500).json({ error: 'Failed to delete topic', details: error.message });
    }
  });

  app.post('/api/topics/:id/up', (req, res) => {
    try {
      const id = Number(req.params.id);
      const success = TopicRepository.moveUp(id);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to move topic up: ${error.message}`);
      res.status(500).json({ error: 'Failed to move topic up', details: error.message });
    }
  });

  app.post('/api/topics/:id/down', (req, res) => {
    try {
      const id = Number(req.params.id);
      const success = TopicRepository.moveDown(id);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to move topic down: ${error.message}`);
      res.status(500).json({ error: 'Failed to move topic down', details: error.message });
    }
  });

  app.post('/api/topics/reset', (req, res) => {
    try {
      const success = TopicRepository.resetCompleted();
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to reset topics: ${error.message}`);
      res.status(500).json({ error: 'Failed to reset topics', details: error.message });
    }
  });

  // Logs API
  app.get('/api/logs', (req, res) => {
    try {
      const limit = Number(req.query.limit) || 100;
      const logs = LogRepository.getLogs(limit);
      res.json(logs);
    } catch (error: any) {
      LoggerService.error(`Failed to retrieve application logs: ${error.message}`);
      res.status(500).json({ error: 'Failed to retrieve application logs', details: error.message });
    }
  });

  app.post('/api/logs', (req, res) => {
    try {
      const { level, message, source, details } = req.body;
      const success = LogRepository.addLog(level, message, source, details);
      res.json({ success });
    } catch (error: any) {
      res.status(400).json({ error: 'Failed to add log', details: error.message });
    }
  });

  app.delete('/api/logs', (req, res) => {
    try {
      const success = LogRepository.clearLogs();
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to clear application logs: ${error.message}`);
      res.status(500).json({ error: 'Failed to clear application logs', details: error.message });
    }
  });

  // Backup System
  app.get('/api/backups', (req, res) => {
    try {
      const backups = BackupService.listBackups();
      res.json(backups);
    } catch (error: any) {
      LoggerService.error(`Failed to list database backups: ${error.message}`);
      res.status(500).json({ error: 'Failed to list database backups', details: error.message });
    }
  });

  app.post('/api/backups', (req, res) => {
    try {
      const { label } = req.body || {};
      const filename = BackupService.createBackup(label || 'manual');
      res.json({ filename, success: true });
    } catch (error: any) {
      LoggerService.error(`Failed to create database backup: ${error.message}`);
      res.status(500).json({ error: 'Failed to create database backup', details: error.message });
    }
  });

  app.post('/api/backups/restore', (req, res) => {
    try {
      const { filename } = req.body || {};
      if (!filename) {
        return res.status(400).json({ error: 'Backup filename is required' });
      }
      const success = BackupService.restoreBackup(filename);
      res.json({ success });
    } catch (error: any) {
      LoggerService.error(`Failed to restore database from backup ${req.body.filename}: ${error.message}`);
      res.status(500).json({ error: 'Failed to restore database backup', details: error.message });
    }
  });

  app.get('/api/backups/download-active', (req, res) => {
    try {
      const dbPath = path.resolve(process.cwd(), 'data', 'crypto_publisher.db');
      if (!fs.existsSync(dbPath)) {
        return res.status(404).json({ error: 'Active database file not found' });
      }
      res.download(dbPath, 'crypto_publisher.db');
    } catch (error: any) {
      LoggerService.error(`Failed to download active database: ${error.message}`);
      res.status(500).json({ error: 'Failed to download active database', details: error.message });
    }
  });

  app.post('/api/backups/upload-restore', upload.single('database'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      // Check if it's a valid SQLite file (signature: 'SQLite format 3')
      const buffer = req.file.buffer;
      const signature = buffer.toString('utf8', 0, 15);
      if (signature !== 'SQLite format 3') {
        return res.status(400).json({ error: 'Invalid file format. Please upload a valid SQLite database file.' });
      }

      // Close database connection
      closeDatabase();

      // Overwrite current database file
      const dbPath = path.resolve(process.cwd(), 'data', 'crypto_publisher.db');
      fs.writeFileSync(dbPath, buffer);

      // Reinitialize connection
      initDatabase();

      // Trigger automatic backup to cloud if configured
      DatabaseSyncService.triggerSync();

      res.json({ success: true, message: 'Database uploaded and restored successfully!' });
    } catch (error: any) {
      LoggerService.error(`Failed to upload and restore database: ${error.message}`);
      res.status(500).json({ error: 'Failed to restore uploaded database', details: error.message });
    }
  });

  // -------------------------------------------------------------
  // Drafts Endpoints
  // -------------------------------------------------------------
  app.get('/api/drafts', (req, res) => {
    try {
      const drafts = DraftsRepository.getDrafts();
      res.json(drafts);
    } catch (error: any) {
      res.status(500).json({ error: 'Failed to retrieve drafts', details: error.message });
    }
  });

  app.get('/api/drafts/:id', (req, res) => {
    try {
      const draft = DraftsRepository.getDraft(Number(req.params.id));
      if (!draft) {
        return res.status(404).json({ error: 'Draft not found' });
      }
      res.json(draft);
    } catch (error: any) {
      res.status(500).json({ error: 'Failed to retrieve draft', details: error.message });
    }
  });

  app.post('/api/drafts', (req, res) => {
    try {
      const draftId = DraftsRepository.addDraft(req.body);
      res.json({ id: draftId, success: true });
    } catch (error: any) {
      res.status(500).json({ error: 'Failed to create draft', details: error.message });
    }
  });

  app.put('/api/drafts/:id', (req, res) => {
    try {
      const success = DraftsRepository.updateDraft(Number(req.params.id), req.body);
      res.json({ success });
    } catch (error: any) {
      res.status(500).json({ error: 'Failed to update draft', details: error.message });
    }
  });

  app.delete('/api/drafts/:id', (req, res) => {
    try {
      const success = DraftsRepository.deleteDraft(Number(req.params.id));
      res.json({ success });
    } catch (error: any) {
      res.status(500).json({ error: 'Failed to delete draft', details: error.message });
    }
  });

  app.post('/api/drafts/:id/duplicate', (req, res) => {
    try {
      const draftId = DraftsRepository.duplicateDraft(Number(req.params.id));
      res.json({ id: draftId, success: true });
    } catch (error: any) {
      res.status(500).json({ error: 'Failed to duplicate draft', details: error.message });
    }
  });

  // -------------------------------------------------------------
  // Publishing & Queue Endpoints
  // -------------------------------------------------------------
  app.post('/api/publish', async (req, res) => {
    try {
      const { draftId, accountId, community } = req.body;
      if (!draftId || !accountId) {
        return res.status(400).json({ error: 'draftId and accountId are required' });
      }

      const result = await PublishingService.publishDraft(
        Number(draftId),
        Number(accountId),
        community
      );

      res.json(result);
    } catch (error: any) {
      LoggerService.error(`Failed manual publication: ${error.message}`);
      res.status(500).json({ error: 'Manual publication failed', details: error.message });
    }
  });

  app.get('/api/publishing-history', (req, res) => {
    try {
      const history = PublishingHistoryRepository.getHistory();
      res.json(history);
    } catch (error: any) {
      res.status(500).json({ error: 'Failed to retrieve publishing history', details: error.message });
    }
  });

  app.post('/api/publishing-history/clear', (req, res) => {
    try {
      const success = PublishingHistoryRepository.clearHistory();
      res.json({ success });
    } catch (error: any) {
      res.status(500).json({ error: 'Failed to clear publishing history', details: error.message });
    }
  });

  app.get('/api/publishing-queue', (req, res) => {
    try {
      const queue = PublishingQueueRepository.getQueue();
      res.json(queue);
    } catch (error: any) {
      res.status(500).json({ error: 'Failed to retrieve publishing queue', details: error.message });
    }
  });

  app.delete('/api/publishing-queue/:id', (req, res) => {
    try {
      const success = PublishingQueueRepository.deleteQueueItem(Number(req.params.id));
      res.json({ success });
    } catch (error: any) {
      res.status(500).json({ error: 'Failed to cancel queue item', details: error.message });
    }
  });

  app.post('/api/publishing-queue/clear', (req, res) => {
    try {
      const success = PublishingQueueRepository.clearQueue();
      res.json({ success });
    } catch (error: any) {
      res.status(500).json({ error: 'Failed to clear publishing queue', details: error.message });
    }
  });

  // -------------------------------------------------------------
  // AI Generation Endpoint
  // -------------------------------------------------------------
  app.post('/api/ai/generate', async (req, res) => {
    try {
      const { symbol, community, topicId, liveMarketData, templateId, presetChartImageUrl } = req.body;
      if (!symbol) {
        return res.status(400).json({ error: 'Symbol is required' });
      }

      let marketData = liveMarketData;
      
      // Fallback in case liveMarketData is not provided in the request body (e.g. programmatically)
      if (!marketData) {
        LoggerService.info(`No liveMarketData provided in request body for ${symbol}. Fetching fresh live market object from unified source...`);
        try {
          const freshPrices = await MarketDataService.getPrices(true);
          marketData = freshPrices[symbol];
        } catch (err: any) {
          LoggerService.error(`Failed to fetch fallback live market data: ${err.message}`);
        }
      }

      // If live market data is unavailable or has invalid values (e.g. price <= 0), cancel article generation
      if (!marketData || !marketData.price || marketData.price <= 0) {
        return res.status(400).json({ 
          error: 'Article generation cancelled', 
          details: `Live market data for ${symbol} is currently unavailable. Please sync the Dashboard first.` 
        });
      }

      let topic: any = undefined;
      if (topicId) {
        const fetchedTopic = TopicRepository.getTopicById(Number(topicId));
        if (fetchedTopic) {
          topic = fetchedTopic;
        }
      }

      // We generate the article and return the resulting draft details
      const result = await AIEngineService.generateArticle(symbol, community || 'blurt-195055', (step) => {
        LoggerService.info(`AI Generation Workflow [${step.progress}%]: ${step.message}`);
      }, marketData, topic, templateId, presetChartImageUrl);

      res.json({ success: true, draft: result });
    } catch (error: any) {
      res.status(500).json({ error: 'Article generation workflow failed', details: error.message });
    }
  });

  // Setup Vite development middleware or static production asset pipeline
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    LoggerService.info('Vite development server middleware mounted.');
  } else {
    // In production, server.cjs resides inside the dist/ folder, so __dirname is the dist/ directory.
    // This allows the server to serve assets even if it is unpacked outside app.asar.
    const distPath = __dirname;
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    LoggerService.info(`Production build static delivery mounted at: ${distPath}`);
  }

  app.listen(PORT, '0.0.0.0', () => {
    LoggerService.success(`Server successfully running on http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Fatal error starting application server:', error);
  process.exit(1);
});

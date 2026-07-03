/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getDatabase, logDbOperation } from './db.ts';
import { encrypt, decrypt, maskValue } from './encryption.ts';

// 1. SettingsRepository
export class SettingsRepository {
  static getSettings() {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM app_settings ORDER BY id DESC LIMIT 1').get() as any;
    if (!row) {
      return {
        theme: 'dark',
        language: 'en',
        auto_update: 1,
        window_width: 1200,
        window_height: 800,
        window_position_x: 100,
        window_position_y: 100,
        remember_window_state: 1,
        default_page: 'dashboard',
        default_article_category: 'Market Analysis',
        default_community: 'hive-123456',
        recent_project: 'Global Crypto Portfolio Alpha',
        primaryProvider: 'Binance',
        secondaryProvider: 'None',
        fallbackProvider: 'None',
      };
    }
    return {
      theme: row.theme,
      language: row.language,
      autoUpdate: row.auto_update === 1,
      windowSize: { width: row.window_width, height: row.window_height },
      windowPosition: { x: row.window_position_x, y: row.window_position_y },
      rememberWindowState: row.remember_window_state === 1,
      defaultPage: row.default_page,
      defaultArticleCategory: row.default_article_category,
      defaultCommunity: row.default_community,
      recentProject: row.recent_project,
      primaryProvider: row.primary_provider || 'Binance',
      secondaryProvider: row.secondary_provider || 'None',
      fallbackProvider: row.fallback_provider || 'None',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  static updateSettings(settings: any) {
    const db = getDatabase();
    const current = this.getSettings() as any;
    const merged = { ...current, ...settings };

    // Resolve nested settings if updated from simple payload
    const theme = merged.theme;
    const language = merged.language;
    const auto_update = (merged.autoUpdate ?? merged.auto_update) ? 1 : 0;
    const window_width = merged.windowSize?.width ?? merged.window_width ?? 1200;
    const window_height = merged.windowSize?.height ?? merged.window_height ?? 800;
    const window_position_x = merged.windowPosition?.x ?? merged.window_position_x ?? 100;
    const window_position_y = merged.windowPosition?.y ?? merged.window_position_y ?? 100;
    const remember_window_state = (merged.rememberWindowState ?? merged.remember_window_state) ? 1 : 0;
    const default_page = merged.defaultPage ?? merged.default_page ?? 'dashboard';
    const default_article_category = merged.defaultArticleCategory ?? merged.default_article_category ?? 'Market Analysis';
    const default_community = merged.defaultCommunity ?? merged.default_community ?? 'hive-123456';
    const recent_project = merged.recentProject ?? merged.recent_project ?? 'Global Crypto Portfolio Alpha';
    const primary_provider = merged.primaryProvider ?? 'Binance';
    const secondary_provider = merged.secondaryProvider ?? 'None';
    const fallback_provider = merged.fallbackProvider ?? 'None';

    const stmt = db.prepare(`
      UPDATE app_settings 
      SET theme = ?, language = ?, auto_update = ?, window_width = ?, window_height = ?, 
          window_position_x = ?, window_position_y = ?, remember_window_state = ?, 
          default_page = ?, default_article_category = ?, default_community = ?, recent_project = ?,
          primary_provider = ?, secondary_provider = ?, fallback_provider = ?,
          updated_at = CURRENT_TIMESTAMP
    `);
    
    const result = stmt.run(
      theme,
      language,
      auto_update,
      window_width,
      window_height,
      window_position_x,
      window_position_y,
      remember_window_state,
      default_page,
      default_article_category,
      default_community,
      recent_project,
      primary_provider,
      secondary_provider,
      fallback_provider
    );

    logDbOperation('success', 'Settings', 'Application settings updated in database.', JSON.stringify(settings));
    return result.changes > 0;
  }
}

// 2. ApiRepository
export class ApiRepository {
  static getProviders(maskKeys = true) {
    const db = getDatabase();
    const rows = db.prepare('SELECT * FROM api_providers ORDER BY provider_name').all() as any[];
    return rows.map((row) => {
      const decryptedKey = decrypt(row.api_key);
      const decryptedSecret = decrypt(row.api_secret);
      return {
        id: row.id,
        name: row.provider_name,
        apiKey: maskKeys ? maskValue(decryptedKey) : decryptedKey,
        apiSecret: maskKeys ? maskValue(decryptedSecret) : decryptedSecret,
        status: row.status,
        lastTest: row.last_test,
        responseTime: row.response_time !== undefined ? row.response_time : -1,
        requestsRemaining: row.requests_remaining !== undefined ? row.requests_remaining : -1,
        requestsUsed: row.requests_used !== undefined ? row.requests_used : -1,
        quotaReset: row.quota_reset || null,
        quotaLimit: row.quota_limit !== undefined ? row.quota_limit : -1,
        enabled: row.enabled === 1,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  }

  static updateProvider(name: string, data: any) {
    const db = getDatabase();
    const existing = db.prepare('SELECT * FROM api_providers WHERE provider_name = ?').get(name) as any;
    if (!existing) {
      throw new Error(`API Provider ${name} does not exist`);
    }

    let apiKeyEncrypted = existing.api_key;
    if (data.apiKey !== undefined && data.apiKey !== null) {
      const isMasked = data.apiKey.includes('...') || data.apiKey === '********' || data.apiKey === '';
      if (!isMasked) {
        apiKeyEncrypted = encrypt(data.apiKey);
      } else if (data.apiKey === '') {
        apiKeyEncrypted = '';
      }
    }

    let apiSecretEncrypted = existing.api_secret || '';
    if (data.apiSecret !== undefined && data.apiSecret !== null) {
      const isMasked = data.apiSecret.includes('...') || data.apiSecret === '********' || data.apiSecret === '';
      if (!isMasked) {
        apiSecretEncrypted = encrypt(data.apiSecret);
      } else if (data.apiSecret === '') {
        apiSecretEncrypted = '';
      }
    }

    const enabled = data.enabled !== undefined ? (data.enabled ? 1 : 0) : existing.enabled;
    const status = data.status || existing.status;
    const lastTest = data.lastTest || existing.last_test;
    const responseTime = data.responseTime !== undefined ? data.responseTime : existing.response_time;
    const requestsRemaining = data.requestsRemaining !== undefined ? data.requestsRemaining : existing.requests_remaining;
    const requestsUsed = data.requestsUsed !== undefined ? data.requestsUsed : existing.requests_used;
    const quotaReset = data.quotaReset !== undefined ? data.quotaReset : existing.quota_reset;
    const quotaLimit = data.quotaLimit !== undefined ? data.quotaLimit : existing.quota_limit;

    const stmt = db.prepare(`
      UPDATE api_providers 
      SET api_key = ?, api_secret = ?, status = ?, last_test = ?, 
          response_time = ?, requests_remaining = ?, requests_used = ?, 
          quota_reset = ?, quota_limit = ?, enabled = ?, updated_at = CURRENT_TIMESTAMP
      WHERE provider_name = ?
    `);
    const result = stmt.run(
      apiKeyEncrypted, 
      apiSecretEncrypted, 
      status, 
      lastTest, 
      responseTime, 
      requestsRemaining, 
      requestsUsed, 
      quotaReset, 
      quotaLimit, 
      enabled, 
      name
    );
    logDbOperation('success', 'API Providers', `API Provider ${name} configuration updated.`, JSON.stringify({ enabled, status, responseTime }));
    return result.changes > 0;
  }
}

// 3. AIRepository
export class AIRepository {
  static getProviders(maskKeys = true) {
    const db = getDatabase();
    const rows = db.prepare('SELECT * FROM ai_providers ORDER BY provider').all() as any[];
    return rows.map((row) => {
      const decryptedKey = decrypt(row.api_key);
      return {
        id: row.id,
        provider: row.provider,
        apiKey: maskKeys ? maskValue(decryptedKey) : decryptedKey,
        selectedModel: row.selected_model || '',
        temperature: row.temperature !== undefined ? row.temperature : 0.7,
        maxTokens: row.max_tokens !== undefined ? row.max_tokens : 2048,
        enabled: row.enabled === 1,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        organizationId: row.organization_id || '',
        baseUrl: row.base_url || '',
        topP: row.top_p !== undefined ? row.top_p : 0.9,
        frequencyPenalty: row.frequency_penalty !== undefined ? row.frequency_penalty : 0.0,
        presencePenalty: row.presence_penalty !== undefined ? row.presence_penalty : 0.0,
        timeout: row.timeout !== undefined ? row.timeout : 30000,
        retryCount: row.retry_count !== undefined ? row.retry_count : 3,
        status: row.status || 'inactive',
        lastTest: row.last_test || null,
        responseTime: row.response_time !== undefined ? row.response_time : -1,
        lastSuccess: row.last_success || null,
      };
    });
  }

  static getActiveProvider(maskKeys = false) {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM ai_providers WHERE enabled = 1 LIMIT 1').get() as any;
    if (!row) return null;
    const decryptedKey = decrypt(row.api_key);
    return {
      id: row.id,
      provider: row.provider,
      apiKey: maskKeys ? maskValue(decryptedKey) : decryptedKey,
      selectedModel: row.selected_model || '',
      temperature: row.temperature !== undefined ? row.temperature : 0.7,
      maxTokens: row.max_tokens !== undefined ? row.max_tokens : 2048,
      enabled: row.enabled === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      organizationId: row.organization_id || '',
      baseUrl: row.base_url || '',
      topP: row.top_p !== undefined ? row.top_p : 0.9,
      frequencyPenalty: row.frequency_penalty !== undefined ? row.frequency_penalty : 0.0,
      presencePenalty: row.presence_penalty !== undefined ? row.presence_penalty : 0.0,
      timeout: row.timeout !== undefined ? row.timeout : 30000,
      retryCount: row.retry_count !== undefined ? row.retry_count : 3,
      status: row.status || 'inactive',
      lastTest: row.last_test || null,
      responseTime: row.response_time !== undefined ? row.response_time : -1,
      lastSuccess: row.last_success || null,
    };
  }

  static updateProvider(provider: string, data: any) {
    const db = getDatabase();
    const existing = db.prepare('SELECT * FROM ai_providers WHERE provider = ?').get(provider) as any;

    let apiKeyEncrypted = existing ? existing.api_key : '';
    if (data.apiKey !== undefined && data.apiKey !== null) {
      const isMasked = data.apiKey.includes('...') || data.apiKey === '********';
      if (!isMasked) {
        apiKeyEncrypted = encrypt(data.apiKey);
      } else if (data.apiKey === '') {
        apiKeyEncrypted = '';
      }
    }

    const selectedModel = data.selectedModel !== undefined ? data.selectedModel : (existing ? existing.selected_model : '');
    const temperature = data.temperature !== undefined ? parseFloat(data.temperature) : (existing ? existing.temperature : 0.7);
    const maxTokens = data.maxTokens !== undefined ? parseInt(data.maxTokens) : (existing ? existing.max_tokens : 2048);
    const enabled = data.enabled !== undefined ? (data.enabled ? 1 : 0) : (existing ? existing.enabled : 0);
    const organizationId = data.organizationId !== undefined ? data.organizationId : (existing ? existing.organization_id : '');
    const baseUrl = data.baseUrl !== undefined ? data.baseUrl : (existing ? existing.base_url : '');
    const topP = data.topP !== undefined ? parseFloat(data.topP) : (existing ? existing.top_p : 0.9);
    const frequencyPenalty = data.frequencyPenalty !== undefined ? parseFloat(data.frequencyPenalty) : (existing ? existing.frequency_penalty : 0.0);
    const presencePenalty = data.presencePenalty !== undefined ? parseFloat(data.presencePenalty) : (existing ? existing.presence_penalty : 0.0);
    const timeout = data.timeout !== undefined ? parseInt(data.timeout) : (existing ? existing.timeout : 30000);
    const retryCount = data.retryCount !== undefined ? parseInt(data.retryCount) : (existing ? existing.retry_count : 3);
    const status = data.status !== undefined ? data.status : (existing ? existing.status : 'inactive');
    const lastTest = data.lastTest !== undefined ? data.lastTest : (existing ? existing.last_test : null);
    const responseTime = data.responseTime !== undefined ? parseInt(data.responseTime) : (existing ? existing.response_time : -1);
    const lastSuccess = data.lastSuccess !== undefined ? data.lastSuccess : (existing ? existing.last_success : null);

    // Only ONE AI provider can be enabled at a time
    if (enabled === 1) {
      db.prepare('UPDATE ai_providers SET enabled = 0 WHERE provider != ?').run(provider);
    }

    if (existing) {
      const stmt = db.prepare(`
        UPDATE ai_providers 
        SET api_key = ?, selected_model = ?, temperature = ?, max_tokens = ?, enabled = ?,
            organization_id = ?, base_url = ?, top_p = ?, frequency_penalty = ?, presence_penalty = ?,
            timeout = ?, retry_count = ?, status = ?, last_test = ?, response_time = ?, last_success = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE provider = ?
      `);
      const result = stmt.run(
        apiKeyEncrypted, selectedModel, temperature, maxTokens, enabled,
        organizationId, baseUrl, topP, frequencyPenalty, presencePenalty,
        timeout, retryCount, status, lastTest, responseTime, lastSuccess,
        provider
      );
      logDbOperation('success', 'AI Providers', `AI Provider ${provider} updated in database.`, JSON.stringify({ provider, selectedModel, enabled }));
      return result.changes > 0;
    } else {
      const stmt = db.prepare(`
        INSERT INTO ai_providers (
          provider, api_key, selected_model, temperature, max_tokens, enabled,
          organization_id, base_url, top_p, frequency_penalty, presence_penalty,
          timeout, retry_count, status, last_test, response_time, last_success
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const result = stmt.run(
        provider, apiKeyEncrypted, selectedModel, temperature, maxTokens, enabled,
        organizationId, baseUrl, topP, frequencyPenalty, presencePenalty,
        timeout, retryCount, status, lastTest, responseTime, lastSuccess
      );
      logDbOperation('success', 'AI Providers', `AI Provider ${provider} created in database.`, JSON.stringify({ provider, selectedModel, enabled }));
      return result.changes > 0;
    }
  }

  static deleteProvider(provider: string) {
    const db = getDatabase();
    const stmt = db.prepare('DELETE FROM ai_providers WHERE provider = ?');
    const result = stmt.run(provider);
    logDbOperation('success', 'AI Providers', `AI Provider ${provider} deleted from database.`, `Changes: ${result.changes}`);
    return result.changes > 0;
  }
}

// 4. PromptRepository
export class PromptRepository {
  static getPrompts() {
    const db = getDatabase();
    const rows = db.prepare('SELECT * FROM prompt_manager').all() as any[];
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      content: row.content,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  static updatePrompt(name: string, content: string) {
    const db = getDatabase();
    const stmt = db.prepare(`
      UPDATE prompt_manager 
      SET content = ?, updated_at = CURRENT_TIMESTAMP
      WHERE name = ?
    `);
    const result = stmt.run(content, name);
    logDbOperation('success', 'Prompt Manager', `Prompt template '${name}' updated.`, `Length: ${content?.length || 0}`);
    return result.changes > 0;
  }

  static addPrompt(name: string, content: string) {
    const db = getDatabase();
    const stmt = db.prepare(`
      INSERT INTO prompt_manager (name, content)
      VALUES (?, ?)
    `);
    const result = stmt.run(name, content);
    logDbOperation('success', 'Prompt Manager', `Prompt template '${name}' added.`, `Length: ${content?.length || 0}`);
    return result.changes > 0;
  }

  static deletePrompt(name: string) {
    const db = getDatabase();
    const stmt = db.prepare('DELETE FROM prompt_manager WHERE name = ?');
    const result = stmt.run(name);
    logDbOperation('success', 'Prompt Manager', `Prompt template '${name}' deleted.`, `Changes: ${result.changes}`);
    return result.changes > 0;
  }
}

// 5. BlurtRepository
export class BlurtRepository {
  static getAccounts(maskKeys = true) {
    const db = getDatabase();
    const rows = db.prepare('SELECT * FROM blurt_accounts ORDER BY username').all() as any[];
    return rows.map((row) => {
      const decryptedKey = decrypt(row.encrypted_posting_key);
      return {
        id: row.id,
        username: row.username,
        postingKey: maskKeys ? maskValue(decryptedKey) : decryptedKey,
        displayName: row.display_name || '',
        isDefault: row.is_default === 1,
        enabled: row.enabled === 1,
        lastLogin: row.last_login || null,
        status: row.status || 'unknown',
        lastPublishDate: row.last_publish_date || null,
        communityCache: row.community_cache ? JSON.parse(row.community_cache) : [],
        communityCacheUpdatedAt: row.community_cache_updated_at || null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  }

  static addAccount(data: any) {
    const db = getDatabase();
    if (!data.username || !data.postingKey) {
      throw new Error('Username and Posting Key are required');
    }

    const usernameClean = data.username.trim().toLowerCase();

    // Check for duplicate
    const dupe = db.prepare('SELECT id FROM blurt_accounts WHERE username = ?').get(usernameClean);
    if (dupe) {
      throw new Error(`Account profile for @${usernameClean} already registered.`);
    }

    const encryptedKey = encrypt(data.postingKey);
    const isDefault = data.isDefault ? 1 : 0;
    const enabled = data.enabled !== false ? 1 : 0;
    const displayName = data.displayName || '';
    const status = data.status || 'unknown';
    const lastPublishDate = data.lastPublishDate || null;
    const communityCache = data.communityCache ? JSON.stringify(data.communityCache) : null;
    const communityCacheUpdatedAt = data.communityCache ? new Date().toISOString() : null;

    if (isDefault === 1) {
      // Reset defaults first
      db.prepare('UPDATE blurt_accounts SET is_default = 0').run();
    }

    const stmt = db.prepare(`
      INSERT INTO blurt_accounts (
        username, encrypted_posting_key, is_default, enabled, display_name, status,
        last_publish_date, community_cache, community_cache_updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      usernameClean, encryptedKey, isDefault, enabled, displayName, status,
      lastPublishDate, communityCache, communityCacheUpdatedAt
    );
    logDbOperation('success', 'Blurt Accounts', `New Blurt account @${usernameClean} registered.`, `ID: ${result.lastInsertRowid}`);
    return result.lastInsertRowid;
  }

  static updateAccount(id: number, data: any) {
    const db = getDatabase();
    const existing = db.prepare('SELECT * FROM blurt_accounts WHERE id = ?').get(id) as any;
    if (!existing) {
      throw new Error(`Blurt account ID ${id} not found`);
    }

    let encryptedKey = existing.encrypted_posting_key;
    if (data.postingKey !== undefined && data.postingKey !== null) {
      const isMasked = data.postingKey.includes('...') || data.postingKey === '********';
      if (!isMasked && data.postingKey !== '') {
        encryptedKey = encrypt(data.postingKey);
      }
    }

    const isDefault = data.isDefault !== undefined ? (data.isDefault ? 1 : 0) : existing.is_default;
    const enabled = data.enabled !== undefined ? (data.enabled ? 1 : 0) : existing.enabled;
    const displayName = data.displayName !== undefined ? data.displayName : existing.display_name;
    const status = data.status !== undefined ? data.status : existing.status;
    const lastLogin = data.lastLogin !== undefined ? data.lastLogin : existing.last_login;
    const lastPublishDate = data.lastPublishDate !== undefined ? data.lastPublishDate : existing.last_publish_date;
    const communityCache = data.communityCache !== undefined ? (typeof data.communityCache === 'string' ? data.communityCache : JSON.stringify(data.communityCache)) : existing.community_cache;
    const communityCacheUpdatedAt = data.communityCacheUpdatedAt !== undefined ? data.communityCacheUpdatedAt : existing.community_cache_updated_at;

    if (isDefault === 1 && existing.is_default === 0) {
      // Reset other default accounts
      db.prepare('UPDATE blurt_accounts SET is_default = 0').run();
    }

    const stmt = db.prepare(`
      UPDATE blurt_accounts 
      SET encrypted_posting_key = ?, is_default = ?, enabled = ?, display_name = ?, status = ?, last_login = ?, last_publish_date = ?, community_cache = ?, community_cache_updated_at = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    const result = stmt.run(encryptedKey, isDefault, enabled, displayName, status, lastLogin, lastPublishDate, communityCache, communityCacheUpdatedAt, id);
    logDbOperation('success', 'Blurt Accounts', `Blurt account @${existing.username} updated.`, JSON.stringify({ isDefault, enabled, status }));
    return result.changes > 0;
  }

  static deleteAccount(id: number) {
    const db = getDatabase();
    const existing = db.prepare('SELECT username FROM blurt_accounts WHERE id = ?').get(id) as any;
    if (!existing) {
      throw new Error(`Account not found`);
    }
    const stmt = db.prepare('DELETE FROM blurt_accounts WHERE id = ?');
    const result = stmt.run(id);
    logDbOperation('warning', 'Blurt Accounts', `Blurt account @${existing.username} deleted from database.`, `ID: ${id}`);
    return result.changes > 0;
  }
}

// 6. SupabaseRepository
export class SupabaseRepository {
  static getAccounts(maskKeys = true) {
    const db = getDatabase();
    const rows = db.prepare('SELECT * FROM supabase_accounts ORDER BY id DESC').all() as any[];
    return rows.map((row) => {
      const decryptedKey = decrypt(row.anon_key);
      const decryptedServiceKey = decrypt(row.service_role_key);
      return {
        id: row.id,
        projectName: row.project_name || '',
        projectUrl: row.project_url,
        anonKey: maskKeys ? maskValue(decryptedKey) : decryptedKey,
        serviceRoleKey: row.service_role_key ? (maskKeys ? maskValue(decryptedServiceKey) : decryptedServiceKey) : '',
        bucketName: row.bucket_name,
        defaultBucket: row.default_bucket || '',
        enabled: row.enabled === 1,
        defaultAccount: row.default_account === 1,
        lastUpload: row.last_upload || null,
        connectionStatus: row.connection_status || 'unknown',
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  }

  static addAccount(data: any) {
    const db = getDatabase();
    if (!data.projectUrl || !data.anonKey) {
      throw new Error('Project URL and Anon Key are required');
    }

    const encryptedKey = encrypt(data.anonKey);
    const encryptedServiceKey = data.serviceRoleKey ? encrypt(data.serviceRoleKey) : '';
    const enabled = data.enabled ? 1 : 0;
    const defaultAccount = data.defaultAccount ? 1 : 0;
    const bucketName = data.bucketName || 'crypto-digests';
    const projectName = data.projectName || '';
    const defaultBucket = data.defaultBucket || '';
    const connectionStatus = data.connectionStatus || 'unknown';

    if (defaultAccount === 1) {
      db.prepare('UPDATE supabase_accounts SET default_account = 0').run();
    }

    const stmt = db.prepare(`
      INSERT INTO supabase_accounts (project_url, anon_key, bucket_name, enabled, default_account, project_name, service_role_key, default_bucket, connection_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(data.projectUrl, encryptedKey, bucketName, enabled, defaultAccount, projectName, encryptedServiceKey, defaultBucket, connectionStatus);
    logDbOperation('success', 'Supabase Manager', `New Supabase backup connection configured: ${data.projectUrl}`, `ID: ${result.lastInsertRowid}`);
    return result.lastInsertRowid;
  }

  static updateAccount(id: number, data: any) {
    const db = getDatabase();
    const existing = db.prepare('SELECT * FROM supabase_accounts WHERE id = ?').get(id) as any;
    if (!existing) {
      throw new Error('Supabase account not found');
    }

    let encryptedKey = existing.anon_key;
    if (data.anonKey !== undefined && data.anonKey !== null) {
      const isMasked = data.anonKey.includes('...') || data.anonKey === '********';
      if (!isMasked && data.anonKey !== '') {
        encryptedKey = encrypt(data.anonKey);
      }
    }

    let encryptedServiceKey = existing.service_role_key || '';
    if (data.serviceRoleKey !== undefined && data.serviceRoleKey !== null) {
      const isMasked = data.serviceRoleKey.includes('...') || data.serviceRoleKey === '********';
      if (!isMasked && data.serviceRoleKey !== '') {
        encryptedServiceKey = encrypt(data.serviceRoleKey);
      } else if (data.serviceRoleKey === '') {
        encryptedServiceKey = '';
      }
    }

    const projectUrl = data.projectUrl !== undefined ? data.projectUrl : existing.project_url;
    const bucketName = data.bucketName !== undefined ? data.bucketName : existing.bucket_name;
    const enabled = data.enabled !== undefined ? (data.enabled ? 1 : 0) : existing.enabled;
    const defaultAccount = data.defaultAccount !== undefined ? (data.defaultAccount ? 1 : 0) : existing.default_account;
    const projectName = data.projectName !== undefined ? data.projectName : existing.project_name;
    const defaultBucket = data.defaultBucket !== undefined ? data.defaultBucket : existing.default_bucket;
    const lastUpload = data.lastUpload !== undefined ? data.lastUpload : existing.last_upload;
    const connectionStatus = data.connectionStatus !== undefined ? data.connectionStatus : existing.connection_status;

    if (defaultAccount === 1 && existing.default_account === 0) {
      db.prepare('UPDATE supabase_accounts SET default_account = 0').run();
    }

    const stmt = db.prepare(`
      UPDATE supabase_accounts 
      SET project_url = ?, anon_key = ?, bucket_name = ?, enabled = ?, default_account = ?, project_name = ?, service_role_key = ?, default_bucket = ?, last_upload = ?, connection_status = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    const result = stmt.run(projectUrl, encryptedKey, bucketName, enabled, defaultAccount, projectName, encryptedServiceKey, defaultBucket, lastUpload, connectionStatus, id);
    logDbOperation('success', 'Supabase Manager', `Supabase connection updated: ${projectUrl}`, JSON.stringify({ enabled, defaultAccount, connectionStatus }));
    return result.changes > 0;
  }

  static deleteAccount(id: number) {
    const db = getDatabase();
    const stmt = db.prepare('DELETE FROM supabase_accounts WHERE id = ?');
    const result = stmt.run(id);
    logDbOperation('warning', 'Supabase Manager', `Supabase connection configuration deleted.`, `ID: ${id}`);
    return result.changes > 0;
  }
}

// 7. SchedulerRepository
export class SchedulerRepository {
  static getSettings() {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM scheduler_settings ORDER BY id DESC LIMIT 1').get() as any;
    if (!row) {
      return {
        autoPublishEnabled: false,
        enabled: false,
        delayBetweenAccounts: 50,
        intervalHours: 4,
        targetCoins: 'BTC, ETH, SOL',
        nextPublishTime: null,
        currentQueuePosition: 0,
        status: 'paused',
      };
    }
    const isEnabled = row.auto_publish_enabled === 1;
    return {
      id: row.id,
      autoPublishEnabled: isEnabled,
      enabled: isEnabled,
      delayBetweenAccounts: row.delay_between_accounts !== undefined ? row.delay_between_accounts : 50,
      intervalHours: row.interval_hours !== undefined ? row.interval_hours : 4,
      targetCoins: row.target_coins || 'BTC, ETH, SOL',
      nextPublishTime: row.next_publish_time,
      currentQueuePosition: row.current_queue_position,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  static updateSettings(data: any) {
    const db = getDatabase();
    const current = this.getSettings();
    const merged = { ...current, ...data };

    // Support both 'enabled' and 'autoPublishEnabled'
    const isEnabled = data.enabled !== undefined ? (data.enabled ? 1 : 0) : (data.autoPublishEnabled !== undefined ? (data.autoPublishEnabled ? 1 : 0) : (merged.enabled ? 1 : 0));
    
    // Support both 'delayBetweenAccounts' and 'delay_between_accounts' (default 50)
    const delay_between_accounts = parseInt(data.delayBetweenAccounts !== undefined ? data.delayBetweenAccounts : merged.delayBetweenAccounts) || 50;
    
    // Support 'intervalHours'
    const interval_hours = parseInt(data.intervalHours !== undefined ? data.intervalHours : merged.intervalHours) || 4;
    
    // Support 'targetCoins'
    const target_coins = data.targetCoins !== undefined ? data.targetCoins : merged.targetCoins;
    
    const next_publish_time = merged.nextPublishTime;
    const current_queue_position = parseInt(merged.currentQueuePosition) || 0;
    const status = data.status !== undefined ? data.status : (isEnabled ? 'active' : 'paused');

    const stmt = db.prepare(`
      UPDATE scheduler_settings 
      SET auto_publish_enabled = ?, delay_between_accounts = ?, next_publish_time = ?, 
          current_queue_position = ?, status = ?, interval_hours = ?, target_coins = ?, updated_at = CURRENT_TIMESTAMP
    `);
    const result = stmt.run(isEnabled, delay_between_accounts, next_publish_time, current_queue_position, status, interval_hours, target_coins);
    logDbOperation('success', 'Scheduler', `Scheduler configuration updated in database.`, JSON.stringify(data));
    return result.changes > 0;
  }
}

// 8. LogRepository
export class LogRepository {
  static addLog(level: string, message: string, source: string, details?: string) {
    logDbOperation(level, source, message, details);
    return true;
  }

  static getLogs(limit = 100) {
    const db = getDatabase();
    const rows = db.prepare('SELECT * FROM application_logs ORDER BY id DESC LIMIT ?').all(limit) as any[];
    return rows.map((row) => ({
      id: row.id,
      level: row.severity, // Map DB severity to UI level
      message: row.message,
      timestamp: row.timestamp,
      source: row.module, // Map DB module to UI source
      details: row.details,
    }));
  }

  static clearLogs() {
    const db = getDatabase();
    const result = db.prepare('DELETE FROM application_logs').run();
    logDbOperation('success', 'Logger', 'Database log buffer purged.');
    return result.changes > 0;
  }
}

// 9. DraftsRepository
export class DraftsRepository {
  static getDrafts() {
    const db = getDatabase();
    const rows = db.prepare('SELECT * FROM article_drafts ORDER BY updated_at DESC').all() as any[];
    return rows.map(row => ({
      id: row.id,
      title: row.title,
      subtitle: row.subtitle,
      seoTitle: row.seo_title,
      coinName: row.coin_name,
      currentPrice: row.current_price,
      change24h: row.change_24h,
      volume24h: row.volume_24h,
      body: row.body,
      tags: row.tags,
      category: row.category,
      coverImageUrl: row.cover_image_url,
      inlineImageUrls: row.inline_image_urls ? JSON.parse(row.inline_image_urls) : [],
      tokenUsage: row.token_usage || 0,
      wordCount: row.word_count || 0,
      estReadingTime: row.est_reading_time || 0,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  static getDraft(id: number) {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM article_drafts WHERE id = ?').get(id) as any;
    if (!row) return null;
    return {
      id: row.id,
      title: row.title,
      subtitle: row.subtitle,
      seoTitle: row.seo_title,
      coinName: row.coin_name,
      currentPrice: row.current_price,
      change24h: row.change_24h,
      volume24h: row.volume_24h,
      body: row.body,
      tags: row.tags,
      category: row.category,
      coverImageUrl: row.cover_image_url,
      inlineImageUrls: row.inline_image_urls ? JSON.parse(row.inline_image_urls) : [],
      tokenUsage: row.token_usage || 0,
      wordCount: row.word_count || 0,
      estReadingTime: row.est_reading_time || 0,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  static addDraft(data: any) {
    const db = getDatabase();
    const stmt = db.prepare(`
      INSERT INTO article_drafts (
        title, subtitle, seo_title, coin_name, current_price, change_24h, volume_24h,
        body, tags, category, cover_image_url, inline_image_urls, token_usage, word_count, est_reading_time,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    `);
    const inlineImageUrlsStr = data.inlineImageUrls ? JSON.stringify(data.inlineImageUrls) : '[]';
    const result = stmt.run(
      data.title || '',
      data.subtitle || '',
      data.seoTitle || '',
      data.coinName || '',
      data.currentPrice || '',
      data.change24h || '',
      data.volume24h || '',
      data.body || '',
      data.tags || '',
      data.category || '',
      data.coverImageUrl || '',
      inlineImageUrlsStr,
      data.tokenUsage || 0,
      data.wordCount || 0,
      data.estReadingTime || 0
    );
    return result.lastInsertRowid as number;
  }

  static updateDraft(id: number, data: any) {
    const db = getDatabase();
    const existing = db.prepare('SELECT * FROM article_drafts WHERE id = ?').get(id) as any;
    if (!existing) {
      throw new Error(`Draft ${id} does not exist`);
    }

    const title = data.title !== undefined ? data.title : existing.title;
    const subtitle = data.subtitle !== undefined ? data.subtitle : existing.subtitle;
    const seoTitle = data.seoTitle !== undefined ? data.seoTitle : existing.seo_title;
    const coinName = data.coinName !== undefined ? data.coinName : existing.coin_name;
    const currentPrice = data.currentPrice !== undefined ? data.currentPrice : existing.current_price;
    const change24h = data.change24h !== undefined ? data.change24h : existing.change_24h;
    const volume24h = data.volume24h !== undefined ? data.volume24h : existing.volume_24h;
    const body = data.body !== undefined ? data.body : existing.body;
    const tags = data.tags !== undefined ? data.tags : existing.tags;
    const category = data.category !== undefined ? data.category : existing.category;
    const coverImageUrl = data.coverImageUrl !== undefined ? data.coverImageUrl : existing.cover_image_url;
    const inlineImageUrlsStr = data.inlineImageUrls !== undefined ? JSON.stringify(data.inlineImageUrls) : existing.inline_image_urls;
    const tokenUsage = data.tokenUsage !== undefined ? data.tokenUsage : existing.token_usage;
    const wordCount = data.wordCount !== undefined ? data.wordCount : existing.word_count;
    const estReadingTime = data.estReadingTime !== undefined ? data.estReadingTime : existing.est_reading_time;

    const stmt = db.prepare(`
      UPDATE article_drafts
      SET title = ?, subtitle = ?, seo_title = ?, coin_name = ?, current_price = ?, change_24h = ?, volume_24h = ?,
          body = ?, tags = ?, category = ?, cover_image_url = ?, inline_image_urls = ?, token_usage = ?, word_count = ?, est_reading_time = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);

    const result = stmt.run(
      title, subtitle, seoTitle, coinName, currentPrice, change24h, volume24h,
      body, tags, category, coverImageUrl, inlineImageUrlsStr, tokenUsage, wordCount, estReadingTime,
      id
    );
    return result.changes > 0;
  }

  static deleteDraft(id: number) {
    const db = getDatabase();
    const stmt = db.prepare('DELETE FROM article_drafts WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  static duplicateDraft(id: number) {
    const existing = this.getDraft(id);
    if (!existing) {
      throw new Error(`Draft ${id} not found`);
    }

    const newData = {
      ...existing,
      title: `Copy of ${existing.title}`,
    };
    return this.addDraft(newData);
  }
}

// 10. PublishingHistoryRepository
export class PublishingHistoryRepository {
  static addRecord(data: any) {
    const db = getDatabase();
    const stmt = db.prepare(`
      INSERT INTO publishing_history (
        draft_id, account_id, username, title, body, tags, community, cover_image_url, permlink, status, error_message, retry_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      data.draftId || null,
      data.accountId || null,
      data.username || '',
      data.title || '',
      data.body || '',
      data.tags || '',
      data.community || '',
      data.coverImageUrl || '',
      data.permlink || '',
      data.status || 'success',
      data.errorMessage || null,
      data.retryCount || 0
    );
    return result.lastInsertRowid as number;
  }

  static getHistory(limit = 100) {
    const db = getDatabase();
    const rows = db.prepare('SELECT * FROM publishing_history ORDER BY id DESC LIMIT ?').all(limit) as any[];
    return rows.map(row => ({
      id: row.id,
      draftId: row.draft_id,
      accountId: row.account_id,
      username: row.username,
      title: row.title,
      body: row.body,
      tags: row.tags,
      community: row.community,
      coverImageUrl: row.cover_image_url,
      permlink: row.permlink,
      status: row.status,
      errorMessage: row.error_message,
      retryCount: row.retry_count,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  static clearHistory() {
    const db = getDatabase();
    const result = db.prepare('DELETE FROM publishing_history').run();
    return result.changes > 0;
  }
}

// 11. PublishingQueueRepository
export class PublishingQueueRepository {
  static addQueueItem(data: any) {
    const db = getDatabase();
    const stmt = db.prepare(`
      INSERT INTO publishing_queue (
        account_id, username, community, coin_symbol, topic_id, status, scheduled_time, attempts, last_error
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      data.accountId,
      data.username || '',
      data.community || '',
      data.coinSymbol || 'BTC',
      data.topicId || null,
      data.status || 'queued',
      data.scheduledTime || new Date().toISOString(),
      data.attempts || 0,
      data.lastError || null
    );
    return result.lastInsertRowid as number;
  }

  static getQueue() {
    const db = getDatabase();
    const rows = db.prepare('SELECT * FROM publishing_queue ORDER BY scheduled_time ASC').all() as any[];
    return rows.map(row => ({
      id: row.id,
      accountId: row.account_id,
      username: row.username,
      community: row.community,
      coinSymbol: row.coin_symbol,
      topicId: row.topic_id,
      status: row.status,
      scheduledTime: row.scheduled_time,
      attempts: row.attempts,
      lastError: row.last_error,
      permlink: row.permlink,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  static updateQueueItemStatus(id: number, status: string, error?: string | null, permlink?: string | null, attempts?: number) {
    const db = getDatabase();
    const existing = db.prepare('SELECT * FROM publishing_queue WHERE id = ?').get(id) as any;
    if (!existing) return false;

    const finalAttempts = attempts !== undefined ? attempts : existing.attempts;
    const finalError = error !== undefined ? error : existing.last_error;
    const finalPermlink = permlink !== undefined ? permlink : existing.permlink;

    const stmt = db.prepare(`
      UPDATE publishing_queue
      SET status = ?, last_error = ?, permlink = ?, attempts = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    const result = stmt.run(status, finalError, finalPermlink, finalAttempts, id);
    return result.changes > 0;
  }

  static deleteQueueItem(id: number) {
    const db = getDatabase();
    const stmt = db.prepare('DELETE FROM publishing_queue WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  static clearQueue() {
    const db = getDatabase();
    const result = db.prepare('DELETE FROM publishing_queue').run();
    return result.changes > 0;
  }
}

// 12. TopicRepository
export class TopicRepository {
  static getTopics() {
    const db = getDatabase();
    const rows = db.prepare('SELECT * FROM topics ORDER BY order_index ASC, id ASC').all() as any[];
    return rows.map(r => ({
      id: r.id,
      title: r.title,
      category: r.category,
      orderIndex: r.order_index,
      promptOverride: r.prompt_override,
      completed: r.completed === 1,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));
  }

  static getTopicById(id: number) {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM topics WHERE id = ?').get(id) as any;
    if (!row) return null;
    return {
      id: row.id,
      title: row.title,
      category: row.category,
      orderIndex: row.order_index,
      promptOverride: row.prompt_override,
      completed: row.completed === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  static addTopic(data: { title: string; category: string; promptOverride?: string; orderIndex?: number }) {
    const db = getDatabase();
    
    let finalOrderIndex = data.orderIndex;
    if (finalOrderIndex === undefined) {
      const maxRow = db.prepare('SELECT MAX(order_index) as max_index FROM topics').get() as any;
      finalOrderIndex = (maxRow?.max_index !== null && maxRow?.max_index !== undefined) ? maxRow.max_index + 1 : 0;
    }

    const stmt = db.prepare(`
      INSERT INTO topics (title, category, order_index, prompt_override, completed)
      VALUES (?, ?, ?, ?, 0)
    `);
    const result = stmt.run(data.title, data.category, finalOrderIndex, data.promptOverride || null);
    logDbOperation('success', 'TopicManager', `Added new topic: "${data.title}"`);
    return result.lastInsertRowid;
  }

  static updateTopic(id: number, data: any) {
    const db = getDatabase();
    const existing = db.prepare('SELECT * FROM topics WHERE id = ?').get(id) as any;
    if (!existing) return false;

    const title = data.title !== undefined ? data.title : existing.title;
    const category = data.category !== undefined ? data.category : existing.category;
    const orderIndex = data.orderIndex !== undefined ? data.orderIndex : existing.order_index;
    const promptOverride = data.promptOverride !== undefined ? data.promptOverride : existing.prompt_override;
    const completed = data.completed !== undefined ? (data.completed ? 1 : 0) : existing.completed;

    const stmt = db.prepare(`
      UPDATE topics
      SET title = ?, category = ?, order_index = ?, prompt_override = ?, completed = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    const result = stmt.run(title, category, orderIndex, promptOverride, completed, id);
    return result.changes > 0;
  }

  static deleteTopic(id: number) {
    const db = getDatabase();
    const stmt = db.prepare('DELETE FROM topics WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  static moveUp(id: number) {
    const db = getDatabase();
    const list = this.getTopics();
    const idx = list.findIndex(t => t.id === id);
    if (idx <= 0) return false;

    const current = list[idx];
    const prev = list[idx - 1];

    db.transaction(() => {
      db.prepare('UPDATE topics SET order_index = ? WHERE id = ?').run(prev.orderIndex, current.id);
      db.prepare('UPDATE topics SET order_index = ? WHERE id = ?').run(current.orderIndex, prev.id);
    })();
    return true;
  }

  static moveDown(id: number) {
    const db = getDatabase();
    const list = this.getTopics();
    const idx = list.findIndex(t => t.id === id);
    if (idx === -1 || idx >= list.length - 1) return false;

    const current = list[idx];
    const next = list[idx + 1];

    db.transaction(() => {
      db.prepare('UPDATE topics SET order_index = ? WHERE id = ?').run(next.orderIndex, current.id);
      db.prepare('UPDATE topics SET order_index = ? WHERE id = ?').run(current.orderIndex, next.id);
    })();
    return true;
  }

  static resetCompleted() {
    const db = getDatabase();
    const result = db.prepare('UPDATE topics SET completed = 0').run();
    return result.changes > 0;
  }
}

// 13. TemplateRepository
export class TemplateRepository {
  static getTemplates() {
    const db = getDatabase();
    const rows = db.prepare('SELECT * FROM article_templates ORDER BY is_system DESC, id ASC').all() as any[];
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      language: row.language,
      structure_instructions: row.structure_instructions,
      isSystem: row.is_system === 1,
      style_image: row.style_image || null,
      style_description: row.style_description || null,
      inline_style_image: row.inline_style_image || null,
      inline_style_description: row.inline_style_description || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  static getTemplate(id: number) {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM article_templates WHERE id = ?').get(id) as any;
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      language: row.language,
      structure_instructions: row.structure_instructions,
      isSystem: row.is_system === 1,
      style_image: row.style_image || null,
      style_description: row.style_description || null,
      inline_style_image: row.inline_style_image || null,
      inline_style_description: row.inline_style_description || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  static getTemplateByName(name: string) {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM article_templates WHERE name = ?').get(name) as any;
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      language: row.language,
      structure_instructions: row.structure_instructions,
      isSystem: row.is_system === 1,
      style_image: row.style_image || null,
      style_description: row.style_description || null,
      inline_style_image: row.inline_style_image || null,
      inline_style_description: row.inline_style_description || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  static addTemplate(data: { name: string; description: string; language: string; structure_instructions: string; style_image?: string; style_description?: string; inline_style_image?: string; inline_style_description?: string }) {
    const db = getDatabase();
    const stmt = db.prepare(`
      INSERT INTO article_templates (name, description, language, structure_instructions, style_image, style_description, inline_style_image, inline_style_description, is_system)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);
    const result = stmt.run(
      data.name, 
      data.description, 
      data.language, 
      data.structure_instructions, 
      data.style_image || null, 
      data.style_description || null,
      data.inline_style_image || null,
      data.inline_style_description || null
    );
    logDbOperation('success', 'Template Manager', `Template '${data.name}' added.`, `ID: ${result.lastInsertRowid}`);
    return result.lastInsertRowid;
  }

  static updateTemplate(id: number, data: { name?: string; description?: string; language?: string; structure_instructions?: string; style_image?: string | null; style_description?: string | null; inline_style_image?: string | null; inline_style_description?: string | null }) {
    const db = getDatabase();
    const existing = db.prepare('SELECT * FROM article_templates WHERE id = ?').get(id) as any;
    if (!existing) {
      throw new Error(`Template with ID ${id} not found`);
    }

    if (existing.is_system === 1 && data.name !== undefined && data.name !== existing.name) {
      throw new Error("Cannot rename system templates");
    }

    const name = data.name !== undefined ? data.name : existing.name;
    const description = data.description !== undefined ? data.description : existing.description;
    const language = data.language !== undefined ? data.language : existing.language;
    const structure_instructions = data.structure_instructions !== undefined ? data.structure_instructions : existing.structure_instructions;
    const style_image = data.style_image !== undefined ? data.style_image : existing.style_image;
    const style_description = data.style_description !== undefined ? data.style_description : existing.style_description;
    const inline_style_image = data.inline_style_image !== undefined ? data.inline_style_image : existing.inline_style_image;
    const inline_style_description = data.inline_style_description !== undefined ? data.inline_style_description : existing.inline_style_description;

    const stmt = db.prepare(`
      UPDATE article_templates
      SET name = ?, description = ?, language = ?, structure_instructions = ?, style_image = ?, style_description = ?, inline_style_image = ?, inline_style_description = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    const result = stmt.run(name, description, language, structure_instructions, style_image, style_description, inline_style_image, inline_style_description, id);
    logDbOperation('success', 'Template Manager', `Template '${name}' updated.`, `ID: ${id}`);
    return result.changes > 0;
  }

  static deleteTemplate(id: number) {
    const db = getDatabase();
    const existing = db.prepare('SELECT * FROM article_templates WHERE id = ?').get(id) as any;
    if (!existing) {
      throw new Error(`Template with ID ${id} not found`);
    }
    if (existing.is_system === 1) {
      throw new Error("Cannot delete system templates");
    }

    const stmt = db.prepare('DELETE FROM article_templates WHERE id = ?');
    const result = stmt.run(id);
    logDbOperation('warning', 'Template Manager', `Template '${existing.name}' deleted.`, `ID: ${id}`);
    return result.changes > 0;
  }
}



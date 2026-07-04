/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// Determine the database file path
const dbDir = process.env.USER_DATA_PATH
  ? path.resolve(process.env.USER_DATA_PATH, 'data')
  : path.resolve(process.cwd(), 'data');

if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}
const dbPath = path.join(dbDir, 'crypto_publisher.db');

let db: Database.Database | null = null;

/**
 * Closes the active database connection if open, resetting the reference.
 */
export function closeDatabase(): void {
  if (db) {
    try {
      db.close();
    } catch (err) {
      console.error('Error closing database connection:', err);
    }
    db = null;
  }
}

/**
 * Automatically detects and heals a corrupted database file.
 */
function healMalformedDatabase(err: any): void {
  console.error('CRITICAL DATABASE ERROR: Malformed database disk image detected!', err);
  closeDatabase();

  try {
    const corruptBackupPath = `${dbPath}.corrupt-${Date.now()}`;
    if (fs.existsSync(dbPath)) {
      fs.renameSync(dbPath, corruptBackupPath);
      console.log(`[Self-Healing]: Renamed corrupted database to ${corruptBackupPath}`);
    }

    // Unlink standard SQLite WAL & SHM files too
    const walPath = `${dbPath}-wal`;
    const shmPath = `${dbPath}-shm`;
    if (fs.existsSync(walPath)) {
      try { fs.unlinkSync(walPath); } catch {}
    }
    if (fs.existsSync(shmPath)) {
      try { fs.unlinkSync(shmPath); } catch {}
    }
    console.log('[Self-Healing]: Deleted corrupted WAL/SHM files.');
  } catch (healErr: any) {
    console.error('[Self-Healing]: Failed to rename/unlink corrupted database files:', healErr);
  }
}

/**
 * Retrieves the active SQLite database instance.
 * Lazy initialization ensures it is only opened when requested.
 */
export function getDatabase(): Database.Database {
  if (!db) {
    try {
      db = new Database(dbPath, {
        verbose: (message) => {
          // Log query statements for debugging
          console.log(`[SQLite Query]: ${message}`);
        }
      });
      // Enable WAL mode for high performance concurrency
      db.pragma('journal_mode = WAL');
    } catch (err: any) {
      if (err?.message?.includes('malformed') || err?.message?.includes('disk image') || err?.code === 'SQLITE_CORRUPT') {
        healMalformedDatabase(err);
        db = new Database(dbPath, {
          verbose: (message) => {
            console.log(`[SQLite Query]: ${message}`);
          }
        });
        db.pragma('journal_mode = WAL');
      } else {
        throw err;
      }
    }
  }
  return db;
}

/**
 * Logs a database operation directly into the database.
 * This helper avoids circular dependency since it's inside db.ts.
 */
export function logDbOperation(severity: string, module: string, message: string, details?: string) {
  try {
    const connection = getDatabase();
    const stmt = connection.prepare(
      `INSERT INTO application_logs (module, severity, message, details) VALUES (?, ?, ?, ?)`
    );
    stmt.run(module, severity, message, details || null);
  } catch (error) {
    console.error('Failed to write database log:', error);
  }
}

/**
 * Initializes the SQLite database file, establishes connection, and configures tables & seeding.
 */
export function initDatabase(): Database.Database {
  try {
    const connection = getDatabase();
    runInit(connection);
    return connection;
  } catch (err: any) {
    if (err?.message?.includes('malformed') || err?.message?.includes('disk image') || err?.code === 'SQLITE_CORRUPT') {
      healMalformedDatabase(err);
      const connection = getDatabase();
      runInit(connection);
      return connection;
    } else {
      throw err;
    }
  }
}

function runInit(connection: Database.Database): void {
  console.log(`SQLite database successfully initialized at: ${dbPath}`);

  // Begin transaction to ensure atomic table setup
  connection.transaction(() => {
    // 1. Create system schema logs table first so we can log to it immediately
    connection.exec(`
      CREATE TABLE IF NOT EXISTS application_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp TEXT DEFAULT (datetime('now', 'localtime')),
        module TEXT,
        severity TEXT,
        message TEXT,
        details TEXT
      );
    `);

    // 2. Database Versioning Metadata
    connection.exec(`
      CREATE TABLE IF NOT EXISTS db_metadata (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 3. Create app_settings
    connection.exec(`
      CREATE TABLE IF NOT EXISTS app_settings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        theme TEXT DEFAULT 'dark',
        language TEXT DEFAULT 'en',
        auto_update INTEGER DEFAULT 0,
        window_width INTEGER DEFAULT 1200,
        window_height INTEGER DEFAULT 800,
        window_position_x INTEGER DEFAULT 100,
        window_position_y INTEGER DEFAULT 100,
        remember_window_state INTEGER DEFAULT 1,
        default_page TEXT DEFAULT 'dashboard',
        default_article_category TEXT DEFAULT 'Market Analysis',
        default_community TEXT DEFAULT 'hive-123456',
        recent_project TEXT DEFAULT 'Global Crypto Portfolio Alpha',
        primary_provider TEXT DEFAULT 'Binance',
        secondary_provider TEXT DEFAULT 'None',
        fallback_provider TEXT DEFAULT 'None',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Run migrations for app_settings columns
    const settingsColumnsToMigrate = [
      { name: 'primary_provider', type: 'TEXT DEFAULT \'Binance\'' },
      { name: 'secondary_provider', type: 'TEXT DEFAULT \'None\'' },
      { name: 'fallback_provider', type: 'TEXT DEFAULT \'None\'' }
    ];

    for (const col of settingsColumnsToMigrate) {
      try {
        connection.exec(`ALTER TABLE app_settings ADD COLUMN ${col.name} ${col.type};`);
        console.log(`Successfully migrated app_settings table column: ${col.name}`);
      } catch (err) {
        // Ignore column duplicates
      }
    }

    // 4. Create api_providers
    connection.exec(`
      CREATE TABLE IF NOT EXISTS api_providers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        provider_name TEXT UNIQUE,
        api_key TEXT,
        api_secret TEXT DEFAULT '',
        status TEXT DEFAULT 'inactive',
        last_test TEXT,
        response_time INTEGER DEFAULT -1,
        requests_remaining INTEGER DEFAULT -1,
        requests_used INTEGER DEFAULT -1,
        quota_reset TEXT,
        quota_limit INTEGER DEFAULT -1,
        enabled INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Run simple migrations to add columns to api_providers if they don't exist
    const columnsToMigrate = [
      { name: 'api_secret', type: 'TEXT DEFAULT \'\'' },
      { name: 'response_time', type: 'INTEGER DEFAULT -1' },
      { name: 'requests_remaining', type: 'INTEGER DEFAULT -1' },
      { name: 'requests_used', type: 'INTEGER DEFAULT -1' },
      { name: 'quota_reset', type: 'TEXT' },
      { name: 'quota_limit', type: 'INTEGER DEFAULT -1' }
    ];

    for (const col of columnsToMigrate) {
      try {
        connection.exec(`ALTER TABLE api_providers ADD COLUMN ${col.name} ${col.type};`);
        console.log(`Successfully migrated api_providers table column: ${col.name}`);
      } catch (err) {
        // Column probably already exists, safe to ignore
      }
    }

    // 5. Create ai_providers
    connection.exec(`
      CREATE TABLE IF NOT EXISTS ai_providers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        provider TEXT UNIQUE,
        api_key TEXT,
        selected_model TEXT,
        temperature REAL DEFAULT 0.7,
        max_tokens INTEGER DEFAULT 2048,
        enabled INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Run simple migrations to add columns to ai_providers if they don't exist
    const aiColumnsToMigrate = [
      { name: 'organization_id', type: 'TEXT DEFAULT \'\'' },
      { name: 'base_url', type: 'TEXT DEFAULT \'\'' },
      { name: 'top_p', type: 'REAL DEFAULT 0.9' },
      { name: 'frequency_penalty', type: 'REAL DEFAULT 0.0' },
      { name: 'presence_penalty', type: 'REAL DEFAULT 0.0' },
      { name: 'timeout', type: 'INTEGER DEFAULT 30000' },
      { name: 'retry_count', type: 'INTEGER DEFAULT 3' },
      { name: 'status', type: 'TEXT DEFAULT \'inactive\'' },
      { name: 'last_test', type: 'TEXT' },
      { name: 'response_time', type: 'INTEGER DEFAULT -1' },
      { name: 'last_success', type: 'TEXT' }
    ];

    for (const col of aiColumnsToMigrate) {
      try {
        connection.exec(`ALTER TABLE ai_providers ADD COLUMN ${col.name} ${col.type};`);
        console.log(`Successfully migrated ai_providers table column: ${col.name}`);
      } catch (err) {
        // Column probably already exists, safe to ignore
      }
    }

    // 6. Create prompt_manager
    connection.exec(`
      CREATE TABLE IF NOT EXISTS prompt_manager (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE,
        content TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 7. Create blurt_accounts
    connection.exec(`
      CREATE TABLE IF NOT EXISTS blurt_accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        encrypted_posting_key TEXT,
        is_default INTEGER DEFAULT 0,
        enabled INTEGER DEFAULT 1,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const blurtColumnsToMigrate = [
      { name: 'display_name', type: 'TEXT' },
      { name: 'last_login', type: 'TEXT' },
      { name: 'status', type: 'TEXT DEFAULT \'unknown\'' },
      { name: 'last_publish_date', type: 'TEXT' },
      { name: 'community_cache', type: 'TEXT' },
      { name: 'community_cache_updated_at', type: 'TEXT' }
    ];

    for (const col of blurtColumnsToMigrate) {
      try {
        connection.exec(`ALTER TABLE blurt_accounts ADD COLUMN ${col.name} ${col.type};`);
        console.log(`Successfully migrated blurt_accounts table column: ${col.name}`);
      } catch (err) {
        // Ignore column duplicates
      }
    }

    // 8. Create supabase_accounts
    connection.exec(`
      CREATE TABLE IF NOT EXISTS supabase_accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_url TEXT,
        anon_key TEXT,
        bucket_name TEXT,
        enabled INTEGER DEFAULT 0,
        default_account INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const supabaseColumnsToMigrate = [
      { name: 'project_name', type: 'TEXT' },
      { name: 'service_role_key', type: 'TEXT' },
      { name: 'default_bucket', type: 'TEXT' },
      { name: 'last_upload', type: 'TEXT' },
      { name: 'connection_status', type: 'TEXT DEFAULT \'unknown\'' }
    ];

    for (const col of supabaseColumnsToMigrate) {
      try {
        connection.exec(`ALTER TABLE supabase_accounts ADD COLUMN ${col.name} ${col.type};`);
        console.log(`Successfully migrated supabase_accounts table column: ${col.name}`);
      } catch (err) {
        // Ignore column duplicates
      }
    }

    // 9. Create scheduler_settings
    connection.exec(`
      CREATE TABLE IF NOT EXISTS scheduler_settings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        auto_publish_enabled INTEGER DEFAULT 0,
        delay_between_accounts INTEGER DEFAULT 15,
        next_publish_time TEXT,
        current_queue_position INTEGER DEFAULT 0,
        status TEXT DEFAULT 'paused',
        interval_hours INTEGER DEFAULT 4,
        target_coins TEXT DEFAULT 'BTC, ETH, SOL',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const schedulerColumnsToMigrate = [
      { name: 'interval_hours', type: 'INTEGER DEFAULT 4' },
      { name: 'target_coins', type: 'TEXT DEFAULT \'BTC, ETH, SOL\'' }
    ];

    for (const col of schedulerColumnsToMigrate) {
      try {
        connection.exec(`ALTER TABLE scheduler_settings ADD COLUMN ${col.name} ${col.type};`);
        console.log(`Successfully migrated scheduler_settings table column: ${col.name}`);
      } catch (err) {
        // Ignore column duplicates
      }
    }

    // 10. Create article_drafts
    connection.exec(`
      CREATE TABLE IF NOT EXISTS article_drafts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT,
        subtitle TEXT,
        seo_title TEXT,
        coin_name TEXT,
        current_price TEXT,
        change_24h TEXT,
        volume_24h TEXT,
        body TEXT,
        tags TEXT,
        category TEXT,
        cover_image_url TEXT,
        inline_image_urls TEXT,
        token_usage INTEGER DEFAULT 0,
        word_count INTEGER DEFAULT 0,
        est_reading_time INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 11. Create publishing_history
    connection.exec(`
      CREATE TABLE IF NOT EXISTS publishing_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        draft_id INTEGER,
        account_id INTEGER,
        username TEXT,
        title TEXT,
        body TEXT,
        tags TEXT,
        community TEXT,
        cover_image_url TEXT,
        permlink TEXT,
        status TEXT,
        error_message TEXT,
        retry_count INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 12. Create publishing_queue
    connection.exec(`
      CREATE TABLE IF NOT EXISTS publishing_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        account_id INTEGER,
        username TEXT,
        community TEXT,
        coin_symbol TEXT,
        topic_id INTEGER DEFAULT NULL,
        status TEXT DEFAULT 'queued',
        scheduled_time TEXT,
        attempts INTEGER DEFAULT 0,
        last_error TEXT,
        permlink TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 12b. Create topics table
    connection.exec(`
      CREATE TABLE IF NOT EXISTS topics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT,
        category TEXT,
        order_index INTEGER DEFAULT 0,
        prompt_override TEXT DEFAULT NULL,
        completed INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 12c. Create article_templates table
    connection.exec(`
      CREATE TABLE IF NOT EXISTS article_templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE,
        description TEXT,
        language TEXT,
        structure_instructions TEXT,
        is_system INTEGER DEFAULT 0,
        style_image TEXT,
        style_description TEXT,
        inline_style_image TEXT,
        inline_style_description TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 13. Create indices for performance optimization
    connection.exec(`
      CREATE INDEX IF NOT EXISTS idx_application_logs_timestamp ON application_logs(timestamp);
      CREATE INDEX IF NOT EXISTS idx_application_logs_module ON application_logs(module);
      CREATE INDEX IF NOT EXISTS idx_publishing_history_account_id ON publishing_history(account_id);
      CREATE INDEX IF NOT EXISTS idx_publishing_history_created_at ON publishing_history(created_at);
      CREATE INDEX IF NOT EXISTS idx_publishing_queue_scheduled_time ON publishing_queue(scheduled_time);
      CREATE INDEX IF NOT EXISTS idx_publishing_queue_status ON publishing_queue(status);
      CREATE INDEX IF NOT EXISTS idx_article_drafts_created_at ON article_drafts(created_at);
    `);

    // Check if seeded already
    const checkVersion = connection.prepare("SELECT value FROM db_metadata WHERE key = 'version'").get() as { value: string } | undefined;
    if (!checkVersion) {
      // Run Initial Seeds
      console.log('Seeding initial database state...');

      // Seed DB Metadata Version
      connection.prepare("INSERT INTO db_metadata (key, value) VALUES ('version', '1.0.0')").run();

      // Seed default Settings
      connection.prepare(`
        INSERT INTO app_settings (theme, language, auto_update, window_width, window_height, window_position_x, window_position_y, remember_window_state, default_page, default_article_category, default_community, recent_project)
        VALUES ('dark', 'en', 1, 1200, 800, 100, 100, 1, 'dashboard', 'Market Analysis', 'hive-123456', 'Global Crypto Portfolio Alpha')
      `).run();

      // Seed API Providers
      const insertApi = connection.prepare(`
        INSERT INTO api_providers (provider_name, api_key, status, enabled) VALUES (?, ?, ?, ?)
      `);
      insertApi.run('Binance', '', 'inactive', 1);

      // Seed AI Providers
      const insertAi = connection.prepare(`
        INSERT INTO ai_providers (provider, api_key, selected_model, temperature, max_tokens, enabled) VALUES (?, ?, ?, ?, ?, ?)
      `);
      insertAi.run('Google Gemini', '', 'gemini-2.5-flash', 0.7, 2048, 1);
      insertAi.run('OpenAI', '', 'gpt-4o', 0.7, 4096, 0);
      insertAi.run('Claude (Anthropic)', '', 'claude-3-5-sonnet-latest', 0.5, 4096, 0);
      insertAi.run('Grok (xAI)', '', 'grok-4.3', 0.7, 4096, 0);
      insertAi.run('DeepSeek', '', 'deepseek-chat', 0.7, 4096, 0);
      insertAi.run('OpenRouter', '', 'meta-llama/llama-3.3-70b-instruct', 0.7, 4096, 0);

      // Seed scheduler settings
      connection.prepare(`
        INSERT INTO scheduler_settings (auto_publish_enabled, delay_between_accounts, next_publish_time, current_queue_position, status)
        VALUES (0, 15, datetime('now', '+1 hour'), 0, 'paused')
      `).run();

      logDbOperation('success', 'Database', 'SQLite Database seeded with initial parameters successfully.');
    }

    // Ensure all 6 required AI providers exist in database
    const requiredAiProviders = [
      { name: 'Google Gemini', defaultModel: 'gemini-2.5-flash', temp: 0.7, tokens: 2048, enabled: 1 },
      { name: 'OpenAI', defaultModel: 'gpt-4o', temp: 0.7, tokens: 4096, enabled: 0 },
      { name: 'Claude (Anthropic)', defaultModel: 'claude-3-5-sonnet-latest', temp: 0.5, tokens: 4096, enabled: 0 },
      { name: 'Grok (xAI)', defaultModel: 'grok-4.3', temp: 0.7, tokens: 4096, enabled: 0 },
      { name: 'DeepSeek', defaultModel: 'deepseek-chat', temp: 0.7, tokens: 4096, enabled: 0 },
      { name: 'OpenRouter', defaultModel: 'meta-llama/llama-3.3-70b-instruct', temp: 0.7, tokens: 4096, enabled: 0 }
    ];

    const insertAiStmt = connection.prepare(`
      INSERT OR IGNORE INTO ai_providers (provider, api_key, selected_model, temperature, max_tokens, enabled)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const p of requiredAiProviders) {
      insertAiStmt.run(p.name, '', p.defaultModel, p.temp, p.tokens, p.enabled);
    }

    // Self-healing database update to migrate old default models to new ones for pre-existing databases
    try {
      connection.prepare("UPDATE ai_providers SET selected_model = 'grok-4.3' WHERE provider = 'Grok (xAI)' AND (selected_model = 'grok-2' OR selected_model IS NULL OR selected_model = '')").run();
      connection.prepare("UPDATE ai_providers SET selected_model = 'gemini-2.5-flash' WHERE provider = 'Google Gemini' AND selected_model = 'gemini-3.5-flash'").run();
      connection.prepare("UPDATE ai_providers SET selected_model = 'meta-llama/llama-3.3-70b-instruct' WHERE provider = 'OpenRouter' AND selected_model = 'meta-llama/llama-3.1-70b-instruct'").run();
      console.log("Database Self-Healing: Successfully migrated old models to latest recommended models.");
    } catch (err: any) {
      console.error("Database Self-Healing failed:", err.message);
    }

    // Migrate old Cover Image Prompt to new Comic Cartoon style
    try {
      connection.prepare(`
        UPDATE prompt_manager 
        SET content = 'Generate a funny editorial cartoon cover. Comic cartoon art style, bold outlines, vibrant colors, funny facial expressions. Purely visual composition with absolutely no text, no letters, no words, no dates, and no years written on the image.' 
        WHERE name = 'Cover Image Prompt'
      `).run();
      console.log("Database Self-Healing: Migrated Cover Image Prompt to Comic Cartoon style (Text-free).");
    } catch (err: any) {
      console.error("Database Self-Healing prompt update failed:", err.message);
    }

    try {
      connection.prepare("ALTER TABLE publishing_queue ADD COLUMN topic_id INTEGER DEFAULT NULL").run();
      console.log("Database Self-Healing: Added topic_id column to publishing_queue table.");
    } catch (err: any) {
      // Column might already exist, ignore error safely
    }

    try {
      connection.prepare("ALTER TABLE article_templates ADD COLUMN style_image TEXT").run();
      connection.prepare("ALTER TABLE article_templates ADD COLUMN style_description TEXT").run();
      console.log("Database Self-Healing: Added style_image and style_description columns to article_templates table.");
    } catch (err: any) {
      // Column might already exist, ignore error safely
    }

    try {
      connection.prepare("ALTER TABLE article_templates ADD COLUMN inline_style_image TEXT").run();
      connection.prepare("ALTER TABLE article_templates ADD COLUMN inline_style_description TEXT").run();
      console.log("Database Self-Healing: Added inline_style_image and inline_style_description columns to article_templates table.");
    } catch (err: any) {
      // Column might already exist, ignore error safely
    }

    // Ensure all required prompts exist in prompt_manager including the 5 AI Workflow prompts
    const requiredPrompts = [
      { name: 'System Prompt', content: 'You are an expert financial journalist and cryptocurrency analyst. Maintain a highly professional tone.' },
      { name: 'Article Prompt', content: 'Write a comprehensive market analysis article about {{coin}} based on the latest metrics: price is {{price}}, 24h change is {{change24h}}%, volume is {{volume}}.' },
      { name: 'Title Prompt', content: '{{coin}} Technical Analysis: Price approaches critical resistance at {{price}}' },
      { name: 'Subtitle Prompt', content: 'A deep dive into recent trade volumes, 24h delta, and {{coin}} market dynamics' },
      { name: 'SEO Prompt', content: 'cryptocurrency, financial analysis, {{coin}}, price action, {{exchange}}' },
      { name: 'Summary Prompt', content: 'This market update explores the current metrics of {{coin}}, currently priced at {{price}} with a 24h volume of {{volume}}.' },
      { name: 'Introduction Prompt', content: 'As of {{date}} {{time}}, {{coin}} is experiencing notable fluctuations. We review key levels and technical indicators on {{exchange}}.' },
      { name: 'Conclusion Prompt', content: 'Based on the metrics, {{coin}} remains in a crucial consolidation pattern, making the next few sessions key for trend validation.' },
      { name: 'Body Prompt', content: 'Analyzing the volume metrics, {{coin}} has a 24h trading volume of {{volume}} against a market capitalization of {{marketcap}}.' },
      { name: 'Technical Analysis Prompt', content: 'From a technical standpoint, {{coin}} is demonstrating significant volatility with a 24h change of {{change24h}}%.' },
      { name: 'Market Analysis Prompt', content: 'Taking a broader market perspective, the trading activity on {{exchange}} represents robust volume patterns.' },
      { name: 'Image Prompt', content: 'An abstract, elegant representation of a candlestick chart depicting bullish momentum for {{coin}}.' },
      { name: 'Cover Image Prompt', content: 'Generate a funny editorial cartoon cover. Comic cartoon art style, bold outlines, vibrant colors, funny facial expressions. Purely visual composition with absolutely no text, no letters, no words, no dates, and no years written on the image.' },
      { name: 'Inline Image Prompt', content: 'A minimalist horizontal diagram displaying moving average crossovers and trading volume indicators.' },
      { name: 'Tags Prompt', content: 'crypto {{coin}} analysis trading finance {{community}}' },
      { name: 'Category Prompt', content: 'Market Analysis' },
      { name: 'Writing Style Prompt', content: 'Professional, objective, precise, and analytical with no speculative hype.' },
      { name: 'Grammar Prompt', content: 'Perfect grammatical construction, active voice, and clear concise sentences.' },
      { name: 'Formatting Prompt', content: 'Strict markdown layout including clear subheaders, bold keywords, and key stats tables.' },
      { name: 'Publishing Prompt', content: 'Prepare the generated draft for direct publication on the Hive/Blurt blockchain with target tag {{community}}.' }
    ];

    const insertPromptStmt = connection.prepare(`
      INSERT OR IGNORE INTO prompt_manager (name, content) VALUES (?, ?)
    `);

    for (const pr of requiredPrompts) {
      insertPromptStmt.run(pr.name, pr.content);
    }

    // Ensure at least some providers are enabled by default so market data works out of the box
    try {
      const enabledCount = (connection.prepare("SELECT COUNT(*) as count FROM api_providers WHERE enabled = 1").get() as any).count;
      if (enabledCount === 0) {
        connection.prepare("UPDATE api_providers SET enabled = 1 WHERE provider_name = 'Binance'").run();
        console.log("Automatically enabled Binance public provider to resolve bootstrapping constraints.");
      }
    } catch (err) {
      console.error("Failed to run api_providers auto-enable check:", err);
    }

    // Clean up Gate.io and CoinMarketCap if they are still in the database (Self-Healing)
    try {
      connection.prepare("DELETE FROM api_providers WHERE provider_name IN ('Gate.io', 'CoinMarketCap')").run();
      connection.prepare("UPDATE app_settings SET secondary_provider = 'None' WHERE secondary_provider = 'Gate.io'").run();
      connection.prepare("UPDATE app_settings SET fallback_provider = 'None' WHERE fallback_provider = 'CoinMarketCap'").run();
      console.log("Cleaned up Gate.io and CoinMarketCap from database.");
    } catch (err: any) {
      console.error("Failed to clean up old providers from database:", err.message);
    }

    // Ensure at least some default topics exist in topics table
    try {
      const topicCount = (connection.prepare("SELECT COUNT(*) as count FROM topics").get() as any).count;
      if (topicCount === 0) {
        const insertTopic = connection.prepare(`
          INSERT INTO topics (title, category, order_index, completed) VALUES (?, ?, ?, 0)
        `);
        insertTopic.run('Bitcoin Long-term Valuation Metrics', 'Market Analysis', 1);
        insertTopic.run('Ethereum Layer-2 Network Growth', 'Market Analysis', 2);
        insertTopic.run('Solana Transaction Speed and DeFi Dominance', 'Market Analysis', 3);
        insertTopic.run('The Rise of Decentralized AI Protocols', 'Market Analysis', 4);
        console.log("Automatically seeded default topics into topics table.");
      }
    } catch (err) {
      console.error("Failed to seed default topics:", err);
    }

    // Ensure all 4 system templates exist in article_templates
    try {
      const insertTemplateStmt = connection.prepare(`
        INSERT OR IGNORE INTO article_templates (name, description, language, structure_instructions, is_system)
        VALUES (?, ?, ?, ?, 1)
      `);
      const updateTemplateStmt = connection.prepare(`
        UPDATE article_templates
        SET description = ?, language = ?, structure_instructions = ?
        WHERE name = ? AND is_system = 1
      `);

      const defaultTemplates: any[] = [];

      // Delete the template named 'crypto' from article_templates
      connection.prepare("DELETE FROM article_templates WHERE name = 'crypto'").run();

      for (const t of defaultTemplates) {
        const check = connection.prepare("SELECT id FROM article_templates WHERE name = ?").get(t.name);
        if (!check) {
          insertTemplateStmt.run(t.name, t.description, t.language, t.structure_instructions);
        } else {
          updateTemplateStmt.run(t.description, t.language, t.structure_instructions, t.name);
        }
      }
      console.log("Database Self-Healing: Seeding/updating system article templates complete.");
    } catch (err: any) {
      console.error("Failed to seed/update article templates:", err.message);
    }
  })();

  logDbOperation('info', 'Database', 'SQLite Database initialization complete. WAL mode enabled.');
}

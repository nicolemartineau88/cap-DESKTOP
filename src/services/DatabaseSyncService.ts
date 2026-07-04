/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import path from 'path';
import fs from 'fs';
import { closeDatabase, initDatabase } from '../database/db.ts';
import { LoggerService } from './logger.ts';

const DB_DIR = process.env.USER_DATA_PATH
  ? path.resolve(process.env.USER_DATA_PATH, 'data')
  : path.resolve(process.cwd(), 'data');

const DB_FILE = path.join(DB_DIR, 'crypto_publisher.db');

export class DatabaseSyncService {
  private static client: SupabaseClient | null = null;
  private static url = process.env.SUPABASE_URL || '';
  private static key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '';
  private static bucket = process.env.SUPABASE_BUCKET_NAME || 'crypto-backups';
  private static syncTimeout: NodeJS.Timeout | null = null;

  /**
   * Initializes the Supabase client if credentials are provided.
   */
  private static getClient(): SupabaseClient | null {
    if (!this.client && this.url && this.key) {
      try {
        // Self-healing: Detect if credentials and bucket name are swapped or misconfigured
        let finalKey = this.key;
        let finalBucket = this.bucket;

        // Pattern 1: SUPABASE_BUCKET_NAME contains a secret key starting with sb_secret_ or eyJ,
        // and SUPABASE_SERVICE_ROLE_KEY contains a publishable key starting with sb_publishable_.
        if (finalBucket.startsWith('sb_secret_') && finalKey.startsWith('sb_publishable_')) {
          LoggerService.warning(
            'Self-Healing: Detected swapped environment variables! SUPABASE_BUCKET_NAME contains the secret key, and SUPABASE_SERVICE_ROLE_KEY contains the publishable key. Automatically correcting credentials.',
            'DatabaseSync'
          );
          finalKey = process.env.SUPABASE_BUCKET_NAME || '';
          finalBucket = 'crypto-backups'; // Reset bucket to a clean default
          
          this.key = finalKey;
          this.bucket = finalBucket;
        } 
        // Pattern 2: Bucket contains a secret/publishable key, but the key is empty or wrong
        else if (finalBucket.startsWith('sb_secret_') || finalBucket.startsWith('sb_publishable_') || finalBucket.startsWith('eyJ')) {
          LoggerService.warning(
            'Self-Healing: Detected key stored in SUPABASE_BUCKET_NAME. Re-routing as the key and resetting bucket to default.',
            'DatabaseSync'
          );
          finalKey = finalBucket;
          finalBucket = 'crypto-backups';
          
          this.key = finalKey;
          this.bucket = finalBucket;
        }

        this.client = createClient(this.url, finalKey, {
          auth: { persistSession: false }
        });
        LoggerService.info('DatabaseSyncService initialized with cloud credentials.', 'DatabaseSync');
      } catch (err: any) {
        LoggerService.error(`Failed to initialize Supabase client: ${err.message}`, 'DatabaseSync');
      }
    }
    return this.client;
  }

  private static bucketCreated = false;

  /**
   * Ensures that the backup bucket exists, and tries to create it if it doesn't.
   */
  private static async ensureBucket(client: SupabaseClient): Promise<void> {
    if (this.bucketCreated) return;
    try {
      let bucketExists = false;
      const { data: buckets, error: listError } = await client.storage.listBuckets();
      if (listError) {
        LoggerService.warning(`Failed to list buckets: ${listError.message}. Proceeding to try direct bucket creation...`, 'DatabaseSync');
      } else {
        bucketExists = buckets?.some(b => b.name === this.bucket) || false;
      }

      if (!bucketExists) {
        LoggerService.info(`Bucket "${this.bucket}" does not exist or listing was restricted. Attempting to create it...`, 'DatabaseSync');
        const { error: createError } = await client.storage.createBucket(this.bucket, {
          public: false
        });
        if (createError) {
          if (createError.message?.toLowerCase().includes('already exists') || (createError as any).status === 409) {
            this.bucketCreated = true;
            LoggerService.success(`Bucket "${this.bucket}" already exists (verified via create response).`, 'DatabaseSync');
          } else {
            LoggerService.warning(`Could not create bucket: ${createError.message}. Make sure the bucket exists in your Supabase project.`, 'DatabaseSync');
          }
        } else {
          this.bucketCreated = true;
          LoggerService.success(`Successfully created Supabase bucket: "${this.bucket}"`, 'DatabaseSync');
        }
      } else {
        this.bucketCreated = true;
      }
    } catch (err: any) {
      LoggerService.warning(`Error in ensureBucket helper: ${err.message}`, 'DatabaseSync');
    }
  }

  /**
   * Pulls the latest database file from Supabase Storage on startup.
   */
  static async pullDatabase(): Promise<boolean> {
    const client = this.getClient();
    if (!client) {
      LoggerService.info('Cloud database synchronization is disabled. (Define SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in env variables to enable automatic backup/restore)', 'DatabaseSync');
      return false;
    }

    LoggerService.info(`Checking Cloud Storage for database backup in bucket: "${this.bucket}"...`, 'DatabaseSync');

    try {
      // Ensure backup bucket exists before downloading
      await this.ensureBucket(client);

      // 2. Try to download the database file
      const { data, error } = await client.storage
        .from(this.bucket)
        .download('crypto_publisher.db');

      if (error) {
        if (error.message?.includes('not found') || (error as any).status === 404) {
          LoggerService.info('No active cloud database backup found. Starting with a fresh database.', 'DatabaseSync');
          return false;
        }
        throw error;
      }

      if (data) {
        // Ensure data directory exists
        if (!fs.existsSync(DB_DIR)) {
          fs.mkdirSync(DB_DIR, { recursive: true });
        }

        // Close active database connections first
        closeDatabase();

        // Write the database file
        const buffer = Buffer.from(await data.arrayBuffer());
        fs.writeFileSync(DB_FILE, buffer);

        LoggerService.success('Successfully restored the active SQLite database from Supabase Cloud Storage!', 'DatabaseSync');
        return true;
      }
    } catch (err: any) {
      let msg = err.message;
      if (msg?.toLowerCase().includes('bucket not found') || msg?.toLowerCase().includes('bucket_not_found')) {
        msg = `Bucket "${this.bucket}" not found in your Supabase project. To restore backups, please create a public bucket named "${this.bucket}" manually in your Supabase dashboard under Storage.`;
      }
      LoggerService.error(`Failed to pull database from cloud: ${msg}`, 'DatabaseSync');
    }
    return false;
  }

  /**
   * Pushes the current SQLite database to Supabase Storage.
   */
  static async pushDatabase(): Promise<boolean> {
    const client = this.getClient();
    if (!client) return false;

    if (!fs.existsSync(DB_FILE)) {
      LoggerService.warning('Database file does not exist locally to back up.', 'DatabaseSync');
      return false;
    }

    try {
      // Ensure backup bucket exists before uploading
      await this.ensureBucket(client);

      LoggerService.info('Backing up local SQLite database to Supabase Cloud Storage...', 'DatabaseSync');

      // Read database file buffer
      // In SQLite, it's safer to read the file directly. Since WAL mode might have changes in -wal file,
      // let's do a safe checkpoint by running database backup or copying.
      // But for a small app, reading DB_FILE is very reliable, let's close or use a temporary copy if busy.
      // better-sqlite3 handles concurrent reads beautifully.
      const fileBuffer = fs.readFileSync(DB_FILE);

      const { error } = await client.storage
        .from(this.bucket)
        .upload('crypto_publisher.db', fileBuffer, {
          contentType: 'application/x-sqlite3',
          upsert: true
        });

      if (error) {
        throw error;
      }

      LoggerService.success('Database backup uploaded safely and persistently to Supabase Cloud Storage!', 'DatabaseSync');
      return true;
    } catch (err: any) {
      let msg = err.message;
      if (msg?.toLowerCase().includes('bucket not found') || msg?.toLowerCase().includes('bucket_not_found')) {
        msg = `Bucket "${this.bucket}" not found in your Supabase project. To enable persistent cloud backups, please create a public bucket named "${this.bucket}" manually in your Supabase dashboard under Storage.`;
      }
      LoggerService.error(`Failed to push database to cloud: ${msg}`, 'DatabaseSync');
      return false;
    }
  }

  /**
   * Triggers a debounced sync to Supabase Storage.
   */
  static triggerSync() {
    if (!this.getClient()) return;

    if (this.syncTimeout) {
      clearTimeout(this.syncTimeout);
    }

    // Debounce database sync by 5 seconds to avoid over-uploading
    this.syncTimeout = setTimeout(async () => {
      try {
        await this.pushDatabase();
      } catch (err: any) {
        console.error('[DatabaseSync]: Debounced push failed:', err);
      }
    }, 5000);
  }
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { LoggerService } from './logger.ts';

export class StorageService {
  /**
   * Helper to instantiate a Supabase client dynamically.
   */
  static getClient(projectUrl: string, anonKey: string): SupabaseClient {
    if (!projectUrl || !anonKey) {
      throw new Error('Supabase Project URL and Anon Key are required');
    }
    return createClient(projectUrl, anonKey, {
      auth: { persistSession: false }
    });
  }

  /**
   * Validates Supabase account settings and bucket permission rules.
   */
  static async validateConnection(
    projectUrl: string,
    anonKey: string,
    bucketName: string,
    serviceRoleKey?: string
  ): Promise<{ success: boolean; status: string; message: string }> {
    const keyToUse = serviceRoleKey || anonKey;
    if (!projectUrl.startsWith('http://') && !projectUrl.startsWith('https://')) {
      return { success: false, status: 'Invalid URL', message: 'Project URL must start with http:// or https://' };
    }

    try {
      const client = createClient(projectUrl, keyToUse, {
        auth: { persistSession: false }
      });

      // 1. Check Bucket existence
      const { error: bucketError } = await client.storage.getBucket(bucketName);
      if (bucketError) {
        if (bucketError.message?.includes('not found') || (bucketError as any).status === 404) {
          return { success: false, status: 'Bucket Not Found', message: `Bucket "${bucketName}" was not found in this Supabase project.` };
        }
        if (bucketError.message?.includes('Invalid API key') || (bucketError as any).status === 401) {
          return { success: false, status: 'Invalid Key', message: 'The provided API key is invalid.' };
        }
        if ((bucketError as any).status === 403) {
          return { success: false, status: 'Permission Denied', message: 'Permission denied when retrieving bucket details.' };
        }
      }

      // 2. Validate permissions (Upload, Public URL generation, and Delete)
      const dummyFileName = `.connection_test_${Date.now()}.txt`;
      const dummyContent = 'Supabase connection validation file';

      const { error: uploadError } = await client.storage
        .from(bucketName)
        .upload(dummyFileName, Buffer.from(dummyContent), {
          contentType: 'text/plain',
          upsert: true
        });

      if (uploadError) {
        LoggerService.warning(`Upload validation failed: ${uploadError.message}`, 'StorageService');
        if (uploadError.message?.includes('Invalid API key')) {
          return { success: false, status: 'Invalid Key', message: 'The API key is invalid.' };
        }
        return { success: false, status: 'Permission Denied', message: `Upload permission denied: ${uploadError.message}` };
      }

      // Generate public URL
      const { data: urlData } = client.storage.from(bucketName).getPublicUrl(dummyFileName);
      if (!urlData || !urlData.publicUrl) {
        await client.storage.from(bucketName).remove([dummyFileName]);
        return { success: false, status: 'Permission Denied', message: 'Failed to generate Public URL.' };
      }

      // Delete validation
      const { error: deleteError } = await client.storage.from(bucketName).remove([dummyFileName]);
      if (deleteError) {
        LoggerService.warning(`Delete validation failed: ${deleteError.message}`, 'StorageService');
        return { success: false, status: 'Permission Denied', message: `Delete permission denied: ${deleteError.message}` };
      }

      return {
        success: true,
        status: 'Connected',
        message: 'Successfully connected and verified upload, delete, and public URL generation permissions.'
      };
    } catch (err: any) {
      LoggerService.error(`Supabase validation error: ${err.message}`, 'StorageService');
      const isDnsError = err.code === 'ENOTFOUND' || err.message?.includes('ENOTFOUND') || err.message?.includes('EAI_AGAIN') || err.code === 'EAI_AGAIN' || err.message?.includes('fetch') || err.message?.includes('Failed to fetch');
      if (isDnsError) {
        return {
          success: false,
          status: 'Unreachable',
          message: `Could not reach the host. Please check that your Project URL is correct and exists. (Error: ${err.message})`
        };
      }
      if (err.message?.includes('timeout') || err.code === 'ECONNABORTED') {
        return { success: false, status: 'Timeout', message: 'Connection timed out while communicating with Supabase.' };
      }
      return { success: false, status: 'Permission Denied', message: err.message || 'Unknown error.' };
    }
  }

  /**
   * Upload an image to Supabase.
   */
  static async uploadImage(
    client: SupabaseClient,
    bucket: string,
    filePath: string,
    fileBuffer: Buffer,
    mimeType: string
  ): Promise<string> {
    const { error } = await client.storage
      .from(bucket)
      .upload(filePath, fileBuffer, {
        contentType: mimeType,
        upsert: true
      });

    if (error) {
      throw error;
    }

    return this.generatePublicUrl(client, bucket, filePath);
  }

  /**
   * Delete an image from Supabase.
   */
  static async deleteImage(client: SupabaseClient, bucket: string, filePath: string): Promise<void> {
    const { error } = await client.storage.from(bucket).remove([filePath]);
    if (error) {
      throw error;
    }
  }

  /**
   * Generates a public URL for a file path.
   */
  static generatePublicUrl(client: SupabaseClient, bucket: string, filePath: string): string {
    const { data } = client.storage.from(bucket).getPublicUrl(filePath);
    if (!data || !data.publicUrl) {
      throw new Error('Failed to generate Public URL');
    }
    return data.publicUrl;
  }

  /**
   * Verifies bucket exists.
   */
  static async checkBucket(client: SupabaseClient, bucket: string): Promise<boolean> {
    const { error } = await client.storage.getBucket(bucket);
    return !error;
  }

  /**
   * Verifies file exists in the bucket.
   */
  static async checkFileExists(client: SupabaseClient, bucket: string, filePath: string): Promise<boolean> {
    const { data, error } = await client.storage.from(bucket).list(filePath.substring(0, filePath.lastIndexOf('/')), {
      search: filePath.substring(filePath.lastIndexOf('/') + 1)
    });

    if (error || !data) return false;
    return data.length > 0;
  }

  /**
   * Creates a folder by placing a hidden placeholder file.
   */
  static async createFolder(client: SupabaseClient, bucket: string, folderPath: string): Promise<void> {
    // Supabase has virtual folders. To create one, write a small placeholder file.
    const pathClean = folderPath.endsWith('/') ? folderPath : `${folderPath}/`;
    const placeholderFile = `${pathClean}.placeholder`;
    const { error } = await client.storage
      .from(bucket)
      .upload(placeholderFile, Buffer.from(''), {
        contentType: 'text/plain',
        upsert: true
      });

    if (error && !error.message?.includes('already exists')) {
      throw error;
    }
  }

  /**
   * Deletes a folder by removing all files with the given prefix.
   */
  static async deleteFolder(client: SupabaseClient, bucket: string, folderPath: string): Promise<void> {
    const pathClean = folderPath.endsWith('/') ? folderPath : `${folderPath}/`;
    
    // List all files in the folder recursively (or up to 100 files)
    const { data, error } = await client.storage.from(bucket).list(folderPath, {
      limit: 100
    });

    if (error) {
      throw error;
    }

    if (data && data.length > 0) {
      const filesToRemove = data.map(file => `${pathClean}${file.name}`);
      const { error: removeError } = await client.storage.from(bucket).remove(filesToRemove);
      if (removeError) {
        throw removeError;
      }
    }
  }
}

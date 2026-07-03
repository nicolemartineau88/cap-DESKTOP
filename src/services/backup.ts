/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import path from 'path';
import fs from 'fs';
import { getDatabase, logDbOperation, closeDatabase } from '../database/db.ts';

const DB_DIR = process.env.USER_DATA_PATH
  ? path.resolve(process.env.USER_DATA_PATH, 'data')
  : path.resolve(process.cwd(), 'data');

const BACKUP_DIR = path.join(DB_DIR, 'backups');
const DB_FILE = path.join(DB_DIR, 'crypto_publisher.db');

export class BackupService {
  /**
   * Initializes the backups directory if it doesn't exist.
   */
  private static ensureBackupDir() {
    if (!fs.existsSync(BACKUP_DIR)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
    }
  }

  /**
   * Generates a manual or automatic backup of the database file.
   * @param label A string identifying the backup trigger (e.g., 'manual', 'auto')
   */
  static createBackup(label = 'manual'): string {
    try {
      this.ensureBackupDir();
      
      const timestamp = new Date().toISOString()
        .replace(/[:.]/g, '-')
        .substring(0, 19);
      
      const backupFileName = `crypto_publisher_${label}_${timestamp}.db`;
      const backupPath = path.join(BACKUP_DIR, backupFileName);

      // We should use SQLite's backup API for safe hot-backups!
      // better-sqlite3 supports db.backup(filename) beautifully and safely!
      const db = getDatabase();
      
      // Perform the backup synchronously or via the better-sqlite3 backup API
      // Since db.backup() is asynchronous, we can use serialize/deserialize or simpler,
      // copy file since WAL mode handles checkpoints, but db.backup() is extremely elegant:
      // Note: better-sqlite3 .backup() is a promise-returning method!
      // Let's do a safe fs.copyFile since we are in a single-threaded node wrapper or db.backup()
      // Let's use db.backup() as it's the safest:
      
      db.backup(backupPath)
        .then(() => {
          logDbOperation('success', 'Backup', `Database backup successfully created: ${backupFileName}`, `Path: ${backupPath}`);
          console.log(`[BackupService]: Backup saved safely to ${backupPath}`);
        })
        .catch((err: any) => {
          // Fallback to manual file copy if backup API has issues
          fs.copyFileSync(DB_FILE, backupPath);
          logDbOperation('success', 'Backup', `Database backup created via file-copy: ${backupFileName}`, `Error fallback. Path: ${backupPath}`);
        });

      return backupFileName;
    } catch (error: any) {
      logDbOperation('error', 'Backup', `Database backup operation failed.`, error.message);
      throw error;
    }
  }

  /**
   * Lists all existing backup files.
   */
  static listBackups() {
    this.ensureBackupDir();
    try {
      if (!fs.existsSync(BACKUP_DIR)) return [];
      const files = fs.readdirSync(BACKUP_DIR);
      return files
        .filter((f) => f.endsWith('.db'))
        .map((file) => {
          const stats = fs.statSync(path.join(BACKUP_DIR, file));
          return {
            filename: file,
            size: stats.size,
            createdAt: stats.birthtime.toISOString(),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (error: any) {
      console.error('Failed to list backups:', error);
      return [];
    }
  }

  /**
   * Restores the database from a given backup filename.
   * To prevent file locks, it is highly recommended to safely restore using SQLite's built-in vacuum/restore or copying under file handles.
   */
  static restoreBackup(backupFileName: string): boolean {
    try {
      this.ensureBackupDir();
      const backupPath = path.join(BACKUP_DIR, backupFileName);
      if (!fs.existsSync(backupPath)) {
        throw new Error(`Backup file '${backupFileName}' does not exist.`);
      }

      // Close the current database connection if active using the helper
      closeDatabase();

      // Perform standard file restoration
      fs.copyFileSync(backupPath, DB_FILE);

      // Reinitialize DB connection and log success
      const db = getDatabase();
      logDbOperation('success', 'Backup', `Database restored successfully from backup: ${backupFileName}`);
      return true;
    } catch (error: any) {
      console.error('Backup restoration failed:', error);
      return false;
    }
  }
}

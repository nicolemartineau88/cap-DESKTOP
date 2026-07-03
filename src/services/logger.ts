/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { LogLevel, AppLog } from '../types';

const dataDir = process.env.USER_DATA_PATH
  ? path.resolve(process.env.USER_DATA_PATH, 'data')
  : path.resolve(process.cwd(), 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const logFilePath = path.join(dataDir, 'app.log');

/**
 * Service to manage system and user operation logs.
 * Writes to a local file for persistent historical access.
 */
export class LoggerService {
  private static writeToFile(entry: string) {
    try {
      fs.appendFileSync(logFilePath, entry, 'utf8');
    } catch (error) {
      console.error('Failed to append log to file:', error);
    }
  }

  static log(level: LogLevel, message: string, source = 'System'): AppLog {
    const timestamp = new Date().toISOString();
    const appLog: AppLog = { level, message, timestamp, source };
    const logLine = `[${timestamp}] [${level.toUpperCase()}] [${source}] - ${message}\n`;

    // Output to stdout for development server monitoring
    console.log(logLine.trim());

    // Persist to local filesystem
    this.writeToFile(logLine);

    return appLog;
  }

  static info(message: string, source = 'System'): AppLog {
    return this.log('info', message, source);
  }

  static warning(message: string, source = 'System'): AppLog {
    return this.log('warning', message, source);
  }

  static error(message: string, source = 'System'): AppLog {
    return this.log('error', message, source);
  }

  static success(message: string, source = 'System'): AppLog {
    return this.log('success', message, source);
  }

  /**
   * Retrieves the recent logs from the local text log file.
   */
  static getLogs(limit = 100): AppLog[] {
    try {
      if (!fs.existsSync(logFilePath)) {
        return [];
      }

      const content = fs.readFileSync(logFilePath, 'utf8');
      const lines = content.split('\n').filter((line) => line.trim() !== '');

      const parsed: AppLog[] = lines.map((line, index) => {
        const match = line.match(/^\[(.*?)\] \[(.*?)\] \[(.*?)\] - (.*?)$/);
        if (match) {
          return {
            id: index + 1,
            timestamp: match[1],
            level: match[2].toLowerCase() as LogLevel,
            source: match[3],
            message: match[4],
          };
        }
        return {
          id: index + 1,
          timestamp: new Date().toISOString(),
          level: 'info',
          source: 'System',
          message: line,
        };
      });

      // Return recent logs, sorted by newest first
      return parsed.slice(-limit).reverse();
    } catch (error) {
      console.error('Failed to read log file:', error);
      return [];
    }
  }

  /**
   * Clear the local log file.
   */
  static clearLogs(): void {
    try {
      if (fs.existsSync(logFilePath)) {
        fs.writeFileSync(logFilePath, '', 'utf8');
      }
    } catch (error) {
      console.error('Failed to clear log file:', error);
    }
  }
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { AppSettings } from '../types';

const dataDir = process.env.USER_DATA_PATH
  ? path.resolve(process.env.USER_DATA_PATH, 'data')
  : path.resolve(process.cwd(), 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const settingsFilePath = path.join(dataDir, 'settings.json');

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  language: 'en',
  windowSize: { width: 1200, height: 800 },
  windowPosition: { x: 100, y: 100 },
  recentProject: '',
};

/**
 * Service to manage persistent application settings.
 * Stores exactly five properties: theme, language, windowSize, windowPosition, and recentProject.
 */
export class SettingsStorage {
  /**
   * Retrieves current settings, defaulting if not found.
   */
  static getSettings(): AppSettings {
    try {
      if (!fs.existsSync(settingsFilePath)) {
        this.saveSettings(DEFAULT_SETTINGS);
        return DEFAULT_SETTINGS;
      }

      const content = fs.readFileSync(settingsFilePath, 'utf8');
      const parsed = JSON.parse(content);

      // Map to strictly specified fields to avoid unsolicited settings pollution
      return {
        theme: parsed.theme === 'light' ? 'light' : 'dark',
        language: ['en', 'es', 'fr', 'de', 'zh'].includes(parsed.language)
          ? parsed.language
          : 'en',
        windowSize: {
          width: Number(parsed.windowSize?.width) || DEFAULT_SETTINGS.windowSize.width,
          height: Number(parsed.windowSize?.height) || DEFAULT_SETTINGS.windowSize.height,
        },
        windowPosition: {
          x: typeof parsed.windowPosition?.x === 'number' ? parsed.windowPosition.x : DEFAULT_SETTINGS.windowPosition.x,
          y: typeof parsed.windowPosition?.y === 'number' ? parsed.windowPosition.y : DEFAULT_SETTINGS.windowPosition.y,
        },
        recentProject: typeof parsed.recentProject === 'string' ? parsed.recentProject : '',
      };
    } catch (error) {
      console.error('Failed to read settings from storage, reverting to default:', error);
      return DEFAULT_SETTINGS;
    }
  }

  /**
   * Persists partial or full settings.
   */
  static saveSettings(settings: Partial<AppSettings>): AppSettings {
    try {
      const current = this.getSettings();

      const updated: AppSettings = {
        theme: settings.theme ?? current.theme,
        language: settings.language ?? current.language,
        windowSize: settings.windowSize ?? current.windowSize,
        windowPosition: settings.windowPosition ?? current.windowPosition,
        recentProject: settings.recentProject ?? current.recentProject,
      };

      // Output exactly the properties allowed by specification
      const filteredJSON = {
        theme: updated.theme,
        language: updated.language,
        windowSize: updated.windowSize,
        windowPosition: updated.windowPosition,
        recentProject: updated.recentProject,
      };

      fs.writeFileSync(settingsFilePath, JSON.stringify(filteredJSON, null, 2), 'utf8');
      return updated;
    } catch (error) {
      console.error('Failed to save settings:', error);
      return {
        ...DEFAULT_SETTINGS,
        ...settings,
      } as AppSettings;
    }
  }
}

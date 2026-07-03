/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type Theme = 'dark' | 'light';

export type Language = 'en' | 'es' | 'fr' | 'de' | 'zh' | 'ar';

export interface WindowState {
  width: number;
  height: number;
  x?: number;
  y?: number;
  isMaximized: boolean;
}

export interface AppSettings {
  theme: Theme;
  language: Language;
  windowSize: { width: number; height: number };
  windowPosition: { x: number; y: number };
  recentProject: string;
}

export type LogLevel = 'info' | 'warning' | 'error' | 'success';

export interface AppLog {
  id?: number;
  level: LogLevel;
  message: string;
  timestamp: string;
  source: string;
}

export type ActivePage =
  | 'dashboard'
  | 'api-providers'
  | 'ai-providers'
  | 'style-manager'
  | 'topic-manager'
  | 'blurt-accounts'
  | 'supabase-manager'
  | 'article-editor'
  | 'preview'
  | 'scheduler'
  | 'logs'
  | 'settings'
  | 'about';

export interface NavigationItem {
  id: ActivePage;
  label: string;
  icon: string;
  category: 'core' | 'content' | 'channels' | 'system';
}

export interface HealthResponse {
  applicationName: string;
  version: string;
  status: 'healthy' | 'unhealthy';
  timestamp: string;
}

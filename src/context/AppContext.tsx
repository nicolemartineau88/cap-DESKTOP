/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import { ActivePage, AppSettings, AppLog, Theme, Language, HealthResponse } from '../types';
import { TRANSLATIONS } from '../utils/translations';

interface AppContextProps {
  activePage: ActivePage;
  setActivePage: (page: ActivePage) => void;
  theme: Theme;
  toggleTheme: () => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  settings: AppSettings;
  updateSettings: (settings: Partial<AppSettings>) => void;
  logs: AppLog[];
  addLog: (level: 'info' | 'warning' | 'error' | 'success', message: string, source?: string) => void;
  clearAllLogs: () => void;
  backendHealth: HealthResponse | null;
  checkBackendHealth: () => Promise<void>;
  reloadLogs: () => Promise<void>;
  t: (key: string) => string;
  // Shared market data synchronization fields
  prices: Record<string, any>;
  setPrices: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  activeProvider: string;
  setActiveProvider: (provider: string) => void;
  lastUpdated: string | null;
  setLastUpdated: (time: string | null) => void;
  fetchingMarketData: boolean;
  fetchMarketData: (forceFresh?: boolean) => Promise<Record<string, any>>;
}

const AppContext = createContext<AppContextProps | undefined>(undefined);

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  language: 'en',
  windowSize: { width: 1200, height: 800 },
  windowPosition: { x: 100, y: 100 },
  recentProject: 'Global Crypto Portfolio Alpha',
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Synchronous initialization from localStorage for ultra-fast startup/offline support
  const getInitialTheme = (): Theme => {
    const saved = localStorage.getItem('app_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return 'dark';
  };

  const getInitialLanguage = (): Language => {
    const saved = localStorage.getItem('app_language');
    if (saved && ['en', 'es', 'fr', 'de', 'zh', 'ar'].includes(saved)) return saved as Language;
    return 'en';
  };

  const getInitialSettings = (): AppSettings => {
    const saved = localStorage.getItem('app_settings');
    if (saved) {
      try {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
      } catch (e) {
        return DEFAULT_SETTINGS;
      }
    }
    return DEFAULT_SETTINGS;
  };

  const [settings, setSettingsState] = useState<AppSettings>(getInitialSettings);
  const [activePage, setActivePage] = useState<ActivePage>('dashboard');
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);
  const [logs, setLogs] = useState<AppLog[]>([]);
  const [backendHealth, setBackendHealth] = useState<HealthResponse | null>(null);

  // Shared market data states
  const [prices, setPrices] = useState<Record<string, any>>({});
  const [activeProvider, setActiveProvider] = useState<string>('Binance');
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [fetchingMarketData, setFetchingMarketData] = useState<boolean>(false);

  const fetchMarketData = async (forceFresh = false): Promise<Record<string, any>> => {
    setFetchingMarketData(true);
    try {
      const res = await axios.get(`/api/market-data?fresh=${forceFresh}`);
      if (res.data?.success) {
        setPrices(res.data.prices || {});
        setActiveProvider(res.data.activeProvider || 'Binance');
        setLastUpdated(res.data.timestamp || new Date().toISOString());
        return res.data.prices || {};
      }
      return {};
    } catch (err: any) {
      console.error('Failed to fetch market data:', err);
      throw err;
    } finally {
      setFetchingMarketData(false);
    }
  };

  // Load initial settings and logs from SQLite database on mount
  const loadDatabaseData = async () => {
    try {
      const settingsRes = await axios.get('/api/settings');
      if (settingsRes.data) {
        setSettingsState(settingsRes.data);
        setTheme(settingsRes.data.theme);
        setLanguageState(settingsRes.data.language);

        // Keep localStorage updated with DB values on load
        localStorage.setItem('app_theme', settingsRes.data.theme);
        localStorage.setItem('app_language', settingsRes.data.language);
        localStorage.setItem('app_settings', JSON.stringify(settingsRes.data));
      }
    } catch (error) {
      console.error('Failed to load settings from SQLite database API:', error);
    }

    try {
      const logsRes = await axios.get('/api/logs');
      if (Array.isArray(logsRes.data)) {
        setLogs(logsRes.data);
      }
    } catch (error) {
      console.error('Failed to load application logs from SQLite database API:', error);
    }
  };

  useEffect(() => {
    loadDatabaseData();
  }, []);

  // Sync theme with HTML document element classes for Tailwind support
  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }, [theme]);

  // Sync document direction (LTR/RTL) based on active language (e.g. Arabic)
  useEffect(() => {
    const root = window.document.documentElement;
    if (language === 'ar') {
      root.dir = 'rtl';
    } else {
      root.dir = 'ltr';
    }
  }, [language]);

  // Periodic Express backend health checks
  const checkBackendHealth = async () => {
    try {
      const res = await axios.get('/api/health');
      if (res.status === 200) {
        setBackendHealth(res.data);
      } else {
        setBackendHealth(null);
      }
    } catch (err) {
      setBackendHealth(null);
    }
  };

  useEffect(() => {
    checkBackendHealth();
    const interval = setInterval(checkBackendHealth, 8000);
    return () => clearInterval(interval);
  }, []);

  const toggleTheme = async () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    localStorage.setItem('app_theme', nextTheme);
    
    // Optimistic local state update
    setSettingsState((prev) => {
      const updated = { ...prev, theme: nextTheme };
      localStorage.setItem('app_settings', JSON.stringify(updated));
      return updated;
    });
    
    try {
      // Save directly to SQLite
      await axios.put('/api/settings', { theme: nextTheme });
      addLog('success', `Visual theme changed persistently to ${nextTheme.toUpperCase()}`, 'Visual Theme');
    } catch (error: any) {
      console.error('Failed to update theme in SQLite database:', error);
      addLog('error', `Failed to save visual theme to database: ${error.message}`, 'Visual Theme');
    }
  };

  const setLanguage = async (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('app_language', lang);
    setSettingsState((prev) => {
      const updated = { ...prev, language: lang };
      localStorage.setItem('app_settings', JSON.stringify(updated));
      return updated;
    });
    
    try {
      // Save directly to SQLite
      await axios.put('/api/settings', { language: lang });
      addLog('info', `Localization language set persistently to ${lang.toUpperCase()}`, 'Localization');
    } catch (error: any) {
      console.error('Failed to update language in SQLite database:', error);
      addLog('error', `Failed to save language setting: ${error.message}`, 'Localization');
    }
  };

  const updateSettings = async (newSettings: Partial<AppSettings>) => {
    setSettingsState((prev) => {
      const updated = { ...prev, ...newSettings };
      localStorage.setItem('app_settings', JSON.stringify(updated));
      return updated;
    });

    try {
      // Save directly to SQLite
      await axios.put('/api/settings', newSettings);
    } catch (error) {
      console.error('Failed to save updated settings in SQLite:', error);
    }
  };

  const reloadLogs = async () => {
    try {
      const res = await axios.get('/api/logs');
      if (Array.isArray(res.data)) {
        setLogs(res.data);
      }
    } catch (error) {
      console.error('Failed to refresh application logs:', error);
    }
  };

  const addLog = async (level: 'info' | 'warning' | 'error' | 'success', message: string, source = 'User UI') => {
    const tempLog: AppLog = {
      id: Date.now() + Math.random(),
      level,
      message,
      timestamp: new Date().toISOString(),
      source,
    };
    
    // Optimistic update of local UI logs buffer
    setLogs((prev) => [tempLog, ...prev].slice(0, 500));

    try {
      // Persist log inside SQLite database
      await axios.post('/api/logs', {
        level,
        message,
        source,
        details: null,
      });
    } catch (error) {
      console.error('Failed to persist log inside database:', error);
    }
  };

  const clearAllLogs = async () => {
    setLogs([]);
    try {
      await axios.delete('/api/logs');
      addLog('success', 'Database logs buffer successfully purged.', 'Logger');
    } catch (error: any) {
      console.error('Failed to clear persistent logs:', error);
      addLog('error', `Failed to purge logs from database: ${error.message}`, 'Logger');
    }
  };

  const t = (key: string): string => {
    const lang = language || 'en';
    const set = TRANSLATIONS[lang] || TRANSLATIONS['en'];
    return set[key] || TRANSLATIONS['en'][key] || key;
  };

  return (
    <AppContext.Provider
      value={{
        activePage,
        setActivePage,
        theme,
        toggleTheme,
        language,
        setLanguage,
        settings,
        updateSettings,
        logs,
        addLog,
        clearAllLogs,
        backendHealth,
        checkBackendHealth,
        reloadLogs,
        t,
        prices,
        setPrices,
        activeProvider,
        setActiveProvider,
        lastUpdated,
        setLastUpdated,
        fetchingMarketData,
        fetchMarketData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};

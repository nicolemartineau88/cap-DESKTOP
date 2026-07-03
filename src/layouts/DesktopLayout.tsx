/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { ActivePage, NavigationItem } from '../types';
import {
  Home,
  FileText,
  Eye,
  Calendar,
  Users,
  Database,
  Server,
  Brain,
  Sliders,
  Terminal,
  Settings,
  Info,
  Sun,
  Moon,
  ShieldCheck,
  Cpu,
  Globe,
  Clock,
  List,
} from 'lucide-react';

const NAVIGATION_ITEMS: NavigationItem[] = [
  // Core Group
  { id: 'dashboard', label: 'Dashboard', icon: 'Home', category: 'core' },
  { id: 'article-editor', label: 'Article Editor', icon: 'FileText', category: 'core' },
  { id: 'preview', label: 'Publishing Preview', icon: 'Eye', category: 'core' },
  // Content Group
  { id: 'scheduler', label: 'Scheduler', icon: 'Calendar', category: 'content' },
  { id: 'topic-manager', label: 'Topic Manager', icon: 'List', category: 'content' },
  { id: 'blurt-accounts', label: 'Blurt Accounts', icon: 'Users', category: 'content' },
  { id: 'supabase-manager', label: 'Supabase Sync', icon: 'Database', category: 'content' },
  // Channels Group
  { id: 'api-providers', label: 'API Providers', icon: 'Server', category: 'channels' },
  { id: 'ai-providers', label: 'AI Providers', icon: 'Brain', category: 'channels' },
  // System Group
  { id: 'style-manager', label: 'AI Style Settings', icon: 'Sliders', category: 'system' },
  { id: 'logs', label: 'System Logs', icon: 'Terminal', category: 'system' },
  { id: 'settings', label: 'App Settings', icon: 'Settings', category: 'system' },
  { id: 'about', label: 'About Shell', icon: 'Info', category: 'system' },
];

export const DesktopLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activePage, setActivePage, theme, toggleTheme, language, settings, backendHealth, t } = useApp();
  const [currentTime, setCurrentTime] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(now.toUTCString().replace('GMT', 'UTC'));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const getIcon = (name: string) => {
    switch (name) {
      case 'Home': return <Home className="h-4.5 w-4.5" />;
      case 'FileText': return <FileText className="h-4.5 w-4.5" />;
      case 'Eye': return <Eye className="h-4.5 w-4.5" />;
      case 'Calendar': return <Calendar className="h-4.5 w-4.5" />;
      case 'Users': return <Users className="h-4.5 w-4.5" />;
      case 'Database': return <Database className="h-4.5 w-4.5" />;
      case 'Server': return <Server className="h-4.5 w-4.5" />;
      case 'Brain': return <Brain className="h-4.5 w-4.5" />;
      case 'Sliders': return <Sliders className="h-4.5 w-4.5" />;
      case 'Terminal': return <Terminal className="h-4.5 w-4.5" />;
      case 'Settings': return <Settings className="h-4.5 w-4.5" />;
      case 'Info': return <Info className="h-4.5 w-4.5" />;
      case 'List': return <List className="h-4.5 w-4.5" />;
      default: return <Info className="h-4.5 w-4.5" />;
    }
  };

  const categories = [
    { key: 'core', label: 'Core Dashboard' },
    { key: 'content', label: 'Editorial & Backups' },
    { key: 'channels', label: 'Integrations & Nodes' },
    { key: 'system', label: 'Engine & Console' },
  ];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 dark:bg-[#0F172A] text-slate-850 dark:text-slate-300 font-sans select-none">
      {/* 1. LEFT SIDEBAR */}
      <aside className="w-64 border-r border-slate-200 dark:border-slate-850 bg-slate-100 dark:bg-[#020617] flex flex-col shrink-0">
        {/* Brand Banner */}
        <div className="h-14 px-5 border-b border-slate-200 dark:border-slate-850 flex items-center justify-between bg-slate-200/30 dark:bg-[#020617]">
          <div className="flex items-center gap-3">
            <div className="h-7 w-7 rounded-lg bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 shadow-[0_0_10px_rgba(99,102,241,0.4)]">
              <Cpu className="h-4 w-4" />
            </div>
            <span className="font-bold text-sm tracking-tight bg-gradient-to-r from-slate-900 to-slate-500 dark:from-white dark:to-slate-400 bg-clip-text text-transparent">
              CAP Desktop
            </span>
          </div>
          {/* Custom Window Controls Decorator from theme design */}
          <div className="flex gap-1.5">
            <div className="w-2 h-2 rounded-full bg-indigo-500 opacity-60"></div>
            <div className="w-2 h-2 rounded-full bg-slate-600 opacity-60"></div>
            <div className="w-2 h-2 rounded-full bg-slate-500 opacity-60"></div>
          </div>
        </div>

        {/* Navigation Categories and Items */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {categories.map((cat) => (
            <div key={cat.key} className="space-y-1.5">
              <span className="px-3 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
                {t(`cat_${cat.key}`)}
              </span>
              <div className="space-y-0.5">
                {NAVIGATION_ITEMS.filter((item) => item.category === cat.key).map((item) => {
                  const isActive = activePage === item.id;
                  const itemKey = item.id.replace(/-/g, '_');
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActivePage(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold tracking-wide transition-all cursor-pointer border ${
                        isActive
                          ? 'bg-indigo-50/80 dark:bg-slate-800/50 text-indigo-600 dark:text-white border-indigo-200/50 dark:border-slate-700/50 shadow-[0_2px_8px_rgba(99,102,241,0.05)]'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/40 dark:hover:bg-slate-800/30 hover:text-slate-900 dark:hover:text-white border-transparent'
                      }`}
                    >
                      <span className={isActive ? 'text-indigo-500 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'}>
                        {getIcon(item.icon)}
                      </span>
                      <span>{t(itemKey)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Desktop Process status */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-850 bg-slate-200/20 dark:bg-slate-900/10 space-y-2">
          <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
            <span>{t('engine_component')}</span>
            <span>{t('status')}</span>
          </div>
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-slate-600 dark:text-slate-400">{t('express_process')}</span>
            <span className={`inline-flex items-center gap-1.5 font-bold ${backendHealth ? 'text-emerald-500' : 'text-rose-500'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${backendHealth ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.4)] animate-pulse' : 'bg-rose-500'}`}></span>
              {backendHealth ? t('online') : t('offline')}
            </span>
          </div>
        </div>
      </aside>

      {/* 2. MAIN CONTAINER COLUMN */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* 3. TOP HEADER */}
        <header className="h-14 border-b border-slate-200 dark:border-slate-850 bg-white/90 dark:bg-[#020617]/90 backdrop-blur-md px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-4">
            <span className="text-slate-400 dark:text-slate-500 font-mono text-xs">/ {activePage.replace('-', ' ')}</span>
            <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-50 capitalize">
              {t(activePage.replace(/-/g, '_'))} {t('overview')}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            {/* Express Server Health Widget */}
            <div className="hidden sm:flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              <span className="relative flex h-2 w-2">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${backendHealth ? 'bg-emerald-400' : 'bg-rose-400'}`}></span>
                <span className={`relative inline-flex rounded-full h-2 w-2 ${backendHealth ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
              </span>
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                {t('express_status')}: {backendHealth ? t('online') : t('offline')}
              </span>
            </div>

            {/* Theme Toggle Button */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer transition-colors border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#020617]"
              title="Toggle Appearance Theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4 text-indigo-500" />}
            </button>
          </div>
        </header>

        {/* 4. MAIN CONTENT AREA */}
        <main className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-[#0F172A]">
          <div className="max-w-6xl mx-auto h-full">
            {children}
          </div>
        </main>

        {/* 5. BOTTOM STATUS BAR */}
        <footer className="h-7 border-t border-slate-200 dark:border-slate-850 bg-slate-100 dark:bg-[#020617] px-5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 shrink-0 font-mono">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 text-emerald-500 font-semibold">
              <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_5px_rgba(16,185,129,0.5)]"></div>
              <span>{t('sqlite_connected')}</span>
            </span>
            <span className="hidden md:inline text-slate-300 dark:text-slate-800">|</span>
            <span className="hidden md:inline">
              {t('sqlite_path')}: <strong className="text-slate-700 dark:text-slate-300">data/crypto_publisher.db</strong>
            </span>
          </div>

          <div className="flex items-center gap-4 font-semibold">
            <span className="flex items-center gap-1">
              <Globe className="h-3.5 w-3.5 text-slate-400" />
              <span>{t('lang')}: {language.toUpperCase()}</span>
            </span>
            <span className="text-slate-300 dark:text-slate-800">|</span>
            <span className="flex items-center gap-1 text-indigo-500">
              <Clock className="h-3.5 w-3.5" />
              <span>{currentTime || t('syncing_time')}</span>
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
};

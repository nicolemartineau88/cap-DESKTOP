/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Terminal, Trash2, ShieldAlert, CheckCircle2, Info, AlertTriangle, Download, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const Logs: React.FC = () => {
  const { logs, clearAllLogs, t, language } = useApp();
  const [filter, setFilter] = useState<'all' | 'info' | 'warning' | 'error' | 'success'>('all');
  const [search, setSearch] = useState('');

  const filteredLogs = logs.filter((log) => {
    const matchesFilter = filter === 'all' || log.level === filter;
    const matchesSearch = 
      log.message.toLowerCase().includes(search.toLowerCase()) || 
      (log.source || '').toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const getLevelStyles = (level: string) => {
    switch (level) {
      case 'success':
        return { text: 'text-emerald-500', bg: 'bg-emerald-500/10 border-emerald-500/20', icon: CheckCircle2 };
      case 'warning':
        return { text: 'text-amber-500', bg: 'bg-amber-500/10 border-amber-500/20', icon: AlertTriangle };
      case 'error':
        return { text: 'text-rose-500', bg: 'bg-rose-500/10 border-rose-500/20', icon: ShieldAlert };
      default:
        return { text: 'text-indigo-500', bg: 'bg-indigo-500/10 border-indigo-500/20', icon: Info };
    }
  };

  const handleExport = () => {
    try {
      const dataStr = JSON.stringify(logs, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `crypto_auto_publisher_logs_${new Date().toISOString().split('T')[0]}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export system logs:', err);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50" id="logs-title">{t('logs_title')}</h1>
          <p className="text-sm text-slate-500 mt-1">{t('logs_subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            disabled={logs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 px-3.5 py-2 text-sm font-semibold text-indigo-500 hover:bg-indigo-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            id="btn-export-logs"
          >
            <Download className="h-4 w-4" /> {t('export_logs')}
          </button>
          <button
            onClick={clearAllLogs}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 px-3.5 py-2 text-sm font-semibold text-rose-500 hover:bg-rose-500/20 transition-colors cursor-pointer"
            id="btn-clear-logs"
          >
            <Trash2 className="h-4 w-4" /> {t('clear_logs')}
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {(['all', 'info', 'success', 'warning', 'error'] as const).map((type) => (
            <button
              key={type}
              onClick={() => setFilter(type)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer capitalize ${
                filter === type
                  ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                  : 'bg-white dark:bg-slate-900/40 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              id={`filter-logs-${type}`}
            >
              {t(`log_${type}`)}
            </button>
          ))}
        </div>

        {/* Keyword Search Input */}
        <div className="relative w-full md:w-80">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400 dark:text-slate-500">
            <Search className="h-4 w-4" />
          </span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('search_placeholder')}
            className="w-full pl-9 pr-4 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-950 dark:text-slate-50 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:focus:ring-indigo-500"
            id="input-search-logs"
          />
        </div>
      </div>

      {/* Terminal View */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 p-6 overflow-hidden shadow-sm" id="logs-terminal-container">
        <div className="flex items-center gap-2 pb-4 border-b border-slate-800 text-slate-400 font-mono text-xs">
          <Terminal className="h-4 w-4 text-slate-500" />
          <span>{t('local_reconciliation_buffer')} // {filteredLogs.length} {t('logs_matched')}</span>
        </div>

        <div className="mt-4 space-y-3 font-mono text-xs max-h-96 overflow-y-auto pr-2">
          {filteredLogs.length === 0 ? (
            <p className="text-slate-600 text-center py-8">{t('no_matching_logs')}</p>
          ) : (
            filteredLogs.map((log) => {
              const { text, bg } = getLevelStyles(log.level);
              return (
                <div key={log.id} className="flex items-start gap-3 py-1 hover:bg-slate-900/50 rounded px-2" id={`log-item-${log.id}`}>
                  <span className="text-slate-600 select-none">
                    {new Date(log.timestamp).toLocaleTimeString(language)}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${bg} ${text}`}>
                    {log.level.toUpperCase()}
                  </span>
                  <span className="text-indigo-400 font-semibold">{log.source}</span>
                  <span className="text-slate-300 break-all">{log.message}</span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </motion.div>
  );
};

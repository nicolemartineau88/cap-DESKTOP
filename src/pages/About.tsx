/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { Info, Terminal, Cpu, Copyright } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const About: React.FC = () => {
  const { t } = useApp();

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-6 max-w-4xl"
    >
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{t('about_title')}</h1>
        <p className="text-sm text-slate-500 mt-1">{t('about_subtitle')}</p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-6 space-y-6 backdrop-blur-xs">
        <div className="flex flex-col md:flex-row md:items-center gap-6 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div className="h-16 w-16 rounded-2xl overflow-hidden flex items-center justify-center shadow-lg shrink-0 border border-slate-200/50 dark:border-slate-800">
            <img src="/logo.svg" className="h-full w-full object-cover" alt="Blurt publisher Logo" referrerPolicy="no-referrer" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">{t('crypto_auto_publisher')}</h3>
            <p className="text-xs text-slate-500 mt-1">{t('production_version')}: <strong>1.0.0 (Phase 1 Baseline)</strong></p>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
              {t('app_desc')}
            </p>
          </div>
        </div>

        {/* System parameters */}
        <div className="space-y-4">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Terminal className="h-4 w-4 text-indigo-500" /> {t('compiled_system_deps')}
          </h4>
          
          <div className="grid gap-3 sm:grid-cols-2 font-mono text-xs">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800/80 flex justify-between">
              <span className="text-slate-500">{t('electron_gui_framework')}</span>
              <span className="text-indigo-600 dark:text-indigo-400 font-bold">{t('node_runtime_shell')}</span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800/80 flex justify-between">
              <span className="text-slate-500">{t('express_server_core')}</span>
              <span className="text-indigo-600 dark:text-indigo-400 font-bold">{t('express_v4')}</span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800/80 flex justify-between">
              <span className="text-slate-500">{t('sqlite_local_core')}</span>
              <span className="text-indigo-600 dark:text-indigo-400 font-bold">{t('better_sqlite3')}</span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800/80 flex justify-between">
              <span className="text-slate-500">{t('react_state_core')}</span>
              <span className="text-indigo-600 dark:text-indigo-400 font-bold">{t('react_19_motion')}</span>
            </div>
          </div>
        </div>

        {/* License agreement credit line */}
        <div className="pt-4 flex gap-2 items-center text-xs text-slate-500">
          <Copyright className="h-4 w-4" />
          <span>{t('license_line')}</span>
        </div>
      </div>
    </motion.div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import axios from 'axios';
import { Settings, Moon, Sun, Languages, Database, FolderGit, Save, ShieldAlert, Download, RefreshCw, Plus, Check, Upload, UploadCloud, Info } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Language } from '../types';

interface BackupFile {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  label: string;
}

export const SettingsPage: React.FC = () => {
  const { theme, toggleTheme, language, setLanguage, settings, updateSettings, addLog, t } = useApp();
  const [backups, setBackups] = useState<BackupFile[]>([]);
  const [backupsLoading, setBackupsLoading] = useState<boolean>(true);
  const [backupLabel, setBackupLabel] = useState<string>('');
  const [creatingBackup, setCreatingBackup] = useState<boolean>(false);
  const [restoringFilename, setRestoringFilename] = useState<string | null>(null);

  const fetchBackups = async () => {
    try {
      const res = await axios.get('/api/backups');
      if (Array.isArray(res.data)) {
        setBackups(res.data);
      }
    } catch (err: any) {
      console.error('Failed to load database backups:', err);
    } finally {
      setBackupsLoading(false);
    }
  };

  useEffect(() => {
    fetchBackups();
  }, []);

  const handleRecentProjectChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateSettings({ recentProject: e.target.value });
  };

  const saveConfiguration = () => {
    addLog('success', 'Configuration options persistently saved to SQLite.', 'Settings');
  };

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingBackup(true);
    const label = backupLabel.trim() || 'manual';
    addLog('info', `Initiating SQLite database hot backup with label: "${label}"...`, 'Database Backup');

    try {
      const res = await axios.post('/api/backups', { label });
      if (res.data.success) {
        addLog('success', `SQLite backup created successfully: ${res.data.filename}`, 'Database Backup');
        setBackupLabel('');
        await fetchBackups();
      }
    } catch (err: any) {
      addLog('error', `Database backup failed: ${err.message}`, 'Database Backup');
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleRestoreBackup = async (filename: string) => {
    if (!window.confirm('WARNING: Restoring this backup will replace your active database. The application state will reload. Continue?')) {
      return;
    }

    setRestoringFilename(filename);
    addLog('warning', `Replacing active SQLite database with backup: ${filename}...`, 'Database Backup');

    try {
      const res = await axios.post('/api/backups/restore', { filename });
      if (res.data.success) {
        addLog('success', `Database hot backup restored successfully. Core connection re-established.`, 'Database Backup');
        // Instantly force-reload location to apply database updates cleanly
        setTimeout(() => {
          window.location.reload();
        }, 1200);
      }
    } catch (err: any) {
      addLog('error', `Database restoration failed: ${err.message}`, 'Database Backup');
      setRestoringFilename(null);
    }
  };

  const [importing, setImporting] = useState<boolean>(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<boolean>(false);

  const handleDownloadDatabase = () => {
    addLog('info', 'Preparing database for download...', 'Database Export');
    window.open('/api/backups/download-active', '_blank');
  };

  const handleUploadDatabase = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!window.confirm('WARNING: Uploading and restoring this database will overwrite all your current configurations, accounts, templates, schedules, and active logs. Continue?')) {
      return;
    }

    setImporting(true);
    setImportError(null);
    setImportSuccess(false);
    addLog('warning', `Uploading database file: "${file.name}"...`, 'Database Import');

    const formData = new FormData();
    formData.append('database', file);

    try {
      const res = await axios.post('/api/backups/upload-restore', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (res.data.success) {
        setImportSuccess(true);
        addLog('success', 'Database successfully restored from local backup file!', 'Database Import');
        setTimeout(() => {
          window.location.reload();
        }, 1500);
      }
    } catch (err: any) {
      const msg = err.response?.data?.error || err.message || 'Import failed';
      setImportError(msg);
      addLog('error', `Failed to restore database from local file: ${msg}`, 'Database Import');
    } finally {
      setImporting(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{t('app_config_title')}</h1>
          <p className="text-sm text-slate-500 mt-1">{t('app_config_subtitle')}</p>
        </div>
        <button
          onClick={saveConfiguration}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-semibold text-white transition-colors cursor-pointer shadow-sm shadow-indigo-500/10"
        >
          <Save className="h-4 w-4" /> {t('save_config')}
        </button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Appearance & Language */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-6 space-y-4 backdrop-blur-xs">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Sun className="h-4 w-4 text-amber-500" /> {t('visual_localization')}
            </h2>

            <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800/50">
              <div>
                <span className="text-sm font-medium text-slate-850 dark:text-slate-200">{t('app_theme')}</span>
                <p className="text-xs text-slate-500">{t('theme_description')}</p>
              </div>
              <button
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-850 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition-colors border border-slate-200 dark:border-slate-700"
              >
                {theme === 'dark' ? (
                  <>
                    <Moon className="h-3.5 w-3.5 text-indigo-500" /> {t('dark_mode')}
                  </>
                ) : (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-500" /> {t('light_mode')}
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-between py-2">
              <div>
                <span className="text-sm font-medium text-slate-850 dark:text-slate-200">{t('system_language')}</span>
                <p className="text-xs text-slate-500">{t('lang_description')}</p>
              </div>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as any)}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-850 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 cursor-pointer focus:ring-0 focus:outline-none"
              >
                <option value="en">English (EN)</option>
                <option value="ar">العربية (AR)</option>
                <option value="es">Español (ES)</option>
                <option value="fr">Français (FR)</option>
                <option value="de">Deutsch (DE)</option>
                <option value="zh">中文 (ZH)</option>
              </select>
            </div>
          </div>

          {/* Directory & Workspace settings */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-6 space-y-4 backdrop-blur-xs">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <FolderGit className="h-4 w-4 text-indigo-500" /> {t('workspace_paths')}
            </h2>

            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">{t('recent_project_folder')}</label>
              <input
                type="text"
                value={settings.recentProject}
                onChange={handleRecentProjectChange}
                className="mt-2 w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-850 dark:text-slate-200 font-mono focus:ring-1 focus:ring-indigo-500 focus:outline-none"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">{t('local_project_path')}: ./data/projects/{settings.recentProject.toLowerCase().replace(/\s+/g, '-')}/</span>
            </div>

            <div className="pt-2">
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">{t('window_layout')}</label>
              <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs text-slate-500">
                <div className="bg-slate-50 dark:bg-slate-950 p-2.5 rounded-lg border border-slate-100 dark:border-slate-850">
                  {t('window_size')}: {settings.windowSize.width} x {settings.windowSize.height}px
                </div>
                <div className="bg-slate-50 dark:bg-slate-950 p-2.5 rounded-lg border border-slate-100 dark:border-slate-850">
                  {t('window_position')}: X: {settings.windowPosition.x}, Y: {settings.windowPosition.y}
                </div>
              </div>
            </div>
          </div>

          {/* Automatic Updates Architecture */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-6 space-y-4 backdrop-blur-xs">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-emerald-500 animate-spin-slow" /> {t('auto_updates')}
            </h2>
            <p className="text-xs text-slate-500">
              {t('auto_updates_desc')}
            </p>
            <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800/50">
              <div>
                <span className="text-sm font-medium text-slate-850 dark:text-slate-200">{t('current_version')}</span>
                <p className="text-xs text-slate-500">{t('production_release')}</p>
              </div>
              <span className="font-mono text-xs font-bold text-emerald-500 bg-emerald-500/10 px-2.5 py-0.5 rounded border border-emerald-500/20">
                {t('stable_version')}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2">
              <div>
                <span className="text-sm font-medium text-slate-850 dark:text-slate-200">{t('updates_status')}</span>
                <p className="text-xs text-slate-500">{t('ready_rollout')}</p>
              </div>
              <button
                onClick={async () => {
                  try {
                    const res = await axios.get('/api/updates/check');
                    alert(`Update Check:\n\n${res.data.releaseNotes}`);
                  } catch (err: any) {
                    alert('Update validation channel timed out.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 text-xs font-semibold text-indigo-500 cursor-pointer transition-colors"
              >
                {t('check_updates')}
              </button>
            </div>
          </div>
        </div>

        {/* SQLite Database Backup System */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-6 space-y-4 backdrop-blur-xs">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Database className="h-4.5 w-4.5 text-indigo-500" /> {t('db_backup_title')}
            </h2>
            <p className="text-xs text-slate-500">
              {t('db_backup_desc')}
            </p>

            <form onSubmit={handleCreateBackup} className="flex gap-2 items-end pt-2">
              <div className="flex-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">{t('backup_name_label')}</label>
                <input
                  type="text"
                  placeholder="e.g. before-upgrade"
                  value={backupLabel}
                  onChange={(e) => setBackupLabel(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-850 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={creatingBackup}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer h-9 shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" /> {t('backup_btn')}
              </button>
            </form>

            <div className="space-y-2.5 pt-4 border-t border-slate-100 dark:border-slate-800/80">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">{t('available_captures')}</h3>
              
              {backupsLoading ? (
                <div className="text-xs text-slate-450 text-center py-4">{t('scanning_backups')}</div>
              ) : backups.length === 0 ? (
                <div className="text-xs text-slate-450 border border-dashed border-slate-200 dark:border-slate-850 rounded-lg p-6 text-center bg-slate-50/50 dark:bg-slate-950/20">
                  {t('no_backups')}
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {backups.map((bk) => (
                    <div
                      key={bk.filename}
                      className="p-3 bg-slate-50 dark:bg-slate-950/40 rounded-lg border border-slate-150 dark:border-slate-850 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-850 dark:text-slate-150 flex items-center gap-1.5">
                          <span className="truncate max-w-[120px]">{bk.label}</span>
                          <span className="text-[9px] uppercase tracking-wider bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold px-1 py-0.2 rounded">
                            {bk.sizeBytes ? formatBytes(bk.sizeBytes) : '16 KB'}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">{bk.filename}</p>
                      </div>

                      <button
                        onClick={() => handleRestoreBackup(bk.filename)}
                        disabled={restoringFilename !== null}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900 border border-indigo-150 dark:border-indigo-900 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 cursor-pointer"
                      >
                        <RefreshCw className={`h-3 w-3 ${restoringFilename === bk.filename ? 'animate-spin' : ''}`} /> {t('restore_btn')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Durable Backup & Restore (Local File) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-6 space-y-4 backdrop-blur-xs">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Download className="h-4.5 w-4.5 text-emerald-500" /> {language === 'ar' ? 'حفظ واستيراد يدوي (ملف خارجي)' : 'Manual Export & Import (External File)'}
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {language === 'ar' 
                ? 'نظرًا لأن هذا التطبيق يعمل في بيئة سحابية مؤقتة، فإن البيانات يتم حذفها تلقائيًا عند إعادة تشغيل التطبيق أو تحديث الكود. لتجنب ذلك، نوصي بشدة بتنزيل نسخة احتياطية من قاعدة البيانات على جهاز الكمبيوتر الخاص بك، واستعادتها في أي وقت بنقرة واحدة.' 
                : 'Because this application runs in an ephemeral cloud container, your data (accounts, templates, configurations) will reset when the server restarts or redeploys. To prevent data loss, you can download a full database backup file (.db) to your local machine and restore it at any time in one click.'}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {/* Download Active DB */}
              <button
                onClick={handleDownloadDatabase}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-xs font-semibold shadow-sm cursor-pointer transition-colors"
              >
                <Download className="h-4 w-4" /> {language === 'ar' ? 'تنزيل قاعدة البيانات النشطة (.db)' : 'Download Active Database (.db)'}
              </button>

              {/* Upload & Restore DB */}
              <label className="relative inline-flex items-center justify-center gap-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-50 px-4 py-2.5 text-xs font-semibold cursor-pointer border border-slate-250 dark:border-slate-700 transition-colors">
                <Upload className="h-4 w-4 text-slate-550" /> {importing ? (language === 'ar' ? 'جاري الاستيراد...' : 'Importing...') : (language === 'ar' ? 'رفع واستعادة قاعدة بيانات' : 'Upload & Restore Database')}
                <input
                  type="file"
                  accept=".db"
                  onChange={handleUploadDatabase}
                  disabled={importing}
                  className="hidden"
                />
              </label>
            </div>

            {importError && (
              <div className="text-xs text-red-500 bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>{importError}</span>
              </div>
            )}

            {importSuccess && (
              <div className="text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3 flex items-start gap-2 animate-pulse">
                <Check className="h-4 w-4 shrink-0" />
                <span>{language === 'ar' ? 'تمت استعادة قاعدة البيانات بنجاح! جاري تحديث الصفحة...' : 'Database restored successfully! Reloading page...'}</span>
              </div>
            )}
          </div>

          {/* Cloud Sync (Supabase Persistence) */}
          <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-6 space-y-4">
            <h2 className="text-base font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-2">
              <UploadCloud className="h-4.5 w-4.5" /> {language === 'ar' ? 'مزامنة سحابية تلقائية (خيار ممتاز)' : 'Automatic Cloud Synchronization'}
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {language === 'ar'
                ? 'للحصول على مزامنة كاملة وتلقائية 100٪ تمنع حذف البيانات نهائيًا وتعمل في الخلفية، يمكنك ربط التطبيق بمشروع Supabase الخاص بك. عند إدخال المعطيات التالية في لوحة المتغيرات والسرية (Secrets) في واجهة AI Studio، سيقوم التطبيق بمزامنة قاعدة البيانات تلقائيًا في الخلفية.'
                : 'For 100% automated, zero-touch persistence that runs continuously in the background, you can connect your own Supabase project. Add the following environment variables to your Secrets panel in the AI Studio sidebar:'}
            </p>

            <div className="bg-slate-900/50 dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2.5 font-mono text-[11px] text-slate-400 select-all">
              <div className="flex justify-between items-center py-1 border-b border-slate-800/50">
                <span className="text-slate-200 font-semibold">SUPABASE_URL</span>
                <span className="text-indigo-400 text-xs">https://your-project.supabase.co</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-slate-800/50">
                <span className="text-slate-200 font-semibold">SUPABASE_SERVICE_ROLE_KEY</span>
                <span className="text-indigo-400 text-xs">your-secret-service-role-key</span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-slate-200 font-semibold">SUPABASE_BUCKET_NAME</span>
                <span className="text-indigo-400 text-xs">crypto-backups</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 bg-indigo-500/10 border border-indigo-500/20 rounded-lg p-3 text-[11px] text-indigo-700 dark:text-indigo-300">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-indigo-500" />
              <span>
                {language === 'ar'
                  ? 'بمجرد إدخال هذه المتغيرات، سيقوم التطبيق بالاتصال بمشروعك واستعادة البيانات عند التشغيل وحفظها تلقائيًا عند أي تعديل!'
                  : 'Once these variables are set, the app will automatically restore the database on startup and backup all changes to your cloud bucket instantly!'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

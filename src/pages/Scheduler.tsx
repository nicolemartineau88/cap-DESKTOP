/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import axios from 'axios';
import { 
  Calendar, Clock, AlertCircle, Settings2, Save, Play, Power, Coins, 
  Trash2, AlertTriangle, RefreshCw, CheckCircle2 
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface SchedulerSettings {
  id: number;
  intervalHours: number;
  enabled: boolean;
  targetCoins: string;
  delayBetweenAccounts: number;
}

export const Scheduler: React.FC = () => {
  const { addLog, t, language } = useApp();
  const [settings, setSettings] = useState<SchedulerSettings | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  // Form fields
  const [intervalHours, setIntervalHours] = useState<number>(4);
  const [enabled, setEnabled] = useState<boolean>(false);
  const [targetCoins, setTargetCoins] = useState<string>('BTC, ETH, SOL');
  const [delayBetweenAccounts, setDelayBetweenAccounts] = useState<number>(50);

  // Queue state
  const [realQueue, setRealQueue] = useState<any[]>([]);
  const [queueLoading, setQueueLoading] = useState<boolean>(false);

  const fetchQueue = async () => {
    try {
      setQueueLoading(true);
      const res = await axios.get('/api/publishing-queue');
      if (Array.isArray(res.data)) {
        setRealQueue(res.data);
      }
    } catch (err: any) {
      console.error('Failed to load publishing queue:', err);
    } finally {
      setQueueLoading(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await axios.get('/api/scheduler');
      if (res.data) {
        setSettings(res.data);
        setIntervalHours(res.data.intervalHours);
        setEnabled(res.data.enabled);
        setTargetCoins(res.data.targetCoins || '');
        setDelayBetweenAccounts(res.data.delayBetweenAccounts || 50);
      }
    } catch (err: any) {
      console.error('Failed to load scheduler settings:', err);
      addLog('error', `Failed to load scheduler configurations: ${err.message}`, 'Scheduler');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
    fetchQueue();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    if (delayBetweenAccounts < 5 || delayBetweenAccounts > 720) {
      alert('Delay between accounts must be between 5 and 720 minutes.');
      return;
    }

    setSaving(true);
    addLog('info', 'Updating persistent scheduler parameters inside SQLite database...', 'Scheduler');

    try {
      await axios.put('/api/scheduler', {
        intervalHours,
        enabled,
        targetCoins: targetCoins.trim(),
        delayBetweenAccounts,
      });
      addLog('success', `Scheduler settings updated: Cadence = Every ${intervalHours} Hours, Inter-Account Delay = ${delayBetweenAccounts} mins, State = ${enabled ? 'ACTIVE' : 'STANDBY'}`, 'Scheduler');
      await fetchSettings();
      fetchQueue();
    } catch (err: any) {
      addLog('error', `Failed to update scheduler configuration: ${err.message}`, 'Scheduler');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteQueueItem = async (id: number) => {
    if (!window.confirm('Are you sure you want to cancel and remove this scheduled publication?')) return;
    try {
      await axios.delete(`/api/publishing-queue/${id}`);
      addLog('warning', `Cancelled publication queue item ID: ${id}`, 'Scheduler');
      fetchQueue();
    } catch (err: any) {
      addLog('error', `Failed to delete queue item: ${err.message}`, 'Scheduler');
    }
  };

  const handleClearQueue = async () => {
    if (!window.confirm('Are you sure you want to completely clear the upcoming publication queue? This will cancel all scheduled automatic runs.')) return;
    try {
      await axios.post('/api/publishing-queue/clear');
      addLog('warning', 'Completely cleared upcoming publication queue.', 'Scheduler');
      fetchQueue();
    } catch (err: any) {
      addLog('error', `Failed to clear queue: ${err.message}`, 'Scheduler');
    }
  };

  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  // Calculate simulated publish times based on active interval
  const getSimulatedQueue = () => {
    if (!enabled) return [];
    const queue = [];
    const now = new Date();
    const coins = targetCoins.split(',').map(c => c.trim().toUpperCase()).filter(Boolean);
    
    for (let i = 1; i <= 3; i++) {
      const publishTime = new Date(now.getTime() + i * intervalHours * 60 * 60 * 1000);
      const coin = coins[(i - 1) % coins.length] || 'CRYPTO';
      queue.push({
        id: i,
        coin,
        time: publishTime.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' }),
        date: publishTime.toLocaleDateString(language, { month: 'short', day: 'numeric' }),
      });
    }
    return queue;
  };

  const simulatedQueue = getSimulatedQueue();

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{t('scheduler_title')}</h1>
          <p className="text-sm text-slate-500 mt-1">{t('scheduler_subtitle')}</p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Main Controls Card */}
          <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-6 shadow-sm backdrop-blur-xs space-y-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <Settings2 className="h-4.5 w-4.5 text-indigo-500" /> {t('cadence_engine_filters')}
            </h2>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">{t('publishing_cadence')}</label>
                  <select
                    value={intervalHours}
                    onChange={(e) => setIntervalHours(parseInt(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 dark:text-slate-200 font-semibold focus:ring-1 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                  >
                    <option value={1}>{t('every_1_hour')}</option>
                    <option value={2}>{t('every_2_hours')}</option>
                    <option value={4}>{t('every_4_hours')}</option>
                    <option value={8}>{t('every_8_hours')}</option>
                    <option value={12}>{t('every_12_hours')}</option>
                    <option value={24}>{t('every_24_hours')}</option>
                    <option value={48}>{t('every_48_hours')}</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">{t('engine_active_state')}</label>
                  <div className="flex items-center gap-3 h-9">
                    <button
                      type="button"
                      onClick={() => setEnabled(!enabled)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                        enabled
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" /> {enabled ? t('engine_online') : t('engine_standby')}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">{t('inter_account_delay')}</label>
                  <input
                    type="number"
                    min={5}
                    max={720}
                    value={delayBetweenAccounts}
                    onChange={(e) => setDelayBetweenAccounts(parseInt(e.target.value) || 50)}
                    required
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 dark:text-slate-200 font-semibold focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                  />
                  <span className="text-[9px] text-slate-500 mt-1 block">{t('minutes_offset')}</span>
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">{t('target_crypto_tokens')}</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={targetCoins}
                      onChange={(e) => setTargetCoins(e.target.value)}
                      placeholder="e.g. BTC, ETH, SOL"
                      required
                      className="w-full pl-3 pr-10 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 dark:text-slate-200 font-mono font-semibold focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                    />
                    <Coins className="absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
                  </div>
                  <span className="text-[9px] text-slate-500 mt-1 block">{t('comma_separated_assets')}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer shadow-sm disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" /> {saving ? t('saving') : t('save_parameters')}
                </button>
              </div>
            </form>
          </div>

          {/* Real Background Queue Sidebar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-6 flex flex-col justify-between backdrop-blur-xs">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                  <Clock className="h-4.5 w-4.5 text-indigo-500" /> {t('publishing_queue')}
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={fetchQueue}
                    disabled={queueLoading}
                    className="p-1 text-slate-450 hover:text-slate-700 dark:hover:text-slate-200 rounded transition-colors cursor-pointer disabled:opacity-40"
                    title="Force Refresh Queue"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${queueLoading ? 'animate-spin' : ''}`} />
                  </button>
                  {realQueue.length > 0 && (
                    <button
                      onClick={handleClearQueue}
                      className="p-1 text-slate-450 hover:text-rose-500 rounded transition-colors cursor-pointer"
                      title="Clear Scheduled Queue"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <p className="text-xs text-slate-500 leading-normal">
                {enabled 
                  ? t('queue_active_desc')
                  : t('queue_inactive_desc')}
              </p>

              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {queueLoading && realQueue.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-400">{t('loading_queue')}</div>
                ) : realQueue.length > 0 ? (
                  realQueue.map((item) => {
                    const isDue = new Date(item.scheduledTime).getTime() <= Date.now();
                    return (
                      <div
                        key={item.id}
                        className="p-3 bg-slate-50/70 dark:bg-slate-950/40 rounded-lg border border-slate-150 dark:border-slate-850 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 uppercase">
                            {item.coinSymbol}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            item.status === 'processing' 
                              ? 'bg-amber-500/15 text-amber-500 animate-pulse'
                              : item.status === 'failed'
                              ? 'bg-rose-500/15 text-rose-500'
                              : item.status === 'success'
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-indigo-500/15 text-indigo-500'
                          }`}>
                            {item.status}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-slate-500">
                          <span>Profile: @{item.username || 'unknown'}</span>
                          <span>Attempts: {item.attempts}/3</span>
                        </div>

                        {item.lastError && (
                          <p className="text-[10px] text-rose-500 bg-rose-500/5 p-1.5 rounded leading-relaxed border border-rose-500/10 max-h-12 overflow-y-auto font-mono">
                            {item.lastError}
                          </p>
                        )}

                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-850 text-[10px] text-slate-400 font-medium">
                          <span>
                            {new Date(item.scheduledTime).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })} ({new Date(item.scheduledTime).toLocaleDateString(language, { month: 'short', day: 'numeric' })})
                          </span>
                          {item.status === 'queued' && (
                            <button
                              onClick={() => handleDeleteQueueItem(item.id)}
                              className="text-rose-500 hover:underline font-bold"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : !enabled ? (
                  /* Render beautiful estimation simulated queue since engine is paused */
                  simulatedQueue.length === 0 ? (
                    <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950/20 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                      No coins filtered
                    </div>
                  ) : (
                    simulatedQueue.map((q) => (
                      <div
                        key={q.id}
                        className="p-3 bg-slate-50 dark:bg-slate-950/40 rounded-lg border border-slate-150 dark:border-slate-850 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 uppercase block">{t('stagger_prefix')}: {q.coin}</span>
                          <span className="text-[10px] text-slate-400 font-medium">{t('auto_generated_draft')}</span>
                        </div>
                        <div className="text-right font-mono">
                          <span className="text-slate-800 dark:text-slate-300 font-bold block">{q.time}</span>
                          <span className="text-[9px] text-slate-400">{q.date}</span>
                        </div>
                      </div>
                    ))
                  )
                ) : (
                  <div className="p-6 rounded-lg bg-slate-50 dark:bg-slate-950/20 border border-dashed border-slate-200 dark:border-slate-850 text-center text-xs text-slate-450 leading-relaxed">
                    {t('queue_empty')}
                  </div>
                )}
              </div>
            </div>

            <div className="p-3 bg-indigo-50/20 dark:bg-indigo-950/10 rounded-lg border border-indigo-100/30 text-[10px] text-slate-450 leading-normal mt-4">
              {t('scheduler_db_notice')}
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};

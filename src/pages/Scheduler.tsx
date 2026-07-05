/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import axios from 'axios';
import { 
  Calendar, Clock, AlertCircle, Settings2, Save, Play, Power, 
  Trash2, AlertTriangle, RefreshCw, CheckCircle2, List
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

  // Topics state
  const [topics, setTopics] = useState<any[]>([]);
  const [topicsLoading, setTopicsLoading] = useState<boolean>(false);

  const fetchTopics = async () => {
    try {
      setTopicsLoading(true);
      const res = await axios.get('/api/topics');
      if (Array.isArray(res.data)) {
        setTopics(res.data);
      }
    } catch (err: any) {
      console.error('Failed to load topics:', err);
    } finally {
      setTopicsLoading(false);
    }
  };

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
    fetchTopics();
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
    const pendingTopics = topics.filter((t: any) => !t.completed);
    
    for (let i = 1; i <= Math.min(3, pendingTopics.length || 3); i++) {
      const publishTime = new Date(now.getTime() + i * intervalHours * 60 * 60 * 1000);
      const topic = pendingTopics[i - 1];
      const title = topic ? topic.title : `Upcoming Publication Run #${i}`;
      queue.push({
        id: i,
        topicTitle: title,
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
          <div className="lg:col-span-2 space-y-6">
            {/* Main Controls Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-6 shadow-sm backdrop-blur-xs space-y-6">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <Settings2 className="h-4.5 w-4.5 text-indigo-500" /> {t('cadence_engine_filters')}
              </h2>

              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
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

            {/* Active Topics Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-6 shadow-sm backdrop-blur-xs space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800 animate-fade-in">
                <List className="h-4.5 w-4.5 text-indigo-500" /> {t('topics_list_title')}
              </h2>
              
              {topicsLoading && topics.length === 0 ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-indigo-500"></div>
                </div>
              ) : topics.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No active topics found. Manage them in the Topic Manager.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-500 dark:text-slate-400">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        <th className="py-2 px-3">{t('topic_order')}</th>
                        <th className="py-2 px-3">{t('topic_name')}</th>
                        <th className="py-2 px-3">{t('topic_category')}</th>
                        <th className="py-2 px-3 text-right">{t('topic_status')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {topics.map((topic) => {
                        const assignedQueueItem = realQueue.find(item => item.topicId === topic.id);
                        return (
                          <tr key={topic.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/20 transition-colors">
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-400">
                              #{topic.orderIndex !== undefined ? topic.orderIndex : topic.id}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200 max-w-xs truncate">
                              {topic.title}
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-500">
                              {topic.category}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <div className="flex flex-col gap-1 items-end">
                                {topic.completed ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/10">
                                    <CheckCircle2 className="h-3 w-3" /> {t('topic_completed')}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/10">
                                    <Clock className="h-3 w-3" /> {t('topic_pending')}
                                  </span>
                                )}
                                {assignedQueueItem && (
                                  <span className="text-[9px] text-indigo-600 dark:text-indigo-400 font-bold bg-indigo-500/5 px-1.5 py-0.5 rounded mt-0.5 border border-indigo-500/10 animate-pulse">
                                    {t('topic_assigned_to')}: @{assignedQueueItem.username} ({t('topic_queued')})
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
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

                        {item.topicId && (
                          <div className="bg-slate-100/60 dark:bg-slate-950/60 p-2 rounded border border-slate-200/40 dark:border-slate-800/40 space-y-0.5 mt-1">
                            <span className="text-[9px] font-bold uppercase text-slate-400 block">{t('topic_name')}</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300 block truncate">
                              {topics.find(t => t.id === item.topicId)?.title || `Topic #${item.topicId}`}
                            </span>
                          </div>
                        )}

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
                    <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950/20 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-450 leading-relaxed">
                      No active topics found.
                    </div>
                  ) : (
                    simulatedQueue.map((q) => (
                      <div
                        key={q.id}
                        className="p-3 bg-slate-50 dark:bg-slate-950/40 rounded-lg border border-slate-150 dark:border-slate-850 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="max-w-[65%] truncate">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate" title={q.topicTitle}>
                            {q.topicTitle}
                          </span>
                          <span className="text-[10px] text-slate-450 block truncate">{t('auto_generated_draft')}</span>
                        </div>
                        <div className="text-right font-mono shrink-0">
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

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import axios from 'axios';
import { 
  Server, 
  Settings2, 
  ShieldCheck, 
  Key, 
  Save, 
  CheckCircle2, 
  Play, 
  AlertCircle, 
  RefreshCw, 
  Trash2, 
  Clock, 
  Gauge, 
  CheckCircle,
  XCircle,
  HelpCircle,
  ZapOff
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface ApiProvider {
  id: number;
  name: string;
  apiKey: string;
  apiSecret: string;
  status: string;
  lastTest: string | null;
  responseTime: number;
  requestsRemaining: number;
  requestsUsed: number;
  quotaReset: string | null;
  quotaLimit: number;
  enabled: boolean;
}

export const ApiProviders: React.FC = () => {
  const { addLog, language, t } = useApp();
  const [providers, setProviders] = useState<ApiProvider[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editKey, setEditKey] = useState<string>('');
  const [editSecret, setEditSecret] = useState<string>('');
  const [editEnabled, setEditEnabled] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const fetchProviders = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await axios.get('/api/api-providers');
      if (Array.isArray(res.data)) {
        setProviders(res.data);
      }
    } catch (err: any) {
      console.error('Failed to fetch api providers:', err);
      addLog('error', `Failed to load API providers: ${err.message}`, 'API Providers');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchProviders();
  }, []);

  const handleStartEdit = (p: ApiProvider) => {
    setEditingId(p.id);
    setEditKey(p.apiKey || '');
    setEditSecret(p.apiSecret || '');
    setEditEnabled(p.enabled);
  };

  const handleSave = async (name: string) => {
    setSaving(true);
    try {
      await axios.put(`/api/api-providers/${name}`, {
        apiKey: editKey,
        apiSecret: editSecret,
        enabled: editEnabled,
      });
      addLog('success', `API Provider ${name} settings updated successfully.`, 'API Providers');
      setEditingId(null);
      await fetchProviders();
    } catch (err: any) {
      addLog('error', `Failed to update API Provider ${name}: ${err.message}`, 'API Providers');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async (name: string) => {
    if (!window.confirm(`Are you sure you want to clear credentials for ${name}?`)) {
      return;
    }
    setSaving(true);
    try {
      await axios.put(`/api/api-providers/${name}`, {
        apiKey: '',
        apiSecret: '',
        enabled: false,
        status: 'inactive',
        responseTime: -1,
        requestsRemaining: -1,
        requestsUsed: -1,
        quotaLimit: -1,
        quotaReset: null
      });
      addLog('info', `Cleared credentials and reset status for ${name}.`, 'API Providers');
      setEditingId(null);
      await fetchProviders();
    } catch (err: any) {
      addLog('error', `Failed to reset ${name}: ${err.message}`, 'API Providers');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnable = async (p: ApiProvider) => {
    try {
      await axios.put(`/api/api-providers/${p.name}`, {
        enabled: !p.enabled,
      });
      addLog('success', `${p.name} has been ${!p.enabled ? 'activated/enabled' : 'deactivated/disabled'}.`, 'API Providers');
      await fetchProviders(true);
    } catch (err: any) {
      addLog('error', `Failed to toggle ${p.name}: ${err.message}`, 'API Providers');
    }
  };

  const handleTestConnection = async (p: ApiProvider) => {
    setTestingId(p.id);
    addLog('info', `Testing actual connection credentials for ${p.name}...`, 'API Providers');
    
    try {
      // Test the endpoint using the real test endpoint on server
      const res = await axios.post(`/api/api-providers/${p.name}/test`, {
        apiKey: editingId === p.id ? editKey : p.apiKey,
        apiSecret: editingId === p.id ? editSecret : p.apiSecret,
      });

      const { status, responseTime, message } = res.data;

      if (status === 'Connected') {
        addLog('success', `Connection successful for ${p.name}! Response time: ${responseTime}ms.`, 'API Providers');
      } else {
        addLog('error', `Connection failed for ${p.name}: ${status}. ${message}`, 'API Providers');
      }

      await fetchProviders(true);
    } catch (err: any) {
      const errMsg = err.response?.data?.details || err.message;
      addLog('error', `Failed to complete connection test for ${p.name}: ${errMsg}`, 'API Providers');
    } finally {
      setTestingId(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status.toLowerCase()) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <CheckCircle className="h-3.5 w-3.5" /> Connected
          </span>
        );
      case 'rate-limited':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <AlertCircle className="h-3.5 w-3.5" /> Rate Limited
          </span>
        );
      case 'error':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
            <XCircle className="h-3.5 w-3.5" /> Error
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
            <HelpCircle className="h-3.5 w-3.5" /> Inactive
          </span>
        );
    }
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{t('api_providers_title')}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {t('api_providers_subtitle')}
          </p>
        </div>
        <button
          onClick={() => {
            setRefreshing(true);
            fetchProviders();
          }}
          disabled={refreshing || loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-850 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-350 border border-slate-200 dark:border-slate-750 transition-colors cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {t('refresh_status')}
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 space-y-3">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
          <span className="text-sm text-slate-400 font-medium">Loading providers...</span>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          {providers.map((p) => {
            const isEditing = editingId === p.id;
            const isTesting = testingId === p.id;
            const needsSecret = true;

            // Calculate percentage used if quotaLimit is set
            const hasQuota = p.quotaLimit > 0;
            const pctUsed = hasQuota ? Math.round((p.requestsUsed / p.quotaLimit) * 100) : 0;

            return (
              <div
                key={p.id}
                id={`provider-card-${p.name.toLowerCase()}`}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-6 shadow-xs flex flex-col justify-between backdrop-blur-xs transition-all hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-500">
                      <Server className="h-3.5 w-3.5" /> Market Feed Node
                    </span>
                    {getStatusBadge(p.status)}
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">{p.name}</h3>
                    <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {p.lastTest ? `Checked: ${new Date(p.lastTest).toLocaleTimeString(language)}` : 'Never verified'}
                    </p>
                  </div>

                  {isEditing ? (
                    <div className="space-y-3 pt-2">
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                          API Key
                        </label>
                        <div className="relative">
                          <input
                            id={`input-key-${p.name.toLowerCase()}`}
                            type="password"
                            value={editKey}
                            onChange={(e) => setEditKey(e.target.value)}
                            placeholder="Enter API Key/Token..."
                            className="w-full pl-3 pr-10 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 dark:text-slate-200 font-mono focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                          />
                          <Key className="absolute right-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                        </div>
                      </div>

                      {needsSecret && (
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                            API Secret
                          </label>
                          <div className="relative">
                            <input
                              id={`input-secret-${p.name.toLowerCase()}`}
                              type="password"
                              value={editSecret}
                              onChange={(e) => setEditSecret(e.target.value)}
                              placeholder="Enter API Secret..."
                              className="w-full pl-3 pr-10 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 dark:text-slate-200 font-mono focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                            />
                            <Key className="absolute right-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between py-1">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-350">Enable Provider</span>
                        <input
                          id={`input-enabled-${p.name.toLowerCase()}`}
                          type="checkbox"
                          checked={editEnabled}
                          onChange={(e) => setEditEnabled(e.target.checked)}
                          className="h-4 w-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500 cursor-pointer"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 pt-2 text-xs">
                      <div className="space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-slate-400">API Key:</span>
                          <span className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-[150px]">
                            {p.apiKey || <span className="text-slate-500 italic">Not set</span>}
                          </span>
                        </div>
                        {needsSecret && (
                          <div className="flex justify-between">
                            <span className="text-slate-400">Secret Key:</span>
                            <span className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-[150px]">
                              {p.apiSecret ? '••••••••' : <span className="text-slate-500 italic">Not set</span>}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between items-center py-1">
                          <span className="text-slate-400">Node Switch:</span>
                          <button
                            id={`toggle-switch-${p.name.toLowerCase()}`}
                            onClick={() => handleToggleEnable(p)}
                            title={p.enabled ? "Click to deactivate/disable" : "Click to activate/enable"}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              p.enabled ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-750'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                                p.enabled ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Latency:</span>
                          <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                            {p.responseTime !== -1 ? `${p.responseTime} ms` : 'N/A'}
                          </span>
                        </div>
                      </div>

                      {/* Quota Usage display */}
                      {hasQuota ? (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-850/80 space-y-1">
                          <div className="flex justify-between text-[11px] font-medium text-slate-400">
                            <span>Quota Consumed:</span>
                            <span>{p.requestsUsed} / {p.quotaLimit} calls</span>
                          </div>
                          <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                            <div 
                              className={`h-full rounded-full ${pctUsed > 90 ? 'bg-rose-500' : pctUsed > 75 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                              style={{ width: `${Math.min(100, pctUsed)}%` }}
                            />
                          </div>
                          {p.quotaReset && (
                            <div className="text-[9px] text-slate-400 text-right mt-0.5">
                              Resets: {new Date(p.quotaReset).toLocaleTimeString(language)}
                            </div>
                          )}
                        </div>
                      ) : (
                        p.enabled && (
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-850/80 flex items-center gap-1 text-[10px] text-slate-400">
                            <Gauge className="h-3 w-3 text-slate-500" />
                            <span>Unlimited queries / no active cap tracked.</span>
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-850/80 flex gap-2 justify-between">
                  <div>
                    {isEditing && (
                      <button
                        id={`btn-reset-${p.name.toLowerCase()}`}
                        onClick={() => handleReset(p.name)}
                        disabled={saving}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-semibold cursor-pointer border border-rose-100 dark:border-rose-950"
                        title="Delete all credentials"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Reset
                      </button>
                    )}
                  </div>

                  <div className="flex gap-2">
                    {isEditing ? (
                      <>
                        <button
                          id={`btn-cancel-${p.name.toLowerCase()}`}
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          id={`btn-save-${p.name.toLowerCase()}`}
                          onClick={() => handleSave(p.name)}
                          disabled={saving}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white cursor-pointer"
                        >
                          <Save className="h-3.5 w-3.5" /> Save
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          id={`btn-test-${p.name.toLowerCase()}`}
                          onClick={() => handleTestConnection(p)}
                          disabled={isTesting}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-350 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-750 cursor-pointer disabled:opacity-50"
                        >
                          <Play className={`h-3 w-3 ${isTesting ? 'animate-pulse' : ''}`} /> Test
                        </button>
                        <button
                          id={`btn-config-${p.name.toLowerCase()}`}
                          onClick={() => handleStartEdit(p)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-950/80 border border-indigo-100 dark:border-indigo-900 cursor-pointer"
                        >
                          <Settings2 className="h-3.5 w-3.5" /> Config
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};

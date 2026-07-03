/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import axios from 'axios';
import { 
  Brain, 
  Settings2, 
  Sparkles, 
  Key, 
  Save, 
  AlertCircle, 
  CheckCircle, 
  RefreshCw, 
  Play, 
  Trash2, 
  Plus, 
  Globe, 
  Sliders, 
  ChevronDown, 
  ChevronUp, 
  Clock, 
  Activity, 
  ShieldCheck 
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface AiProvider {
  id: number;
  provider: string;
  apiKey: string;
  selectedModel: string;
  temperature: number;
  maxTokens: number;
  enabled: boolean;
  organizationId: string;
  baseUrl: string;
  topP: number;
  frequencyPenalty: number;
  presencePenalty: number;
  timeout: number;
  retryCount: number;
  status: string;
  lastTest: string | null;
  responseTime: number;
  lastSuccess: string | null;
}

export const AiProviders: React.FC = () => {
  const { addLog, language, t } = useApp();
  const [providers, setProviders] = useState<AiProvider[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [refreshingId, setRefreshingId] = useState<number | null>(null);
  
  // Expanded Advanced Settings state per provider id
  const [expandedSettings, setExpandedSettings] = useState<Record<number, boolean>>({});

  // Edit Form Fields
  const [editKey, setEditKey] = useState<string>('');
  const [editModel, setEditModel] = useState<string>('');
  const [editTemp, setEditTemp] = useState<number>(0.7);
  const [editTokens, setEditTokens] = useState<number>(2048);
  const [editEnabled, setEditEnabled] = useState<boolean>(false);
  const [editOrgId, setEditOrgId] = useState<string>('');
  const [editBaseUrl, setEditBaseUrl] = useState<string>('');
  const [editTopP, setEditTopP] = useState<number>(0.9);
  const [editFrequencyPenalty, setEditFrequencyPenalty] = useState<number>(0.0);
  const [editPresencePenalty, setEditPresencePenalty] = useState<number>(0.0);
  const [editTimeout, setEditTimeout] = useState<number>(30000);
  const [editRetryCount, setEditRetryCount] = useState<number>(3);
  
  const [saving, setSaving] = useState<boolean>(false);

  // Dynamic models listed per provider
  const [availableModels, setAvailableModels] = useState<Record<string, string[]>>({});

  // Add Custom Provider State
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [newProviderName, setNewProviderName] = useState<string>('');
  const [newProviderKey, setNewProviderKey] = useState<string>('');
  const [newProviderModel, setNewProviderModel] = useState<string>('');

  const fetchProviders = async () => {
    try {
      const res = await axios.get('/api/ai-providers');
      if (Array.isArray(res.data)) {
        setProviders(res.data);
        
        // Pre-populate available models with current selections
        const modelsMap: Record<string, string[]> = {};
        res.data.forEach((p: AiProvider) => {
          if (p.selectedModel) {
            modelsMap[p.provider] = [p.selectedModel];
          }
        });
        setAvailableModels(prev => ({ ...prev, ...modelsMap }));
      }
    } catch (err: any) {
      console.error('Failed to load ai providers:', err);
      addLog('error', `Failed to load AI providers: ${err.message}`, 'AI Providers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProviders();
  }, []);

  const handleStartEdit = async (p: AiProvider) => {
    setEditingId(p.id);
    setEditKey(p.apiKey);
    setEditModel(p.selectedModel || '');
    setEditTemp(p.temperature);
    setEditTokens(p.maxTokens);
    setEditEnabled(p.enabled);
    setEditOrgId(p.organizationId || '');
    setEditBaseUrl(p.baseUrl || '');
    setEditTopP(p.topP !== undefined ? p.topP : 0.9);
    setEditFrequencyPenalty(p.frequencyPenalty !== undefined ? p.frequencyPenalty : 0.0);
    setEditPresencePenalty(p.presencePenalty !== undefined ? p.presencePenalty : 0.0);
    setEditTimeout(p.timeout !== undefined ? p.timeout : 30000);
    setEditRetryCount(p.retryCount !== undefined ? p.retryCount : 3);

    // Automatically trigger models refresh if API key is present
    if (p.apiKey && p.apiKey !== '********') {
      fetchModelsForProvider(p.provider, p.apiKey);
    }
  };

  const toggleSettingsExpansion = (id: number) => {
    setExpandedSettings(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const fetchModelsForProvider = async (providerName: string, apiKey?: string) => {
    setRefreshingId(providers.find(p => p.provider === providerName)?.id || null);
    try {
      const queryParam = apiKey ? `?apiKey=${encodeURIComponent(apiKey)}` : '';
      const res = await axios.get(`/api/ai-providers/${providerName}/models${queryParam}`);
      if (Array.isArray(res.data)) {
        setAvailableModels(prev => ({ ...prev, [providerName]: res.data }));
        if (editingId && providers.find(p => p.id === editingId)?.provider === providerName) {
          if (res.data.length > 0 && !res.data.includes(editModel)) {
            setEditModel(res.data[0]);
          }
        }
        addLog('success', `Dynamic models successfully loaded for ${providerName}.`, 'AI Providers');
      }
    } catch (err: any) {
      console.error(`Failed to fetch models for ${providerName}:`, err);
      addLog('error', `Could not fetch dynamic models for ${providerName}. Using fallback.`, 'AI Providers');
    } finally {
      setRefreshingId(null);
    }
  };

  const handleSave = async (providerName: string) => {
    setSaving(true);
    try {
      await axios.put(`/api/ai-providers/${providerName}`, {
        apiKey: editKey,
        selectedModel: editModel,
        temperature: editTemp,
        maxTokens: editTokens,
        enabled: editEnabled,
        organizationId: editOrgId,
        baseUrl: editBaseUrl,
        topP: editTopP,
        frequencyPenalty: editFrequencyPenalty,
        presencePenalty: editPresencePenalty,
        timeout: editTimeout,
        retryCount: editRetryCount,
      });
      addLog('success', `AI Provider ${providerName} updated successfully.`, 'AI Providers');
      setEditingId(null);
      await fetchProviders();
    } catch (err: any) {
      addLog('error', `Failed to update AI Provider ${providerName}: ${err.message}`, 'AI Providers');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProvider = async (providerName: string, id: number) => {
    if (!window.confirm(`Are you sure you want to delete AI provider '${providerName}'? This action cannot be undone.`)) {
      return;
    }
    try {
      await axios.delete(`/api/ai-providers/${providerName}`);
      addLog('success', `AI Provider '${providerName}' deleted.`, 'AI Providers');
      if (editingId === id) setEditingId(null);
      await fetchProviders();
    } catch (err: any) {
      addLog('error', `Failed to delete AI Provider ${providerName}: ${err.message}`, 'AI Providers');
    }
  };

  const handleTestConnection = async (providerName: string, id: number) => {
    setTestingId(id);
    addLog('info', `Testing connection to ${providerName}...`, 'AI Providers');
    try {
      const res = await axios.post(`/api/ai-providers/${providerName}/test`);
      if (res.data.status === 'Connected') {
        addLog('success', `${providerName} connection test passed! Latency: ${res.data.responseTime}ms`, 'AI Providers');
      } else {
        addLog('error', `${providerName} test failed: ${res.data.message}`, 'AI Providers');
      }
      await fetchProviders();
    } catch (err: any) {
      addLog('error', `Connection test request failed for ${providerName}: ${err.message}`, 'AI Providers');
    } finally {
      setTestingId(null);
    }
  };

  const handleAddCustomProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProviderName.trim()) return;

    try {
      await axios.put(`/api/ai-providers/${newProviderName.trim()}`, {
        apiKey: newProviderKey,
        selectedModel: newProviderModel || 'custom-model',
        temperature: 0.7,
        maxTokens: 2048,
        enabled: false,
      });
      addLog('success', `Custom AI Provider '${newProviderName}' added.`, 'AI Providers');
      setShowAddModal(false);
      setNewProviderName('');
      setNewProviderKey('');
      setNewProviderModel('');
      await fetchProviders();
    } catch (err: any) {
      addLog('error', `Failed to add custom AI provider: ${err.message}`, 'AI Providers');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Connected':
        return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
      case 'Invalid API Key':
      case 'Unauthorized':
      case 'Model Not Found':
      case 'Rate Limited':
      case 'Timeout':
      case 'Server Error':
        return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';
      default:
        return 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700';
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{t('ai_providers_title')}</h1>
          <p className="text-sm text-slate-500 mt-1">{t('ai_providers_subtitle')}</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" /> {t('add_custom_provider')}
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {providers.map((p) => {
            const isEditing = editingId === p.id;
            const modelsList = availableModels[p.provider] || [p.selectedModel || ''];
            const isExpanded = expandedSettings[p.id] || false;
            const isTesting = testingId === p.id;
            const isRefreshing = refreshingId === p.id;

            return (
              <div
                key={p.id}
                className={`rounded-xl border bg-white dark:bg-slate-900/30 p-6 shadow-xs flex flex-col justify-between backdrop-blur-xs transition-all relative ${
                  p.enabled 
                    ? 'border-indigo-500 dark:border-indigo-500 ring-1 ring-indigo-500/20' 
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-slate-400 font-bold tracking-wider">AI SYSTEM</span>
                    <div className="flex gap-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusColor(p.status)}`}
                      >
                        {p.status ? p.status.toUpperCase() : 'INACTIVE'}
                      </span>
                      {p.enabled && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20">
                          ACTIVE
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                      <Brain className="h-5 w-5 text-indigo-500" /> {p.provider}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Selected Model: <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold">{p.selectedModel || 'None'}</span>
                    </p>
                  </div>

                  {isEditing ? (
                    <div className="space-y-4 pt-2">
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">API Key</label>
                        <div className="relative">
                          <input
                            type="password"
                            value={editKey}
                            onChange={(e) => setEditKey(e.target.value)}
                            placeholder="Enter API Key"
                            className="w-full pl-3 pr-10 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 dark:text-slate-200 font-mono focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                          />
                          <Key className="absolute right-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2">
                        <div>
                          <div className="flex justify-between items-center mb-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Model Selector</label>
                            <button
                              type="button"
                              onClick={() => fetchModelsForProvider(p.provider, editKey)}
                              disabled={isRefreshing}
                              className="text-[10px] text-indigo-500 hover:text-indigo-600 flex items-center gap-1 font-semibold"
                            >
                              <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} /> Refresh
                            </button>
                          </div>
                          {modelsList.length > 0 ? (
                            <select
                              value={editModel}
                              onChange={(e) => setEditModel(e.target.value)}
                              className="w-full px-2 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 dark:text-slate-200 font-mono focus:ring-1 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                            >
                              {modelsList.map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={editModel}
                              onChange={(e) => setEditModel(e.target.value)}
                              placeholder="Enter model name"
                              className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 dark:text-slate-200 font-mono focus:ring-1 focus:ring-indigo-500"
                            />
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Temperature ({editTemp})</label>
                          <input
                            type="range"
                            min="0.0"
                            max="2.0"
                            step="0.1"
                            value={editTemp}
                            onChange={(e) => setEditTemp(parseFloat(e.target.value))}
                            className="w-full accent-indigo-600 cursor-pointer"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Max Tokens</label>
                          <input
                            type="number"
                            value={editTokens}
                            onChange={(e) => setEditTokens(parseInt(e.target.value) || 2048)}
                            className="w-full px-2 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 dark:text-slate-200 font-mono focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between py-1 border-t border-slate-100 dark:border-slate-800/60 mt-1">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-350">Enable Provider</span>
                        <input
                          type="checkbox"
                          checked={editEnabled}
                          onChange={(e) => setEditEnabled(e.target.checked)}
                          className="h-4 w-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500 cursor-pointer"
                        />
                      </div>

                      {/* Advanced Settings Toggle */}
                      <button
                        type="button"
                        onClick={() => toggleSettingsExpansion(p.id)}
                        className="text-xs text-slate-500 hover:text-slate-600 flex items-center gap-1.5 w-full justify-center pt-2 border-t border-slate-100 dark:border-slate-800 font-medium"
                      >
                        <Sliders className="h-3 w-3" /> 
                        {isExpanded ? 'Hide Advanced Tuning' : 'Show Advanced Tuning'}
                        {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </button>

                      {isExpanded && (
                        <motion.div 
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          className="space-y-3 pt-2 overflow-hidden"
                        >
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Organization ID (Optional)</label>
                            <input
                              type="text"
                              value={editOrgId}
                              onChange={(e) => setEditOrgId(e.target.value)}
                              placeholder="e.g. org-123456"
                              className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 dark:text-slate-200 font-mono"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Base URL (Optional)</label>
                            <input
                              type="text"
                              value={editBaseUrl}
                              onChange={(e) => setEditBaseUrl(e.target.value)}
                              placeholder="e.g. https://api.openai.com/v1"
                              className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 dark:text-slate-200 font-mono"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Top P ({editTopP})</label>
                              <input
                                type="range"
                                min="0.1"
                                max="1.0"
                                step="0.05"
                                value={editTopP}
                                onChange={(e) => setEditTopP(parseFloat(e.target.value))}
                                className="w-full accent-indigo-600 cursor-pointer"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Timeout (ms)</label>
                              <input
                                type="number"
                                value={editTimeout}
                                onChange={(e) => setEditTimeout(parseInt(e.target.value) || 30000)}
                                className="w-full px-2 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 font-mono"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Frequency Penalty</label>
                              <input
                                type="number"
                                min="-2.0"
                                max="2.0"
                                step="0.1"
                                value={editFrequencyPenalty}
                                onChange={(e) => setEditFrequencyPenalty(parseFloat(e.target.value) || 0.0)}
                                className="w-full px-2 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 font-mono"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Presence Penalty</label>
                              <input
                                type="number"
                                min="-2.0"
                                max="2.0"
                                step="0.1"
                                value={editPresencePenalty}
                                onChange={(e) => setEditPresencePenalty(parseFloat(e.target.value) || 0.0)}
                                className="w-full px-2 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 font-mono"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Retry Count</label>
                            <input
                              type="number"
                              min="0"
                              max="10"
                              value={editRetryCount}
                              onChange={(e) => setEditRetryCount(parseInt(e.target.value) || 0)}
                              className="w-full px-2 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 font-mono"
                            />
                          </div>
                        </motion.div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3 pt-2 text-xs">
                      <div className="bg-slate-50 dark:bg-slate-950 p-2.5 rounded-lg border border-slate-100 dark:border-slate-850 font-mono text-xs flex justify-between items-center text-slate-500">
                        <span className="truncate">{p.apiKey ? '••••••••••••••••' : 'No Key Configured'}</span>
                        <ShieldCheck className={`h-4 w-4 ${p.apiKey ? 'text-indigo-500' : 'text-slate-300'}`} />
                      </div>

                      <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 font-mono text-[11px] text-slate-500 border-b border-slate-100 dark:border-slate-800/60 pb-3">
                        <div className="flex justify-between"><span>Temp:</span> <span className="text-slate-800 dark:text-slate-200">{p.temperature}</span></div>
                        <div className="flex justify-between"><span>Top P:</span> <span className="text-slate-800 dark:text-slate-200">{p.topP}</span></div>
                        <div className="flex justify-between"><span>Max Tokens:</span> <span className="text-slate-800 dark:text-slate-200">{p.maxTokens}</span></div>
                        <div className="flex justify-between"><span>Retries:</span> <span className="text-slate-800 dark:text-slate-200">{p.retryCount}</span></div>
                      </div>

                      <div className="space-y-1 text-[11px] font-medium text-slate-400">
                        {p.lastTest && (
                          <div className="flex items-center gap-1.5">
                            <Clock className="h-3 w-3 text-slate-400" />
                            <span>Last Connection Checked: {new Date(p.lastTest).toLocaleTimeString(language)}</span>
                          </div>
                        )}
                        {p.responseTime !== undefined && p.responseTime !== -1 && (
                          <div className="flex items-center gap-1.5">
                            <Activity className="h-3 w-3 text-slate-400" />
                            <span>Latency Metric: {p.responseTime} ms</span>
                          </div>
                        )}
                        {p.lastSuccess && (
                          <div className="flex items-center gap-1.5 text-emerald-500">
                            <CheckCircle className="h-3 w-3" />
                            <span>Last Connection Verified: {new Date(p.lastSuccess).toLocaleDateString(language)}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800/85 flex gap-2 justify-between">
                  <div>
                    {!isEditing && (p.provider !== 'Google Gemini' && p.provider !== 'OpenAI' && p.provider !== 'Claude (Anthropic)') && (
                      <button
                        onClick={() => handleDeleteProvider(p.provider, p.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Delete custom provider"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex gap-2">
                    {isEditing ? (
                      <>
                        <button
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleSave(p.provider)}
                          disabled={saving}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white cursor-pointer"
                        >
                          <Save className="h-3.5 w-3.5" /> Save
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => handleTestConnection(p.provider, p.id)}
                          disabled={isTesting}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                        >
                          {isTesting ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Play className="h-3.5 w-3.5 text-indigo-500" />
                          )}
                          Test Key
                        </button>
                        <button
                          onClick={() => handleStartEdit(p)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-950/80 border border-indigo-100 dark:border-indigo-900 cursor-pointer"
                        >
                          <Settings2 className="h-3.5 w-3.5" /> Configure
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

      {/* Add Custom Provider Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4"
            >
              <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                  <Plus className="h-5 w-5 text-indigo-500" /> Add Custom Provider
                </h3>
                <button
                  onClick={() => setShowAddModal(false)}
                  className="text-slate-400 hover:text-slate-500 text-sm font-bold p-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleAddCustomProvider} className="space-y-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">Provider Name</label>
                  <input
                    type="text"
                    required
                    value={newProviderName}
                    onChange={(e) => setNewProviderName(e.target.value)}
                    placeholder="e.g. My Custom LLM"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 dark:text-slate-200 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">API Key</label>
                  <input
                    type="password"
                    value={newProviderKey}
                    onChange={(e) => setNewProviderKey(e.target.value)}
                    placeholder="Enter key if required"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 dark:text-slate-200 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">Default Model ID</label>
                  <input
                    type="text"
                    value={newProviderModel}
                    onChange={(e) => setNewProviderModel(e.target.value)}
                    placeholder="e.g. custom-model-v1"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-850 dark:text-slate-200 font-mono"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    Save Provider
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

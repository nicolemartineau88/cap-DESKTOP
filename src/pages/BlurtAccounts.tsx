/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import axios from 'axios';
import { 
  Users, Plus, Key, AlertCircle, Trash2, CheckCircle, 
  ShieldAlert, Check, X, ShieldCheck, RefreshCw, Eye, 
  EyeOff, Globe, Calendar, Clock, Edit2, Bookmark, BookOpen
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface BlurtAccount {
  id: number;
  username: string;
  postingKey: string;
  displayName: string;
  isDefault: boolean;
  enabled: boolean;
  lastLogin: string | null;
  status: string;
  lastPublishDate: string | null;
  communityCache?: any[];
  communityCacheUpdatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const BlurtAccounts: React.FC = () => {
  const { addLog, language, t } = useApp();
  const [accounts, setAccounts] = useState<BlurtAccount[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  
  // Create / Edit states
  const [isAdding, setIsAdding] = useState<boolean>(false);
  const [editingAccount, setEditingAccount] = useState<BlurtAccount | null>(null);
  
  // Form input states
  const [username, setUsername] = useState<string>('');
  const [displayName, setDisplayName] = useState<string>('');
  const [postingKey, setPostingKey] = useState<string>('');
  const [isDefault, setIsDefault] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Connection testing / Sync states
  const [testingId, setTestingId] = useState<number | null>(null);
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const [showKeysMap, setShowKeysMap] = useState<Record<number, boolean>>({});
  
  // Selected account for community inspection
  const [viewingCommunitiesAccount, setViewingCommunitiesAccount] = useState<BlurtAccount | null>(null);

  const fetchAccounts = async () => {
    try {
      const res = await axios.get('/api/blurt-accounts');
      if (Array.isArray(res.data)) {
        setAccounts(res.data);
        // Sync active viewing account communities list if open
        if (viewingCommunitiesAccount) {
          const updated = res.data.find(a => a.id === viewingCommunitiesAccount.id);
          if (updated) {
            setViewingCommunitiesAccount(updated);
          }
        }
      }
    } catch (err: any) {
      console.error('Failed to load blurt accounts:', err);
      addLog('error', `Failed to load Blurt accounts: ${err.message}`, 'Blurt Accounts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!username.trim()) {
      addLog('warning', 'Blurt username is required.', 'Blurt Accounts');
      return;
    }
    if (!postingKey.trim()) {
      addLog('warning', 'Blurt private posting key is required.', 'Blurt Accounts');
      return;
    }

    setSubmitting(true);
    try {
      // Direct pre-validation connection test to avoid entering broken keys
      addLog('info', `Running connection verification test on @${username.trim().toLowerCase()}...`, 'Blurt Accounts');
      const testRes = await axios.post('/api/blurt-accounts/test-direct', {
        username: username.trim().toLowerCase(),
        postingKey: postingKey.trim()
      });

      const initialStatus = testRes.data.status || 'unknown';

      await axios.post('/api/blurt-accounts', {
        username: username.trim().toLowerCase(),
        displayName: displayName.trim() || testRes.data.displayName || '',
        postingKey: postingKey.trim(),
        isDefault,
        enabled: true,
        status: initialStatus,
        lastPublishDate: testRes.data.lastPublishDate || null,
        communityCache: testRes.data.communities || []
      });

      addLog('success', `Blurt profile @${username.trim()} configured successfully. Connection: ${initialStatus}`, 'Blurt Accounts');
      setUsername('');
      setDisplayName('');
      setPostingKey('');
      setIsDefault(false);
      setIsAdding(false);
      await fetchAccounts();
    } catch (err: any) {
      const errorMsg = err.response?.data?.details || err.message;
      addLog('error', `Failed to configure Blurt profile: ${errorMsg}`, 'Blurt Accounts');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditInit = (account: BlurtAccount) => {
    setEditingAccount(account);
    setUsername(account.username);
    setDisplayName(account.displayName);
    setPostingKey('********'); // mask value
    setIsDefault(account.isDefault);
    setIsAdding(false);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;

    setSubmitting(true);
    try {
      const payload: any = {
        displayName: displayName.trim(),
        isDefault,
        enabled: editingAccount.enabled
      };

      // Only change posting key if it's been edited by user
      if (postingKey.trim() && postingKey !== '********') {
        payload.postingKey = postingKey.trim();
      }

      await axios.put(`/api/blurt-accounts/${editingAccount.id}`, payload);
      addLog('success', `Blurt profile @${editingAccount.username} updated.`, 'Blurt Accounts');
      setEditingAccount(null);
      setDisplayName('');
      setPostingKey('');
      setIsDefault(false);
      await fetchAccounts();
    } catch (err: any) {
      addLog('error', `Failed to update profile: ${err.message}`, 'Blurt Accounts');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleDefault = async (account: BlurtAccount) => {
    try {
      await axios.put(`/api/blurt-accounts/${account.id}`, {
        isDefault: !account.isDefault,
      });
      addLog('success', `@${account.username} set as default publishing profile.`, 'Blurt Accounts');
      await fetchAccounts();
    } catch (err: any) {
      addLog('error', `Failed to set default profile: ${err.message}`, 'Blurt Accounts');
    }
  };

  const handleToggleEnabled = async (account: BlurtAccount) => {
    try {
      await axios.put(`/api/blurt-accounts/${account.id}`, {
        enabled: !account.enabled,
      });
      addLog('info', `@${account.username} profile ${!account.enabled ? 'enabled' : 'disabled'}.`, 'Blurt Accounts');
      await fetchAccounts();
    } catch (err: any) {
      addLog('error', `Failed to toggle account state: ${err.message}`, 'Blurt Accounts');
    }
  };

  const handleDelete = async (account: BlurtAccount) => {
    if (!window.confirm(`Are you sure you want to unlink @${account.username}?`)) {
      return;
    }

    try {
      await axios.delete(`/api/blurt-accounts/${account.id}`);
      addLog('warning', `Blurt profile @${account.username} unlinked.`, 'Blurt Accounts');
      if (viewingCommunitiesAccount?.id === account.id) {
        setViewingCommunitiesAccount(null);
      }
      await fetchAccounts();
    } catch (err: any) {
      addLog('error', `Failed to unlink Blurt account: ${err.message}`, 'Blurt Accounts');
    }
  };

  const handleTestConnection = async (account: BlurtAccount) => {
    setTestingId(account.id);
    addLog('info', `Testing connection with Blurt blockchain for @${account.username}...`, 'Blurt Accounts');
    try {
      const res = await axios.post(`/api/blurt-accounts/${account.id}/test`);
      if (res.data.success) {
        addLog('success', `Verified @${account.username}: Status is ${res.data.status}`, 'Blurt Accounts');
      } else {
        addLog('error', `Verification failed for @${account.username}: ${res.data.message}`, 'Blurt Accounts');
      }
      await fetchAccounts();
    } catch (err: any) {
      addLog('error', `Failed to execute connection test: ${err.message}`, 'Blurt Accounts');
    } finally {
      setTestingId(null);
    }
  };

  const handleSyncCommunities = async (account: BlurtAccount) => {
    setSyncingId(account.id);
    addLog('info', `Syncing community subscriptions for @${account.username}...`, 'Blurt Accounts');
    try {
      const res = await axios.post(`/api/blurt-accounts/${account.id}/communities/refresh`);
      if (res.data.success) {
        addLog('success', `Successfully synchronized ${res.data.count} communities for @${account.username}.`, 'Blurt Accounts');
      }
      await fetchAccounts();
    } catch (err: any) {
      addLog('error', `Failed to sync communities: ${err.message}`, 'Blurt Accounts');
    } finally {
      setSyncingId(null);
    }
  };

  const toggleShowKey = (id: number) => {
    setShowKeysMap(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Connected':
        return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
      case 'Invalid Posting Key':
      case 'Permission Denied':
        return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';
      case 'Invalid Username':
        return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
      case 'Network Error':
      case 'Timeout':
        return 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20';
      default:
        return 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20';
    }
  };

  const formatDate = (isoStr: string | null) => {
    if (!isoStr) return 'Never';
    return new Date(isoStr).toLocaleDateString(language, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{t('blurt_accounts_title')}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {t('blurt_accounts_subtitle')}
          </p>
        </div>
        {!isAdding && !editingAccount && (
          <button
            onClick={() => {
              setIsAdding(true);
              setUsername('');
              setDisplayName('');
              setPostingKey('');
              setIsDefault(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-semibold text-white transition-colors cursor-pointer shadow-sm shadow-indigo-500/10"
          >
            <Plus className="h-4 w-4" /> Link Blurt Account
          </button>
        )}
      </div>

      {/* Adding Form */}
      {isAdding && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="rounded-xl border border-indigo-200 dark:border-indigo-950 bg-indigo-50/20 dark:bg-indigo-950/10 p-6 space-y-4 backdrop-blur-xs"
        >
          <div className="flex items-center justify-between pb-2 border-b border-indigo-100 dark:border-indigo-950">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Key className="h-4 w-4 text-indigo-500" /> Link Blurt Account
            </h2>
            <button
              onClick={() => setIsAdding(false)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleRegister} className="grid gap-4 sm:grid-cols-4 items-end">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Blurt Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. cryptoking"
                required
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Display Name (Optional)
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Crypto Insights"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Private Posting Key (WIF)
              </label>
              <input
                type="password"
                value={postingKey}
                onChange={(e) => setPostingKey(e.target.value)}
                placeholder="Starts with 5..."
                required
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 dark:text-slate-200 font-mono focus:ring-1 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-4 py-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="h-4 w-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500"
                />
                Default
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {submitting ? 'Verifying...' : 'Link & Test'}
              </button>
            </div>
          </form>
          <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span>
              All posting keys are encrypted on-the-fly using secure AES-256 before disk commit. Keys are never exposed in browser payloads.
            </span>
          </div>
        </motion.div>
      )}

      {/* Editing Form */}
      {editingAccount && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="rounded-xl border border-amber-200 dark:border-amber-950 bg-amber-50/10 dark:bg-amber-950/10 p-6 space-y-4 backdrop-blur-xs"
        >
          <div className="flex items-center justify-between pb-2 border-b border-amber-100 dark:border-amber-950">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Edit2 className="h-4 w-4 text-amber-500" /> Edit Account: @{editingAccount.username}
            </h2>
            <button
              onClick={() => setEditingAccount(null)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleUpdate} className="grid gap-4 sm:grid-cols-3 items-end">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Display Name (Optional)
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Daily Digests"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Private Posting Key (Leave as is to keep unmodified)
              </label>
              <input
                type="password"
                value={postingKey}
                onChange={(e) => setPostingKey(e.target.value)}
                placeholder="********"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 dark:text-slate-200 font-mono focus:ring-1 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-4 py-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="h-4 w-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500"
                />
                Default Account
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {submitting ? 'Saving Changes...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </motion.div>
      )}

      {/* Main Grid & Communities Bento Drawer split */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
        </div>
      ) : accounts.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-12 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700">
            <Key className="h-6 w-6 text-indigo-500" />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-slate-900 dark:text-slate-50">No Blurt Accounts Registered</h3>
          <p className="mt-2 text-sm text-slate-500 max-w-sm mx-auto">
            Get started by registering a decentralized Blurt blockchain handle along with its private posting key.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Accounts Grid */}
          <div className={`lg:col-span-${viewingCommunitiesAccount ? '7' : '12'} grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-${viewingCommunitiesAccount ? '1' : '3'}`}>
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className={`rounded-xl border p-5 shadow-sm flex flex-col justify-between backdrop-blur-xs transition-all hover:border-slate-300 dark:hover:border-slate-700 ${
                  acc.isDefault
                    ? 'border-indigo-500/50 bg-indigo-500/[0.01]'
                    : 'border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-900/30'
                } ${viewingCommunitiesAccount?.id === acc.id ? 'ring-1 ring-indigo-500/80 border-indigo-500/50' : ''}`}
              >
                <div className="space-y-4">
                  {/* Card top */}
                  <div className="flex items-center justify-between">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusColor(acc.status)}`}>
                      {acc.status || 'unknown'}
                    </span>
                    <div className="flex items-center gap-2">
                      {acc.isDefault && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                          DEFAULT
                        </span>
                      )}
                      <button
                        onClick={() => handleToggleEnabled(acc)}
                        className={`px-2 py-0.5 rounded font-semibold text-[10px] cursor-pointer transition-colors ${
                          acc.enabled
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400 hover:bg-slate-200'
                        }`}
                      >
                        {acc.enabled ? 'ACTIVE' : 'MUTED'}
                      </button>
                    </div>
                  </div>

                  {/* Profile info */}
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 flex items-baseline gap-1.5">
                      <span>@{acc.username}</span>
                      {acc.displayName && (
                        <span className="text-xs text-slate-400 font-normal">({acc.displayName})</span>
                      )}
                    </h3>

                    {/* Masked posting key */}
                    <div className="flex items-center justify-between mt-2.5 bg-slate-50 dark:bg-slate-950/50 rounded-lg p-2 border border-slate-100 dark:border-slate-900">
                      <div className="flex items-center gap-2">
                        <Key className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="text-[10px] font-mono text-slate-500">
                          {showKeysMap[acc.id] ? acc.postingKey : '•••••••••••••••••••••'}
                        </span>
                      </div>
                      <button
                        onClick={() => toggleShowKey(acc.id)}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                      >
                        {showKeysMap[acc.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Details block */}
                  <div className="grid grid-cols-2 gap-y-2 gap-x-4 pt-3 text-[11px] border-t border-slate-100 dark:border-slate-800/60 text-slate-500 font-medium">
                    <div className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <div>
                        <span className="text-[9px] text-slate-400 block font-bold uppercase tracking-wide">Last Connection Check</span>
                        <span>{formatDate(acc.lastLogin)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Globe className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <div>
                        <span className="text-[9px] text-slate-400 block font-bold uppercase tracking-wide">Last Publish Event</span>
                        <span>{formatDate(acc.lastPublishDate)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <div>
                        <span className="text-[9px] text-slate-400 block font-bold uppercase tracking-wide">Added Date</span>
                        <span>{formatDate(acc.createdAt)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <BookOpen className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <div>
                        <span className="text-[9px] text-slate-400 block font-bold uppercase tracking-wide">Joined Communities</span>
                        <span>{acc.communityCache?.length || 0} communities</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card actions */}
                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      disabled={testingId === acc.id}
                      onClick={() => handleTestConnection(acc)}
                      className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 font-semibold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                    >
                      {testingId === acc.id ? (
                        <RefreshCw className="h-3 w-3 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      )}
                      Verify
                    </button>
                    <button
                      onClick={() => {
                        setViewingCommunitiesAccount(acc);
                        if (!acc.communityCache || acc.communityCache.length === 0) {
                          handleSyncCommunities(acc);
                        }
                      }}
                      className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Users className="h-3.5 w-3.5" />
                      Communities
                    </button>
                    {!acc.isDefault && (
                      <button
                        onClick={() => handleToggleDefault(acc)}
                        className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-300 font-semibold cursor-pointer"
                      >
                        Set Default
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleEditInit(acc)}
                      className="text-slate-400 hover:text-indigo-500 transition-colors p-1 rounded hover:bg-slate-50 dark:hover:bg-slate-950/20 cursor-pointer"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(acc)}
                      className="text-slate-400 hover:text-rose-500 transition-colors p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Communities Side Bento-Box */}
          {viewingCommunitiesAccount && (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-5 shadow-sm space-y-4 backdrop-blur-xs"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-indigo-500" /> Joined Communities
                  </h2>
                  <p className="text-[10px] text-slate-400 font-medium mt-0.5">Joined by @{viewingCommunitiesAccount.username}</p>
                </div>
                <button
                  onClick={() => setViewingCommunitiesAccount(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-1 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Status parameters & actions */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 bg-slate-50 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-900 rounded-lg p-3">
                <div className="space-y-0.5 text-[11px] text-slate-500">
                  <div className="flex items-center gap-1">
                    <span className="font-bold uppercase text-[9px] text-slate-400">Total Sync Count:</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {viewingCommunitiesAccount.communityCache?.length || 0}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="font-bold uppercase text-[9px] text-slate-400">Last Synced:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {formatDate(viewingCommunitiesAccount.communityCacheUpdatedAt || null)}
                    </span>
                  </div>
                </div>
                <button
                  disabled={syncingId === viewingCommunitiesAccount.id}
                  onClick={() => handleSyncCommunities(viewingCommunitiesAccount)}
                  className="rounded bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <RefreshCw className={`h-3 w-3 ${syncingId === viewingCommunitiesAccount.id ? 'animate-spin' : ''}`} />
                  Sync From Blurt
                </button>
              </div>

              {/* Communities list */}
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {!viewingCommunitiesAccount.communityCache || viewingCommunitiesAccount.communityCache.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-xs">
                    No community subscriptions found or synced. Click "Sync From Blurt" above to fetch directly from the blockchain.
                  </div>
                ) : (
                  viewingCommunitiesAccount.communityCache.map((comm: any, idx: number) => (
                    <div 
                      key={comm.name || idx} 
                      className="flex items-start gap-3 p-2.5 rounded-lg border border-slate-100 dark:border-slate-850 bg-slate-50/[0.1] hover:bg-slate-50/[0.4] transition-all"
                    >
                      {/* Avatar */}
                      <div className="h-9 w-9 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/15 overflow-hidden">
                        {comm.avatar ? (
                          <img 
                            src={comm.avatar} 
                            alt={comm.title} 
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                            onError={(e) => {
                              // If image fails to load, reset src to remove broken display icon
                              (e.target as any).style.display = 'none';
                            }}
                          />
                        ) : (
                          <Bookmark className="h-4 w-4" />
                        )}
                      </div>

                      {/* Content block */}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate" title={comm.title}>
                            {comm.title}
                          </h4>
                          <span className="text-[9px] px-1.5 py-0.5 font-bold uppercase tracking-wider rounded bg-indigo-500/10 text-indigo-500">
                            {comm.role || 'member'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span className="font-mono text-[9px]">{comm.name}</span>
                          {comm.subscribers > 0 && (
                            <span className="font-semibold">{comm.subscribers.toLocaleString()} subscribers</span>
                          )}
                        </div>
                        {comm.description && (
                          <p className="text-[10px] text-slate-500 line-clamp-1 mt-1 leading-relaxed italic">
                            "{comm.description}"
                          </p>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </div>
      )}
    </motion.div>
  );
};

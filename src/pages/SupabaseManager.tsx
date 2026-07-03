/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import axios from 'axios';
import { 
  Database, RefreshCw, Key, Link2, Trash2, Check, 
  Server, AlertCircle, Plus, Edit2, X, Play, ShieldAlert,
  HardDrive, UploadCloud, Image, FileText, FolderPlus, Copy,
  ExternalLink, CheckCircle, Info, ShieldCheck, Clock
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface SupabaseAccount {
  id: number;
  projectName: string;
  projectUrl: string;
  anonKey: string;
  serviceRoleKey: string;
  bucketName: string;
  defaultBucket: string;
  enabled: boolean;
  defaultAccount: boolean;
  lastUpload: string | null;
  connectionStatus: string;
  createdAt: string;
  updatedAt: string;
}

interface UploadProgressState {
  percent: number;
  speed: string;
  remainingTime: string;
  status: 'idle' | 'uploading' | 'success' | 'failed';
  message: string;
}

export const SupabaseManager: React.FC = () => {
  const { addLog, language, t } = useApp();
  const [activeTab, setActiveTab] = useState<'connections' | 'gallery'>('connections');
  
  // List state
  const [connections, setConnections] = useState<SupabaseAccount[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  
  // Account Form states
  const [isAdding, setIsAdding] = useState<boolean>(false);
  const [editingConnection, setEditingConnection] = useState<SupabaseAccount | null>(null);
  
  const [projectName, setProjectName] = useState<string>('');
  const [projectUrl, setProjectUrl] = useState<string>('');
  const [anonKey, setAnonKey] = useState<string>('');
  const [serviceRoleKey, setServiceRoleKey] = useState<string>('');
  const [bucketName, setBucketName] = useState<string>('crypto-digests');
  const [defaultBucket, setDefaultBucket] = useState<string>('');
  const [defaultAccount, setDefaultAccount] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Connection testing state
  const [testingId, setTestingId] = useState<number | null>(null);
  const [testingForm, setTestingForm] = useState<boolean>(false);

  // Gallery & Upload States
  const [currentFolder, setCurrentFolder] = useState<string>('articles');
  const [galleryFiles, setGalleryFiles] = useState<any[]>([]);
  const [galleryFolders, setGalleryFolders] = useState<string[]>([]);
  const [loadingGallery, setLoadingGallery] = useState<boolean>(false);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Custom folder creation
  const [newFolderName, setNewFolderName] = useState<string>('');
  const [isCreatingFolder, setIsCreatingFolder] = useState<boolean>(false);

  // Live upload progress metrics
  const [uploadProgress, setUploadProgress] = useState<UploadProgressState>({
    percent: 0,
    speed: '',
    remainingTime: '',
    status: 'idle',
    message: ''
  });

  const fetchConnections = async () => {
    try {
      const res = await axios.get('/api/supabase');
      if (Array.isArray(res.data)) {
        setConnections(res.data);
      }
    } catch (err: any) {
      console.error('Failed to load Supabase configurations:', err);
      addLog('error', `Failed to load Supabase configurations: ${err.message}`, 'Supabase Manager');
    } finally {
      setLoading(false);
    }
  };

  const fetchGallery = async () => {
    if (activeTab !== 'gallery') return;
    setLoadingGallery(true);
    try {
      const res = await axios.get(`/api/storage/files?folder=${currentFolder}`);
      setGalleryFiles(res.data.files || []);
      setGalleryFolders(res.data.folders || []);
    } catch (err: any) {
      console.error('Failed to load gallery files:', err);
      addLog('warning', `Could not fetch files from bucket: ${err.message}. Ensure bucket exists.`, 'Storage Manager');
    } finally {
      setLoadingGallery(false);
    }
  };

  useEffect(() => {
    fetchConnections();
  }, []);

  useEffect(() => {
    fetchGallery();
  }, [activeTab, currentFolder]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectUrl.trim() || !anonKey.trim()) {
      addLog('warning', 'Project URL and Anon Key are required.', 'Supabase Manager');
      return;
    }

    setSubmitting(true);
    setTestingForm(true);
    try {
      addLog('info', 'Running validation test on Supabase credentials...', 'Supabase Manager');
      const testRes = await axios.post('/api/supabase/test-direct', {
        projectUrl: projectUrl.trim(),
        anonKey: anonKey.trim(),
        bucketName: bucketName.trim(),
        serviceRoleKey: serviceRoleKey.trim()
      });

      const initialStatus = testRes.data.status || 'unknown';

      await axios.post('/api/supabase', {
        projectName: projectName.trim() || 'My Supabase Project',
        projectUrl: projectUrl.trim(),
        anonKey: anonKey.trim(),
        serviceRoleKey: serviceRoleKey.trim(),
        bucketName: bucketName.trim(),
        defaultBucket: defaultBucket.trim(),
        defaultAccount,
        enabled: true,
        connectionStatus: initialStatus
      });

      addLog('success', `Supabase account configured successfully. Connection: ${initialStatus}`, 'Supabase Manager');
      
      // Clear form
      setProjectName('');
      setProjectUrl('');
      setAnonKey('');
      setServiceRoleKey('');
      setBucketName('crypto-digests');
      setDefaultBucket('');
      setDefaultAccount(false);
      setIsAdding(false);
      
      await fetchConnections();
    } catch (err: any) {
      const msg = err.response?.data?.details || err.message;
      addLog('error', `Failed to configure Supabase: ${msg}`, 'Supabase Manager');
    } finally {
      setSubmitting(false);
      setTestingForm(false);
    }
  };

  const handleEditInit = (conn: SupabaseAccount) => {
    setEditingConnection(conn);
    setProjectName(conn.projectName);
    setProjectUrl(conn.projectUrl);
    setAnonKey('********');
    setServiceRoleKey(conn.serviceRoleKey ? '********' : '');
    setBucketName(conn.bucketName);
    setDefaultBucket(conn.defaultBucket);
    setDefaultAccount(conn.defaultAccount);
    setIsAdding(false);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingConnection) return;

    setSubmitting(true);
    try {
      const payload: any = {
        projectName: projectName.trim(),
        projectUrl: projectUrl.trim(),
        bucketName: bucketName.trim(),
        defaultBucket: defaultBucket.trim(),
        defaultAccount,
        enabled: editingConnection.enabled
      };

      if (anonKey.trim() && anonKey !== '********') {
        payload.anonKey = anonKey.trim();
      }
      if (serviceRoleKey.trim() && serviceRoleKey !== '********') {
        payload.serviceRoleKey = serviceRoleKey.trim();
      } else if (serviceRoleKey === '') {
        payload.serviceRoleKey = '';
      }

      await axios.put(`/api/supabase/${editingConnection.id}`, payload);
      addLog('success', `Supabase connection profile updated.`, 'Supabase Manager');
      setEditingConnection(null);
      await fetchConnections();
    } catch (err: any) {
      addLog('error', `Failed to update Supabase connection: ${err.message}`, 'Supabase Manager');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this Supabase storage connection?')) {
      return;
    }

    try {
      await axios.delete(`/api/supabase/${id}`);
      addLog('warning', 'Supabase storage provider removed.', 'Supabase Manager');
      await fetchConnections();
    } catch (err: any) {
      addLog('error', `Failed to delete connection: ${err.message}`, 'Supabase Manager');
    }
  };

  const handleToggleDefault = async (conn: SupabaseAccount) => {
    try {
      await axios.put(`/api/supabase/${conn.id}`, {
        defaultAccount: !conn.defaultAccount
      });
      addLog('success', `Active storage provider changed.`, 'Supabase Manager');
      await fetchConnections();
    } catch (err: any) {
      addLog('error', `Failed to set default storage: ${err.message}`, 'Supabase Manager');
    }
  };

  const handleToggleEnabled = async (conn: SupabaseAccount) => {
    try {
      await axios.put(`/api/supabase/${conn.id}`, {
        enabled: !conn.enabled
      });
      addLog('info', `Storage connection ${!conn.enabled ? 'enabled' : 'disabled'}.`, 'Supabase Manager');
      await fetchConnections();
    } catch (err: any) {
      addLog('error', `Failed to toggle storage state: ${err.message}`, 'Supabase Manager');
    }
  };

  const handleTestConnection = async (conn: SupabaseAccount) => {
    setTestingId(conn.id);
    addLog('info', `Verifying storage permissions and checking bucket existence for "${conn.projectName || conn.projectUrl}"...`, 'Supabase Manager');
    try {
      const res = await axios.post(`/api/supabase/${conn.id}/test`);
      if (res.data.success) {
        addLog('success', `Supabase verified. Bucket exists. Write & public URL permissions OK.`, 'Supabase Manager');
      } else {
        addLog('error', `Verification failed for "${conn.projectName}": ${res.data.message}`, 'Supabase Manager');
      }
      await fetchConnections();
    } catch (err: any) {
      addLog('error', `Failed to run connection test: ${err.message}`, 'Supabase Manager');
    } finally {
      setTestingId(null);
    }
  };

  // Upload mechanics
  const triggerUploadFile = (file: File) => {
    // Limits: 20MB
    const limit = 20 * 1024 * 1024;
    if (file.size > limit) {
      addLog('error', `File size exceeds 20 MB limit. (Actual: ${(file.size / 1024 / 1024).toFixed(2)} MB)`, 'Storage Manager');
      setUploadProgress({
        percent: 0,
        speed: '',
        remainingTime: '',
        status: 'failed',
        message: 'File size exceeds 20 MB.'
      });
      return;
    }

    const allowedFormats = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowedFormats.includes(file.type)) {
      addLog('error', `Unsupported file format. Supported: PNG, JPG, JPEG, WEBP.`, 'Storage Manager');
      setUploadProgress({
        percent: 0,
        speed: '',
        remainingTime: '',
        status: 'failed',
        message: 'Unsupported format. Supported: PNG, JPG, JPEG, WEBP.'
      });
      return;
    }

    const formData = new FormData();
    formData.append('image', file);
    formData.append('folder', currentFolder);

    setUploadProgress({
      percent: 0,
      speed: '0 KB/s',
      remainingTime: 'Calculating...',
      status: 'uploading',
      message: 'Beginning secure transmission to Supabase Storage...'
    });

    const startTime = Date.now();

    axios.post('/api/storage/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      },
      onUploadProgress: (progressEvent) => {
        const loaded = progressEvent.loaded;
        const total = progressEvent.total || loaded;
        const percent = Math.round((loaded * 100) / total);
        
        const elapsed = (Date.now() - startTime) / 1000; // seconds
        const speed = elapsed > 0 ? (loaded / elapsed) : 0; // bytes/sec
        const remainingBytes = total - loaded;
        const remainingTime = speed > 0 ? (remainingBytes / speed) : 0;

        let speedStr = '';
        if (speed > 1024 * 1024) {
          speedStr = `${(speed / 1024 / 1024).toFixed(2)} MB/s`;
        } else {
          speedStr = `${(speed / 1024).toFixed(1)} KB/s`;
        }

        const remainingStr = remainingTime > 0 ? `${Math.ceil(remainingTime)}s remaining` : 'Completing...';

        setUploadProgress({
          percent,
          speed: speedStr,
          remainingTime: remainingStr,
          status: 'uploading',
          message: `Transmitting block data... ${percent}% complete.`
        });
      }
    })
    .then((res) => {
      setUploadProgress({
        percent: 100,
        speed: '',
        remainingTime: '',
        status: 'success',
        message: 'Upload completed and public CDN URL generated!'
      });
      addLog('success', `Uploaded image. Public URL: ${res.data.url}`, 'Storage Manager');
      fetchGallery();
      fetchConnections(); // refresh last upload times
    })
    .catch((err) => {
      const errorMsg = err.response?.data?.details || err.response?.data?.error || err.message;
      setUploadProgress({
        percent: 0,
        speed: '',
        remainingTime: '',
        status: 'failed',
        message: `Upload failed: ${errorMsg}`
      });
      addLog('error', `Storage upload failure: ${errorMsg}`, 'Storage Manager');
    });
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      triggerUploadFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      triggerUploadFile(e.target.files[0]);
    }
  };

  const handleDeleteFile = async (filePath: string) => {
    if (!window.confirm(`Are you sure you want to delete /${filePath}?`)) {
      return;
    }

    try {
      await axios.post('/api/storage/delete', { filePath });
      addLog('warning', `Deleted file /${filePath} from storage.`, 'Storage Manager');
      fetchGallery();
    } catch (err: any) {
      addLog('error', `Failed to delete file: ${err.message}`, 'Storage Manager');
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const folderNameClean = newFolderName.trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (!folderNameClean) return;

    try {
      await axios.post('/api/storage/create-folder', { folderPath: folderNameClean });
      addLog('success', `Created folder "${folderNameClean}" successfully.`, 'Storage Manager');
      setNewFolderName('');
      setIsCreatingFolder(false);
      setCurrentFolder(folderNameClean);
    } catch (err: any) {
      addLog('error', `Failed to create folder: ${err.message}`, 'Storage Manager');
    }
  };

  const handleDeleteFolder = async (folderName: string) => {
    if (!window.confirm(`Are you sure you want to delete folder "${folderName}" and all contents?`)) {
      return;
    }

    try {
      await axios.post('/api/storage/delete-folder', { folderPath: folderName });
      addLog('warning', `Deleted folder "${folderName}" and its content.`, 'Storage Manager');
      if (currentFolder === folderName) {
        setCurrentFolder('articles');
      } else {
        fetchGallery();
      }
    } catch (err: any) {
      addLog('error', `Failed to delete folder: ${err.message}`, 'Storage Manager');
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    addLog('info', 'Public image CDN URL copied to clipboard.', 'Storage Manager');
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Connected':
        return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25';
      case 'Bucket Not Found':
        return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25';
      case 'Invalid URL':
      case 'Invalid Key':
      case 'Unreachable':
        return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25';
      case 'Permission Denied':
        return 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/25';
      case 'Timeout':
        return 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25';
      default:
        return 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/25';
    }
  };

  const defaultAccountExists = connections.some(c => c.defaultAccount && c.enabled);
  const activeStorageAccount = connections.find(c => c.defaultAccount && c.enabled) || connections.find(c => c.enabled);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      {/* Header and top tab selectors */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{t('supabase_title')}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {t('supabase_subtitle')}
          </p>
        </div>

        {/* Tab switcher */}
        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-950 p-1 border border-slate-200/50 dark:border-slate-900 shrink-0">
          <button
            onClick={() => setActiveTab('connections')}
            className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
              activeTab === 'connections'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-500 hover:text-slate-750 dark:hover:text-slate-350'
            }`}
          >
            <Database className="h-3.5 w-3.5 inline mr-1.5" /> Connections
          </button>
          <button
            onClick={() => {
              if (!activeStorageAccount) {
                addLog('warning', 'Please link and enable at least one Supabase storage connection first.', 'Supabase Manager');
                return;
              }
              setActiveTab('gallery');
            }}
            className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
              activeTab === 'gallery'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-500 hover:text-slate-750 dark:hover:text-slate-350'
            }`}
          >
            <Image className="h-3.5 w-3.5 inline mr-1.5" /> Upload & Gallery
          </button>
        </div>
      </div>

      {/* Tab 1: Connections */}
      {activeTab === 'connections' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">Storage Profiles</h2>
            {!isAdding && !editingConnection && (
              <button
                onClick={() => {
                  setIsAdding(true);
                  setProjectName('');
                  setProjectUrl('');
                  setAnonKey('');
                  setServiceRoleKey('');
                  setBucketName('crypto-digests');
                  setDefaultBucket('');
                  setDefaultAccount(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Configure Storage
              </button>
            )}
          </div>

          {/* Adding Configuration */}
          {isAdding && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="rounded-xl border border-indigo-200 dark:border-indigo-950 bg-indigo-50/15 dark:bg-indigo-950/10 p-6 space-y-4 backdrop-blur-xs"
            >
              <div className="flex items-center justify-between pb-2 border-b border-indigo-100 dark:border-indigo-950">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                  <Database className="h-4 w-4 text-indigo-500" /> New Supabase Configuration
                </h3>
                <button onClick={() => setIsAdding(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleRegister} className="grid gap-4 sm:grid-cols-2 md:grid-cols-4 items-end">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Project Name
                  </label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="e.g. Mirror DB"
                    required
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Supabase Endpoint URL
                  </label>
                  <input
                    type="url"
                    value={projectUrl}
                    onChange={(e) => setProjectUrl(e.target.value)}
                    placeholder="https://your-proj.supabase.co"
                    required
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Anon API Key (anon/public)
                  </label>
                  <input
                    type="password"
                    value={anonKey}
                    onChange={(e) => setAnonKey(e.target.value)}
                    placeholder="eyJhbGciOi..."
                    required
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Service Role Key (Optional)
                  </label>
                  <input
                    type="password"
                    value={serviceRoleKey}
                    onChange={(e) => setServiceRoleKey(e.target.value)}
                    placeholder="service_role secret key"
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Storage Bucket Name
                  </label>
                  <input
                    type="text"
                    value={bucketName}
                    onChange={(e) => setBucketName(e.target.value)}
                    placeholder="crypto-digests"
                    required
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Default Bucket Folder
                  </label>
                  <input
                    type="text"
                    value={defaultBucket}
                    onChange={(e) => setDefaultBucket(e.target.value)}
                    placeholder="e.g. articles (optional)"
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-4 py-2 sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={defaultAccount}
                      onChange={(e) => setDefaultAccount(e.target.checked)}
                      className="h-4 w-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500"
                    />
                    Set Active Provider
                  </label>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer shadow-sm"
                  >
                    {submitting ? 'Testing & Saving...' : 'Link Connection'}
                  </button>
                </div>
              </form>
              <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                <span>
                  All credentials, including service_role secrets, are encrypted using secure AES-256 before storage on disk.
                </span>
              </div>
            </motion.div>
          )}

          {/* Editing Configuration */}
          {editingConnection && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="rounded-xl border border-amber-200 dark:border-amber-950 bg-amber-50/10 dark:bg-amber-950/10 p-6 space-y-4 backdrop-blur-xs"
            >
              <div className="flex items-center justify-between pb-2 border-b border-amber-100 dark:border-amber-950">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                  <Edit2 className="h-4 w-4 text-amber-500" /> Edit Storage Connection: {editingConnection.projectName}
                </h3>
                <button onClick={() => setEditingConnection(null)} className="text-slate-400 hover:text-slate-600">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleUpdate} className="grid gap-4 sm:grid-cols-2 md:grid-cols-4 items-end">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Project Name
                  </label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Supabase Endpoint URL
                  </label>
                  <input
                    type="url"
                    value={projectUrl}
                    onChange={(e) => setProjectUrl(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Anon API Key (Leave as is to keep unmodified)
                  </label>
                  <input
                    type="password"
                    value={anonKey}
                    onChange={(e) => setAnonKey(e.target.value)}
                    placeholder="********"
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Service Key (Leave as is to keep unmodified)
                  </label>
                  <input
                    type="password"
                    value={serviceRoleKey}
                    onChange={(e) => setServiceRoleKey(e.target.value)}
                    placeholder="service_role key"
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Storage Bucket Name
                  </label>
                  <input
                    type="text"
                    value={bucketName}
                    onChange={(e) => setBucketName(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Default Bucket Folder
                  </label>
                  <input
                    type="text"
                    value={defaultBucket}
                    onChange={(e) => setDefaultBucket(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-800"
                  />
                </div>
                <div className="flex items-center gap-4 py-2 sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={defaultAccount}
                      onChange={(e) => setDefaultAccount(e.target.checked)}
                      className="h-4 w-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500"
                    />
                    Make Active Provider
                  </label>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer shadow-sm"
                  >
                    {submitting ? 'Saving...' : 'Save Configuration'}
                  </button>
                </div>
              </form>
            </motion.div>
          )}

          {/* List display */}
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
            </div>
          ) : connections.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-12 text-center shadow-sm">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700">
                <Database className="h-6 w-6 text-indigo-500" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-slate-900 dark:text-slate-50">No Storage Profiles Configured</h3>
              <p className="mt-2 text-sm text-slate-500 max-w-sm mx-auto">
                Connect your first Supabase project bucket to activate decentralized image publishing backups.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2">
              {connections.map((conn) => (
                <div
                  key={conn.id}
                  className={`rounded-xl border p-5 shadow-sm flex flex-col justify-between backdrop-blur-xs transition-all hover:border-slate-300 dark:hover:border-slate-700 ${
                    conn.defaultAccount && conn.enabled
                      ? 'border-indigo-500/50 bg-indigo-500/[0.01]'
                      : 'border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-900/30'
                  }`}
                >
                  <div className="space-y-4">
                    {/* Top status bar */}
                    <div className="flex items-center justify-between">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusColor(conn.connectionStatus)}`}>
                        {conn.connectionStatus || 'unknown'}
                      </span>
                      <div className="flex items-center gap-2">
                        {conn.defaultAccount && conn.enabled && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                            ACTIVE
                          </span>
                        )}
                        <button
                          onClick={() => handleToggleEnabled(conn)}
                          className={`px-2 py-0.5 rounded font-semibold text-[10px] cursor-pointer ${
                            conn.enabled
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400 hover:bg-slate-250'
                          }`}
                        >
                          {conn.enabled ? 'ENABLED' : 'MUTED'}
                        </button>
                      </div>
                    </div>

                    {/* Instance identifiers */}
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                        {conn.projectName || 'My Supabase Project'}
                      </h3>
                      <p className="text-[10px] font-mono text-slate-400 mt-1 truncate max-w-xs md:max-w-md">URL: {conn.projectUrl}</p>
                    </div>

                    {/* Table values */}
                    <div className="grid grid-cols-2 gap-y-2 gap-x-4 pt-3 text-[11px] border-t border-slate-150/65 dark:border-slate-800/60 text-slate-500 font-medium">
                      <div>
                        <span className="text-[9px] text-slate-400 block font-bold uppercase">Main Bucket</span>
                        <span className="text-slate-800 dark:text-slate-300 font-mono text-[10px]">{conn.bucketName}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-400 block font-bold uppercase">Default Path</span>
                        <span className="text-slate-800 dark:text-slate-300 font-mono text-[10px]">{conn.defaultBucket || 'root (articles)'}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-400 block font-bold uppercase">Last Image Upload</span>
                        <span className="text-slate-800 dark:text-slate-300">{conn.lastUpload ? new Date(conn.lastUpload).toLocaleDateString(language) : 'Never'}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-400 block font-bold uppercase">Created Date</span>
                        <span className="text-slate-800 dark:text-slate-300">{new Date(conn.createdAt).toLocaleDateString(language)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions footer */}
                  <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <button
                        disabled={testingId === conn.id}
                        onClick={() => handleTestConnection(conn)}
                        className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {testingId === conn.id ? (
                          <RefreshCw className="h-3 w-3 animate-spin" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        )}
                        Verify Permissions
                      </button>
                      {!conn.defaultAccount && conn.enabled && (
                        <button
                          onClick={() => handleToggleDefault(conn)}
                          className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-300 font-semibold cursor-pointer"
                        >
                          Make Active
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleEditInit(conn)}
                        className="text-slate-400 hover:text-indigo-500 transition-colors p-1 rounded hover:bg-slate-50 dark:hover:bg-slate-950/20 cursor-pointer"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(conn.id)}
                        className="text-slate-400 hover:text-rose-500 transition-colors p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/20 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Upload & Gallery (Storage Manager) */}
      {activeTab === 'gallery' && activeStorageAccount && (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* File Upload Zone & Folders (Left block) */}
          <div className="lg:col-span-5 space-y-4">
            {/* Active storage metadata card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-850 bg-slate-50/40 dark:bg-slate-950/25 p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="h-5 w-5 text-indigo-500" />
                <div>
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">Active Storage Provider</h3>
                  <p className="text-[10px] text-slate-450 font-medium">Project: {activeStorageAccount.projectName} (Bucket: {activeStorageAccount.bucketName})</p>
                </div>
              </div>
              <span className="text-[10px] px-2 py-0.5 font-bold rounded bg-indigo-500/10 text-indigo-500">
                Connected
              </span>
            </div>

            {/* Drag & Drop Upload Block */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-5 shadow-sm space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Secure Image Ingestion</h3>
              
              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
                  dragActive
                    ? 'border-indigo-500 bg-indigo-500/[0.02]'
                    : 'border-slate-250 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-900 bg-slate-50/[0.1]'
                }`}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/png, image/jpeg, image/jpg, image/webp"
                  className="hidden"
                />
                <UploadCloud className="h-10 w-10 text-slate-400 mx-auto stroke-[1.5]" />
                <h4 className="text-xs font-bold text-slate-700 dark:text-slate-350 mt-2">
                  Drag and drop files here, or click to browse
                </h4>
                <p className="text-[10px] text-slate-400 mt-1">
                  Supported: PNG, JPG, JPEG, WEBP. Maximum file size: 20 MB.
                </p>
              </div>

              {/* Upload live progress bar */}
              <AnimatePresence>
                {uploadProgress.status !== 'idle' && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className={`rounded-lg border p-3 text-xs space-y-2 ${
                      uploadProgress.status === 'uploading'
                        ? 'bg-indigo-50/10 border-indigo-500/10 text-indigo-800 dark:text-indigo-400'
                        : uploadProgress.status === 'success'
                        ? 'bg-emerald-500/[0.02] border-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                        : 'bg-rose-500/[0.02] border-rose-500/15 text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span className="flex items-center gap-1.5">
                        {uploadProgress.status === 'uploading' && <RefreshCw className="h-3 w-3 animate-spin text-indigo-500" />}
                        {uploadProgress.status === 'success' && <CheckCircle className="h-4 w-4 text-emerald-500" />}
                        {uploadProgress.status === 'failed' && <AlertCircle className="h-4 w-4 text-rose-500" />}
                        {uploadProgress.status === 'uploading' ? 'Uploading Image...' : uploadProgress.status === 'success' ? 'Upload Complete' : 'Upload Failed'}
                      </span>
                      {uploadProgress.status === 'uploading' && (
                        <span className="font-mono">{uploadProgress.percent}%</span>
                      )}
                    </div>
                    
                    {/* Bar */}
                    {uploadProgress.status === 'uploading' && (
                      <div className="w-full bg-slate-100 dark:bg-slate-900 rounded-full h-1.5 overflow-hidden">
                        <div className="bg-indigo-600 h-1.5 rounded-full transition-all duration-300" style={{ width: `${uploadProgress.percent}%` }} />
                      </div>
                    )}

                    {/* Meta info */}
                    <div className="flex items-center justify-between text-[10px] text-slate-450 font-medium">
                      <span>{uploadProgress.message}</span>
                      {uploadProgress.status === 'uploading' && (
                        <span className="font-mono">{uploadProgress.speed} | {uploadProgress.remainingTime}</span>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Folder Navigation Block */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-slate-100 dark:border-slate-800/80">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Folder Isolation</h3>
                {!isCreatingFolder && (
                  <button
                    onClick={() => setIsCreatingFolder(true)}
                    className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline font-bold"
                  >
                    <FolderPlus className="h-3 w-3 inline mr-1" /> New Folder
                  </button>
                )}
              </div>

              {isCreatingFolder && (
                <form onSubmit={handleCreateFolder} className="flex gap-2 items-center">
                  <input
                    type="text"
                    required
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Folder name (e.g. covers)"
                    className="flex-1 px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-250 dark:border-slate-850 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <button type="submit" className="px-2.5 py-1 bg-indigo-600 text-white rounded text-xs font-bold">
                    Create
                  </button>
                  <button type="button" onClick={() => setIsCreatingFolder(false)} className="text-slate-400 p-1">
                    <X className="h-4 w-4" />
                  </button>
                </form>
              )}

              {/* Standard presets & discovered subfolders */}
              <div className="space-y-1">
                {['articles', 'covers', 'temp', 'drafts', ...galleryFolders.filter(f => !['articles', 'covers', 'temp', 'drafts'].includes(f))].map((folderName) => (
                  <div
                    key={folderName}
                    onClick={() => setCurrentFolder(folderName)}
                    className={`flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-all ${
                      currentFolder === folderName
                        ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/15'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-950/30'
                    }`}
                  >
                    <span>/{folderName}</span>
                    <div className="flex items-center gap-1.5">
                      {currentFolder === folderName && <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />}
                      {!['articles', 'covers', 'temp', 'drafts'].includes(folderName) && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteFolder(folderName);
                          }}
                          className="text-slate-400 hover:text-rose-500 p-0.5 rounded"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Files Gallery Grid (Right block) */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800/85">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                  <Image className="h-4 w-4 text-indigo-500" /> Image Browser
                </h3>
                <p className="text-[10px] text-slate-400 font-medium mt-0.5">Directory: /{currentFolder}/ ({galleryFiles.length} images)</p>
              </div>
              <button
                onClick={fetchGallery}
                disabled={loadingGallery}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingGallery ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {loadingGallery ? (
              <div className="flex items-center justify-center py-16">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
              </div>
            ) : galleryFiles.length === 0 ? (
              <div className="text-center py-16 text-slate-400 text-xs border border-dashed border-slate-200 dark:border-slate-850 rounded-xl bg-slate-50/10">
                <Image className="h-8 w-8 text-slate-300 mx-auto stroke-[1.5] mb-2" />
                This folder is empty. Drag and drop an image onto the secure linker to perform your first storage sync.
              </div>
            ) : (
              <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-3 overflow-y-auto max-h-[500px] pr-1">
                {galleryFiles.map((file, index) => (
                  <div
                    key={file.name || index}
                    className="rounded-lg border border-slate-200 dark:border-slate-850 bg-slate-50/30 dark:bg-slate-950/20 p-2 space-y-2 group relative overflow-hidden"
                  >
                    {/* Thumbnail box */}
                    <div className="aspect-square rounded bg-slate-100 dark:bg-slate-900 flex items-center justify-center border border-slate-150/45 dark:border-slate-900 overflow-hidden relative">
                      <img
                        src={file.url}
                        alt={file.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        onError={(e) => {
                          (e.target as any).src = 'data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%2522%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20fill%3D%22%23eee%22%2F%3E%3C%2Fsvg%3E';
                        }}
                      />
                      
                      {/* Floating hover controls */}
                      <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <button
                          onClick={() => copyToClipboard(file.url)}
                          className="p-1.5 rounded-md bg-white hover:bg-slate-100 text-slate-800 shadow-sm cursor-pointer"
                          title="Copy Link"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <a
                          href={file.url}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-md bg-white hover:bg-slate-100 text-slate-800 shadow-sm"
                          title="Open URL"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        <button
                          onClick={() => handleDeleteFile(file.path)}
                          className="p-1.5 rounded-md bg-white hover:bg-rose-50 text-rose-600 shadow-sm cursor-pointer"
                          title="Delete File"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* File text metadata */}
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[10px] font-bold text-slate-700 dark:text-slate-350 truncate" title={file.name}>
                        {file.name.substring(file.name.indexOf('_') + 1)}
                      </p>
                      <div className="flex items-center justify-between text-[8px] font-semibold text-slate-400 font-mono">
                        <span>{file.metadata ? `${(file.metadata.size / 1024).toFixed(0)} KB` : 'Unknown size'}</span>
                        <span>{file.createdAt ? new Date(file.createdAt).toLocaleDateString(language) : ''}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
};

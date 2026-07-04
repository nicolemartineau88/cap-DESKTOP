/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Redesigned Dedicated Markdown Editor - English Only, Clean Focus, No Sidebar or Inline Preview.
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import axios from 'axios';
import { 
  FileText, Save, Loader2, Play, Check, Trash2, Copy, Plus,
  Sparkles, Smile, Image as ImageIcon, Globe, RefreshCw,
  FolderClosed, AlertCircle, CheckCircle, Info, BookOpen, Clock, Tag,
  Eye, ArrowRight, Upload, Terminal, X, UploadCloud, Wand2
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface BlurtAccount {
  id: number;
  username: string;
  displayName: string;
  isDefault: boolean;
  enabled: boolean;
  communityCache?: any[];
  communityCacheUpdatedAt?: string | null;
}

interface Draft {
  id: number;
  title: string;
  subtitle: string;
  seoTitle: string;
  coinName: string;
  currentPrice: string;
  change24h: string;
  volume24h: string;
  body: string;
  tags: string;
  category: string;
  coverImageUrl: string;
  inlineImageUrls: string[];
  tokenUsage: number;
  wordCount: number;
  estReadingTime: number;
  createdAt: string;
  updatedAt: string;
}

export const ArticleEditor: React.FC = () => {
  const { addLog, setActivePage, t, language, prices, lastUpdated, fetchMarketData } = useApp();
  const isArabic = language === 'ar';

  // -------------------------------------------------------------
  // STATES
  // -------------------------------------------------------------
  const [accounts, setAccounts] = useState<BlurtAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [selectedCommunity, setSelectedCommunity] = useState<string>('blurt-195055');
  const [loadingAccounts, setLoadingAccounts] = useState<boolean>(true);
  const [syncingCommunities, setSyncingCommunities] = useState<boolean>(false);

  // Drafts States
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<number | null>(null);
  const [title, setTitle] = useState<string>('');
  const [content, setContentState] = useState<string>('');
  const setContent = (val: string) => {
    setContentState(val.replace(/\[inline_image_2\]/gi, ''));
  };
  const [tags, setTags] = useState<string>('');
  const [isAutoSaving, setIsAutoSaving] = useState<boolean>(false);
  const [lastAutoSaveTime, setLastAutoSaveTime] = useState<string>('');

  // Interactive Tools States
  const [showEmojiPicker, setShowEmojiPicker] = useState<boolean>(false);
  const [showImageUpload, setShowImageUpload] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [uploadError, setUploadError] = useState<string>('');
  const [uploadSuccess, setUploadSuccess] = useState<boolean>(false);

  // AI Gen States
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [topics, setTopics] = useState<any[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null);
  const [genSymbol, setGenSymbol] = useState<string>('BTC');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('crypto');
  const [templates, setTemplates] = useState<any[]>([]);
  const [genProgress, setGenProgress] = useState<number>(0);
  const [genStepMessage, setGenStepMessage] = useState<string>('');
  const [genLogs, setGenLogs] = useState<string[]>([]);
  const [elapsedTime, setElapsedTime] = useState<number>(0);

  // Styled Image Generation States
  const [editorStyleImage, setEditorStyleImage] = useState<string | null>(null);
  const [editorStyleDescription, setEditorStyleDescription] = useState<string | null>(null);
  const [editorInlineStyleImage, setEditorInlineStyleImage] = useState<string | null>(null);
  const [editorInlineStyleDescription, setEditorInlineStyleDescription] = useState<string | null>(null);
  const [analyzingEditorStyle, setAnalyzingEditorStyle] = useState<boolean>(false);
  const [analyzingEditorInlineStyle, setAnalyzingEditorInlineStyle] = useState<boolean>(false);
  const [generatingPlaceholder, setGeneratingPlaceholder] = useState<string | null>(null);
  const [placeholderPrompts, setPlaceholderPrompts] = useState<Record<string, string>>({});

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const logTerminalEndRef = useRef<HTMLDivElement | null>(null);
  const autoSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Available Coins for AI generation
  const availableCoins = [
    { symbol: 'BTC', name: 'Bitcoin' },
    { symbol: 'ETH', name: 'Ethereum' },
    { symbol: 'SOL', name: 'Solana' },
    { symbol: 'BNB', name: 'BNB Coin' },
    { symbol: 'XRP', name: 'XRP Ripple' },
    { symbol: 'DOGE', name: 'Dogecoin' },
    { symbol: 'ADA', name: 'Cardano' },
    { symbol: 'TRX', name: 'TRON' },
    { symbol: 'AVAX', name: 'Avalanche' },
    { symbol: 'LINK', name: 'Chainlink' }
  ];

  // Emojis for insertion
  const emojiCategories = [
    {
      name: 'Crypto & Finance',
      items: ['🚀', '📈', '📉', '💰', '🪙', '🔥', '💎', '📊', '⚡', '🤖', '💹', '💳']
    },
    {
      name: 'Bullet Marks & Badges',
      items: ['✅', '❌', '📢', '⚠️', '💡', '📝', '🔔', '🌍', '📌', '🔮', '🔍', '⭐']
    },
    {
      name: 'General Expressions',
      items: ['😀', '😂', '👍', '🙌', '🎉', '🤔', '😎', '👏', '🤝', '👀', '💪', '✨']
    }
  ];

  // -------------------------------------------------------------
  // LOAD ACCOUNTS, DRAFTS & RESTORE RECENT
  // -------------------------------------------------------------
  const loadAccounts = async (preserveSelection = false) => {
    try {
      setLoadingAccounts(true);
      const res = await axios.get('/api/blurt-accounts');
      if (Array.isArray(res.data)) {
        // Only enabled profiles are suitable for publishing
        const activeAccounts = res.data.filter(a => a.enabled);
        setAccounts(activeAccounts);

        if (activeAccounts.length > 0) {
          if (!preserveSelection || !selectedAccountId) {
            // Find default profile, or fallback to first
            const defaultAcc = activeAccounts.find(a => a.isDefault) || activeAccounts[0];
            setSelectedAccountId(defaultAcc.id);
            
            if (defaultAcc.communityCache && defaultAcc.communityCache.length > 0) {
              setSelectedCommunity(defaultAcc.communityCache[0].name);
            }
          }
        } else {
          setSelectedAccountId(null);
        }
      }
    } catch (err: any) {
      console.error('Failed to load Blurt accounts:', err);
      addLog('error', `Failed to load Blurt profiles in editor: ${err.message}`, 'Article Editor');
    } finally {
      setLoadingAccounts(false);
    }
  };

  const loadDrafts = async (selectId: number | null = null) => {
    try {
      const res = await axios.get('/api/drafts');
      if (Array.isArray(res.data)) {
        setDrafts(res.data);
        
        if (res.data.length > 0) {
          // Restore selected draft ID from localStorage or passed ID or first
          let targetId = selectId;
          if (!targetId) {
            const storedId = localStorage.getItem('active_preview_draft_id');
            if (storedId) {
              targetId = Number(storedId);
            }
          }

          let active = res.data.find(d => d.id === targetId);
          if (!active) {
            active = res.data[0];
          }

          setActiveDraftId(active.id);
          setTitle(active.title);
          setContent(active.body);
          setTags(active.tags);
          
          // Keep active_preview_draft_id synchronized so Publishing Preview detects it instantly
          localStorage.setItem('active_preview_draft_id', active.id.toString());
        } else {
          setActiveDraftId(null);
          setTitle('');
          setContent('');
          setTags('');
        }
      }
    } catch (err: any) {
      console.error('Failed to load drafts:', err);
      addLog('error', `Failed to load drafts: ${err.message}`, 'Article Editor');
    }
  };

  const loadTopics = async () => {
    try {
      const res = await axios.get('/api/topics');
      if (Array.isArray(res.data)) {
        setTopics(res.data);
        if (res.data.length > 0) {
          const firstTopic = res.data.find((t: any) => !t.completed) || res.data[0];
          setSelectedTopicId(firstTopic.id);
          const detectedSymbol = detectCoinFromText(firstTopic.title || '');
          setGenSymbol(detectedSymbol || 'BTC');
        }
      }
    } catch (err: any) {
      console.error('Failed to load topics in editor:', err);
    }
  };

  const loadTemplates = async () => {
    try {
      const res = await axios.get('/api/templates');
      if (Array.isArray(res.data)) {
        setTemplates(res.data);
        if (res.data.length > 0) {
          const hasCryptoDefault = res.data.some(t => t.id === 'crypto' || t.name === 'crypto');
          const defaultId = hasCryptoDefault ? 'crypto' : res.data[0].id.toString();
          
          const foundDefault = res.data.find(t => t.id === defaultId || t.name === defaultId || t.id.toString() === defaultId);
          if (foundDefault) {
            setSelectedTemplateId(foundDefault.id.toString());
          } else {
            setSelectedTemplateId(res.data[0].id.toString());
          }
        }
      }
    } catch (err: any) {
      console.error('Failed to load templates in editor:', err);
    }
  };

  useEffect(() => {
    loadAccounts();
    loadDrafts();
    loadTopics();
    loadTemplates();
  }, []);

  // -------------------------------------------------------------
  // SYNC COMMUNITIES
  // -------------------------------------------------------------
  const handleSyncCommunities = async () => {
    if (!selectedAccountId) return;
    setSyncingCommunities(true);
    const account = accounts.find(a => a.id === selectedAccountId);
    if (!account) return;

    addLog('info', `Syncing joined communities from blockchain for @${account.username}...`, 'Article Editor');
    try {
      const res = await axios.post(`/api/blurt-accounts/${selectedAccountId}/communities/refresh`);
      if (res.data.success) {
        addLog('success', `Reloaded ${res.data.count} subscribed groups for @${account.username}.`, 'Article Editor');
        await loadAccounts(true);
      }
    } catch (err: any) {
      addLog('error', `Community sync failed: ${err.message}`, 'Article Editor');
    } finally {
      setSyncingCommunities(false);
    }
  };

  const activeAccount = accounts.find(a => a.id === selectedAccountId);
  const communities = activeAccount?.communityCache || [];

  // -------------------------------------------------------------
  // SELECT DRAFT HANDLER
  // -------------------------------------------------------------
  const handleSelectDraft = (draftId: number) => {
    const draft = drafts.find(d => d.id === draftId);
    if (draft) {
      setActiveDraftId(draft.id);
      setTitle(draft.title);
      setContent(draft.body);
      setTags(draft.tags);
      setLastAutoSaveTime('');
      localStorage.setItem('active_preview_draft_id', draftId.toString());
    }
  };

  // -------------------------------------------------------------
  // DEBOUCED AUTO-SAVE & DIRECT PREVIEW BINDING
  // -------------------------------------------------------------
  const triggerAutoSave = (updatedTitle: string, updatedContent: string, updatedTags: string) => {
    if (!activeDraftId) return;

    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
    }

    setIsAutoSaving(true);
    autoSaveTimeoutRef.current = setTimeout(async () => {
      try {
        await axios.put(`/api/drafts/${activeDraftId}`, {
          title: updatedTitle,
          body: updatedContent,
          tags: updatedTags
        });
        
        // Quietly update drafts cache list
        const res = await axios.get('/api/drafts');
        if (Array.isArray(res.data)) {
          setDrafts(res.data);
        }
        
        setLastAutoSaveTime(new Date().toLocaleTimeString());
      } catch (err) {
        console.error('Failed to autosave draft:', err);
      } finally {
        setIsAutoSaving(false);
      }
    }, 1000); // 1-second debounce
  };

  // -------------------------------------------------------------
  // SAVE, CREATE, DUPLICATE, AND DELETE
  // -------------------------------------------------------------
  const handleManualSave = async () => {
    if (!activeDraftId) return;
    setIsAutoSaving(true);
    try {
      await axios.put(`/api/drafts/${activeDraftId}`, {
        title,
        body: content,
        tags
      });
      await loadDrafts(activeDraftId);
      addLog('success', `Draft saved successfully.`, 'Article Editor');
      setLastAutoSaveTime(new Date().toLocaleTimeString());
    } catch (err: any) {
      addLog('error', `Failed to manually save draft: ${err.message}`, 'Article Editor');
    } finally {
      setIsAutoSaving(false);
    }
  };

  const handleCreateNewDraft = async () => {
    try {
      const res = await axios.post('/api/drafts', {
        title: 'New Crypto Insights Article',
        subtitle: 'Cryptocurrency market updates and analysis',
        seoTitle: 'New Crypto Insights Article',
        coinName: 'BTC',
        currentPrice: '0',
        change24h: '0',
        volume24h: '0',
        body: '# Market Analysis Update\n\nEnter your markdown text here...',
        tags: 'crypto, blurt, photography',
        category: 'cryptocurrency',
        coverImageUrl: '',
        inlineImageUrls: []
      });
      if (res.data.success && res.data.id) {
        addLog('success', 'Created a new empty draft.', 'Article Editor');
        await loadDrafts(res.data.id);
      }
    } catch (err: any) {
      addLog('error', `Failed to create a new draft: ${err.message}`, 'Article Editor');
    }
  };

  const handleDuplicateDraft = async () => {
    if (!activeDraftId) return;
    try {
      const res = await axios.post(`/api/drafts/${activeDraftId}/duplicate`);
      if (res.data.success && res.data.id) {
        addLog('success', 'Draft duplicated.', 'Article Editor');
        await loadDrafts(res.data.id);
      }
    } catch (err: any) {
      addLog('error', `Failed to duplicate draft: ${err.message}`, 'Article Editor');
    }
  };

  const handleDeleteDraft = async () => {
    if (!activeDraftId) return;
    if (!confirm('Are you sure you want to permanently delete this draft from SQLite database?')) return;
    try {
      const res = await axios.delete(`/api/drafts/${activeDraftId}`);
      if (res.data.success) {
        addLog('warning', 'Draft permanently deleted.', 'Article Editor');
        await loadDrafts(null);
      }
    } catch (err: any) {
      addLog('error', `Failed to delete draft: ${err.message}`, 'Article Editor');
    }
  };

  // -------------------------------------------------------------
  // CURSOR TEXT INSERTION HELPER (Emojis, Image MD markup)
  // -------------------------------------------------------------
  const handleInsertText = (insertedText: string) => {
    const textarea = document.getElementById('editor-textarea') as HTMLTextAreaElement;
    if (textarea) {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const originalText = textarea.value;
      const before = originalText.substring(0, start);
      const after = originalText.substring(end, originalText.length);
      const newContent = before + insertedText + after;
      
      setContent(newContent);
      triggerAutoSave(title, newContent, tags);
      
      textarea.focus();
      setTimeout(() => {
        textarea.setSelectionRange(start + insertedText.length, start + insertedText.length);
      }, 0);
    } else {
      const newContent = content + insertedText;
      setContent(newContent);
      triggerAutoSave(title, newContent, tags);
    }
  };

  // -------------------------------------------------------------
  // EMOJI CLICKS
  // -------------------------------------------------------------
  const handleEmojiClick = (emoji: string) => {
    handleInsertText(emoji);
    setShowEmojiPicker(false);
  };

  // -------------------------------------------------------------
  // IMAGE FILE UPLOAD
  // -------------------------------------------------------------
  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadImageToServer(file);
  };

  const uploadImageToServer = async (file: File) => {
    setIsUploading(true);
    setUploadError('');
    setUploadSuccess(false);
    
    const formData = new FormData();
    formData.append('image', file);
    formData.append('folder', 'articles');

    addLog('info', `Uploading image file: ${file.name} (${(file.size / 1024).toFixed(1)} KB)...`, 'Article Editor');
    
    try {
      const res = await axios.post('/api/storage/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data.success && res.data.url) {
        setUploadSuccess(true);
        const imageUrl = res.data.url;
        
        // Save to temporary inline list
        setUploadedImages(prev => [imageUrl, ...prev]);
        
        // Insert Markdown string at current cursor position
        handleInsertText(`\n![${file.name.split('.')[0] || 'Image'}](${imageUrl})\n`);
        addLog('success', 'Uploaded and inserted image link at cursor position.', 'Article Editor');
        
        if (fileInputRef.current) fileInputRef.current.value = '';
        setTimeout(() => {
          setShowImageUpload(false);
          setUploadSuccess(false);
        }, 1000);
      }
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || err.message;
      setUploadError(errorMsg);
      addLog('error', `Image upload failed: ${errorMsg}`, 'Article Editor');
    } finally {
      setIsUploading(false);
    }
  };

  // -------------------------------------------------------------
  // DRAG & DROP FOR IMAGES
  // -------------------------------------------------------------
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      await uploadImageToServer(file);
    }
  };

  const handleTopicChange = (topicIdStr: string) => {
    const topicId = topicIdStr ? Number(topicIdStr) : null;
    setSelectedTopicId(topicId);
    if (topicId) {
      const topic = topics.find(t => t.id === topicId);
      if (topic) {
        const detectedSymbol = detectCoinFromText(topic.title || '');
        if (detectedSymbol) {
          setGenSymbol(detectedSymbol);
        }
      }
    }
  };

  const detectCoinFromText = (text: string): string | null => {
    const textUpper = text.toUpperCase();
    const knownCoins = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'ADA', 'TRX', 'AVAX', 'LINK'];
    for (const coin of knownCoins) {
      if (textUpper.includes(coin)) return coin;
    }
    if (textUpper.includes('BITCOIN')) return 'BTC';
    if (textUpper.includes('ETHEREUM')) return 'ETH';
    if (textUpper.includes('SOLANA')) return 'SOL';
    return null;
  };

  // -------------------------------------------------------------
  // AI GENERATOR PIPELINE
  // -------------------------------------------------------------
  const startAIGeneration = async () => {
    setIsGenerating(true);
    setGenProgress(5);
    setGenStepMessage('Initiating AI Article Generation...');
    setGenLogs(['[SYS] Initializing AI compilation model...', `[SYS] Targeting crypto symbol: ${genSymbol}`]);
    setElapsedTime(0);

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setElapsedTime(prev => prev + 1);
    }, 1000);

    let logPollCount = 0;
    const logInterval = setInterval(async () => {
      try {
        const res = await axios.get('/api/logs?limit=40');
        if (Array.isArray(res.data)) {
          const engineLogs = res.data
            .filter((l: any) => l.source === 'AI Engine' || l.source === 'Storage Manager' || l.source === 'Logger')
            .reverse()
            .map((l: any) => {
              let timeStr = '00:00:00';
              if (l.timestamp && typeof l.timestamp === 'string') {
                const parts = l.timestamp.split('T');
                if (parts.length > 1) {
                  timeStr = parts[1].split('.')[0];
                } else {
                  timeStr = l.timestamp;
                }
              }
              const levelStr = l.level ? l.level.toUpperCase() : 'INFO';
              return `[${timeStr}] [${levelStr}] ${l.message || ''}`;
            });
          
          setGenLogs(engineLogs);
          
          logPollCount++;
          if (logPollCount < 4) {
            setGenProgress(10 + logPollCount * 12);
            setGenStepMessage(logPollCount === 1 ? 'Fetching market prices...' : 'Loading blockchain metadata...');
          } else if (logPollCount < 10) {
            setGenProgress(50 + (logPollCount - 4) * 5);
            setGenStepMessage('Writing professional market analysis...');
          } else if (logPollCount < 14) {
            setGenProgress(80 + (logPollCount - 10) * 4);
            setGenStepMessage('Creating and uploading dynamic visual banner...');
          }
        }
      } catch (err) {
        console.error('Failed to poll logs:', err);
      }
    }, 1500);

    let liveData = prices ? prices[genSymbol] : null;
    
    // Check if live data is missing or older than 30 seconds, if so refresh it
    const isStale = !lastUpdated || (Date.now() - new Date(lastUpdated).getTime()) > 30000;
    if (!liveData || isStale) {
      addLog('info', `Local market metrics for ${genSymbol} are stale or missing. Fetching fresh real-time price feed...`, 'AI Engine');
      try {
        const freshPrices = await fetchMarketData(true);
        liveData = freshPrices[genSymbol];
      } catch (err) {
        console.error('Failed to sync live prices:', err);
      }
    }

    // If live data is still unavailable, cancel article generation instead of using old values
    if (!liveData || !liveData.price || liveData.price <= 0) {
      clearInterval(logInterval);
      if (timerRef.current) clearInterval(timerRef.current);
      const msg = `Market data is unavailable for ${genSymbol}. Cancelled article generation to avoid old/incorrect prices.`;
      addLog('error', msg, 'AI Engine');
      setGenStepMessage('Cancelled: Live market data unavailable.');
      setIsGenerating(false);
      alert(`AI Composer Cancelled: Live market data for ${genSymbol} is currently unavailable. Please check your exchange API credentials or try again.`);
      return;
    }

    let presetChartImageUrl: string | undefined = undefined;

    try {
      addLog('info', `Starting AI article composition for ${genSymbol} using live verified market object (Price: $${liveData.price})...`, 'AI Engine');
      const response = await axios.post('/api/ai/generate', {
        symbol: genSymbol,
        community: selectedCommunity,
        topicId: selectedTopicId || undefined,
        liveMarketData: liveData,
        templateId: selectedTemplateId,
        presetChartImageUrl
      });

      if (response.data.success && response.data.draft) {
        clearInterval(logInterval);
        if (timerRef.current) clearInterval(timerRef.current);
        
        setGenProgress(100);
        setGenStepMessage('Composition successful!');
        addLog('success', `AI article composed successfully for ${genSymbol}.`, 'Article Editor');

        setTimeout(async () => {
          setIsGenerating(false);
          await loadDrafts(response.data.draft.id);
        }, 1200);
      }
    } catch (error: any) {
      clearInterval(logInterval);
      if (timerRef.current) clearInterval(timerRef.current);
      
      const errorMsg = error.response?.data?.details || error.message;
      addLog('error', `Generation failed: ${errorMsg}`, 'AI Engine');
      setGenStepMessage(`Generation failed: ${errorMsg}`);
      setIsGenerating(false);
      alert(`AI Composer Error: ${errorMsg}`);
    }
  };

  useEffect(() => {
    if (logTerminalEndRef.current) {
      logTerminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [genLogs]);

  const handleApplyTemplate = (templateId: string) => {
    if (!activeDraftId) return;
    
    if (content && content.trim() !== '' && content !== '# Market Analysis Update\n\nEnter your markdown text here...') {
      const confirmMsg = isArabic 
        ? 'هل أنت متأكد أنك تريد تطبيق هذا القالب؟ سيؤدي ذلك إلى استبدال محتوى المقال الحالي.' 
        : 'Are you sure you want to apply this template? This will replace your current draft content.';
      if (!confirm(confirmMsg)) return;
    }
    
    const currentCoinData = prices[genSymbol] || {
      price: 62000,
      change24h: 3.5,
      volume24h: 28000000000,
      high24h: 62500,
      low24h: 60100,
      exchangeName: 'Binance'
    };

    const priceNum = Number(currentCoinData.price) || 62000;
    const changeNum = Number(currentCoinData.change24h) || 0;
    const coinName = availableCoins.find(c => c.symbol === genSymbol)?.name || 'Bitcoin';

    // Support and resistance levels
    const support1 = priceNum * 0.985;
    const support2 = priceNum * 0.965;
    const support3 = priceNum * 0.93;

    const resistance1 = priceNum * 1.025;
    const resistance2 = priceNum * 1.045;
    const resistance3 = priceNum * 1.08;

    let newTitle = '';
    let newBody = '';
    let newTags = '';

    const tObj = templates.find(t => t.id.toString() === templateId || t.name === templateId);

    if (templateId === 'user_editorial_en' || templateId === 'crypto' || (tObj && (tObj.name === 'user_editorial_en' || tObj.name === 'crypto'))) {
      newTitle = `${coinName} ${changeNum >= 0 ? 'Breaks Above' : 'Drops Below'} $${priceNum.toLocaleString(undefined, { maximumFractionDigits: 2 })} – Has the Bull Run Begun?`;
      newBody = `The cryptocurrency market witnessed strong momentum over the past few hours, with ${coinName} successfully ${changeNum >= 0 ? 'breaking above' : 'dropping below'} the $${priceNum.toLocaleString(undefined, { maximumFractionDigits: 2 })} level and reaching new price highs. This breakout comes amid improving market sentiment and easing economic concerns.

${coinName} has managed to hold firmly above the $${priceNum.toLocaleString(undefined, { maximumFractionDigits: 2 })} mark, a development widely viewed as a strong bullish signal for traders. Maintaining this level reflects renewed investor confidence following a period of market volatility.

### Key Factors Driving the Price

1. Easing Inflation Concerns

The Chair of the Federal Reserve announced that inflation risks have continued to decline, improving risk appetite across global financial markets.

2. U.S.–Iran Agreement

The announcement of a halt to reciprocal military strikes between the United States and Iran helped ease geopolitical tensions, providing additional support for risk assets, including cryptocurrencies.

3. Short Position Liquidations

The market recorded approximately $72.5 million in liquidations over the past 24 hours, with 69% of them being short positions. This wave of liquidations fueled the upward momentum as short sellers were forced to close their positions.

4. July Seasonality

Historically, July has been one of ${coinName}'s strongest-performing months, delivering an average gain of around 19% during previous post-bottom market cycles.

[inline_image_1]

### Outlook and Key Price Levels

**Support Levels**

- $${support1.toLocaleString(undefined, { maximumFractionDigits: 2 })} – Immediate support
- $${support2.toLocaleString(undefined, { maximumFractionDigits: 2 })} – Major psychological support
- $${support3.toLocaleString(undefined, { maximumFractionDigits: 2 })} – Strong long-term support

**Resistance Levels**

- $${resistance1.toLocaleString(undefined, { maximumFractionDigits: 2 })} – First upside target
- $${resistance2.toLocaleString(undefined, { maximumFractionDigits: 2 })} – Key trend reversal level
- $${resistance3.toLocaleString(undefined, { maximumFractionDigits: 2 })} – Primary bullish target

${coinName} is demonstrating notable strength after breaking above the $${priceNum.toLocaleString(undefined, { maximumFractionDigits: 2 })} resistance level, supported by several positive macroeconomic and market-specific factors. However, investors should closely monitor the $${support2.toLocaleString(undefined, { maximumFractionDigits: 2 })} level, as it remains a critical support zone. If ${coinName} continues to hold above this threshold, the market could soon see another attempt to test the $${resistance2.toLocaleString(undefined, { maximumFractionDigits: 2 })} resistance level.`;
      newTags = `${genSymbol.toLowerCase()}, crypto, market-analysis, trading`;
    } else if (templateId === 'user_editorial_ar' || (tObj && tObj.name === 'user_editorial_ar')) {
      newTitle = `${coinName} يتجاوز $${priceNum.toLocaleString(undefined, { maximumFractionDigits: 2 })} – هل بدأت الموجة الصعودية؟`;
      newBody = `شهد سوق العملات الرقمية زخمًا قويًا خلال الساعات القليلة الماضية، حيث نجح ${coinName} في الاختراق والاستقرار فوق مستوى $${priceNum.toLocaleString(undefined, { maximumFractionDigits: 2 })} محققًا قممًا سعرية جديدة. يأتي هذا الاختراق وسط تحسن في معنويات السوق وتراجع المخاوف الاقتصادية.

تمكنت عملة ${coinName} من الحفاظ بثبات على موقعها فوق مستوى $${priceNum.toLocaleString(undefined, { maximumFractionDigits: 2 })}، وهو تطور يُنظر إليه على نطاق واسع كإشارة صعودية قوية للمتداولين. ويعكس الحفاظ على هذا المستوى تجدد ثقة المستثمرين بعد فترة من تقلبات السوق.

### العوامل الرئيسية الدافعة للسعر

1. تراجع مخاوف التضخم

أعلن رئيس مجلس الاحتياطي الفيدرالي أن مخاطر التضخم مستمرة في الانخفاض، مما أدى إلى تحسن الرغبة في المخاطرة عبر الأسواق المالية العالمية.

2. الاتفاق الأمريكي الإيراني

ساعد الإعلان عن وقف الضربات العسكرية المتبادلة بين الولايات المتحدة وإيران في تخفيف التوترات الجيوسياسية، مما قدم دعمًا إضافيًا للأصول ذات المخاطر العالية، بما في ذلك العملات الرقمية.

3. تصفية المراكز القصيرة (Short Positions)

سجل السوق تصفية ما يقارب $72.5 مليون دولار من المراكز خلال الـ 24 ساعة الماضية، حيث كانت 69% منها مراكز بيع على المكشوف. وقد غذت موجة التصفيات هذه الزخم الصعودي حيث أُجبر البائعون على إغلاق مراكزهم.

4. موسمية شهر يوليو

تاريخيًا، كان شهر يوليو أحد أقوى الأشهر أداءً لـ ${coinName}، حيث حقق متوسط مكاسب يقارب 19% خلال دورات السوق السابقة بعد الوصول للقاع.

[inline_image_1]

### الآفاق والمستويات السعرية الرئيسية

**مستويات الدعم**

- $${support1.toLocaleString(undefined, { maximumFractionDigits: 2 })} – الدعم الفوري
- $${support2.toLocaleString(undefined, { maximumFractionDigits: 2 })} – الدعم النفسي الرئيسي
- $${support3.toLocaleString(undefined, { maximumFractionDigits: 2 })} – دعم قوي على المدى الطويل

**مستويات المقاومة**

- $${resistance1.toLocaleString(undefined, { maximumFractionDigits: 2 })} – الهدف الصعودي الأول
- $${resistance2.toLocaleString(undefined, { maximumFractionDigits: 2 })} – مستوى انعكاس الاتجاه الرئيسي
- $${resistance3.toLocaleString(undefined, { maximumFractionDigits: 2 })} – الهدف الصعودي الأساسي

يُظهر ${coinName} قوة ملحوظة بعد اختراق مستوى المقاومة $${priceNum.toLocaleString(undefined, { maximumFractionDigits: 2 })}، مدعومًا بالعديد من العوامل الاقتصادية الكلية والخاصة بالسوق. ومع ذلك، يجب على المستثمرين مراقبة مستوى $${support2.toLocaleString(undefined, { maximumFractionDigits: 2 })} عن كثب، حيث لا يزال يمثل منطقة دعم حرجة. وإذا استمر ${coinName} في الصمود فوق هذا الحاجز، فقد يشهد السوق قريبًا محاولة أخرى لاختبار مستوى المقاومة $${resistance2.toLocaleString(undefined, { maximumFractionDigits: 2 })}.`;
      newTags = `${genSymbol.toLowerCase()}, عملات-رقمية, تحليل-السوق, تداول`;
    } else if (templateId === 'technical_brief_en' || (tObj && tObj.name === 'technical_brief_en')) {
      newTitle = `${coinName} Technical Report: Key Levels to Watch as RSI Nears Crucial Zone`;
      newBody = `### Technical Overview

The price action of ${coinName} remains highly focused around the 20-day Simple Moving Average (SMA 20). As momentum indicators shift, we analyze the critical boundaries and momentum indicators.

[inline_image_1]

### Calculated Indicator Metrics
- **Current Price**: $${priceNum.toLocaleString(undefined, { maximumFractionDigits: 2 })}
- **24-Hour Trading Volume**: $${(currentCoinData.volume24h || 120000000).toLocaleString(undefined, { maximumFractionDigits: 0 })}
- **14-Day RSI**: 54.5 (Neutral-Bullish)

### Key Support and Resistance Zones

**Primary Supports**
- S1: $${support1.toLocaleString(undefined, { maximumFractionDigits: 2 })} (Immediate horizontal support)
- S2: $${support2.toLocaleString(undefined, { maximumFractionDigits: 2 })} (Major demand block)

**Primary Resistances**
- R1: $${resistance1.toLocaleString(undefined, { maximumFractionDigits: 2 })} (Immediate psychological ceiling)
- R2: $${resistance2.toLocaleString(undefined, { maximumFractionDigits: 2 })} (Key structural pivot)

### Trading Outlook
If ${coinName} secures a daily close above R1, momentum is expected to accelerate towards R2. Conversely, a breakdown below S1 could prompt a deeper retest of the S2 demand block.`;
      newTags = `${genSymbol.toLowerCase()}, technical-analysis, charts, trading`;
    } else if (templateId === 'technical_brief_ar' || (tObj && tObj.name === 'technical_brief_ar')) {
      newTitle = `التقرير الفني لعملة ${coinName}: مستويات هامة للمراقبة مع اقتراب مؤشر القوة النسبية من منطقة حرجة`;
      newBody = `### نظرة عامة فنية

تظل حركة سعر عملة ${coinName} مركزة للغاية حول المتوسط المتحرك البسيط لـ 20 يومًا (SMA 20). ومع تغير مؤشرات الزخم، نقوم بتحليل الحدود الحاسمة ومؤشرات الاتجاه.

[inline_image_1]

### مؤشرات القياس المحسوبة
- **السعر الحالي**: $${priceNum.toLocaleString(undefined, { maximumFractionDigits: 2 })}
- **حجم التداول خلال 24 ساعة**: $${(currentCoinData.volume24h || 120000000).toLocaleString(undefined, { maximumFractionDigits: 0 })}
- **مؤشر القوة النسبية (RSI 14)**: 54.5 (محايد صعودي)

### مناطق الدعم والمقاومة الرئيسية

**الدعوم الأساسية**
- S1: $${support1.toLocaleString(undefined, { maximumFractionDigits: 2 })} (الدعم الأفقي الفوري)
- S2: $${support2.toLocaleString(undefined, { maximumFractionDigits: 2 })} (منطقة الطلب الرئيسية)

**المقاومات الأساسية**
- R1: $${resistance1.toLocaleString(undefined, { maximumFractionDigits: 2 })} (سقف نفسي فوري)
- R2: $${resistance2.toLocaleString(undefined, { maximumFractionDigits: 2 })} (محور هيكلي رئيسي)

### نظرة التداول المستقبلية
إذا نجح ${coinName} في تحقيق إغلاق يومي فوق R1، فمن المتوقع أن يتسارع الزخم نحو R2. على العكس من ذلك، فإن الكسر تحت S1 قد يؤدي إلى إعادة اختبار أعمق لمنطقة طلب S2.`;
      newTags = `${genSymbol.toLowerCase()}, تحليل-فني, شارتات, تداول`;
    } else if (tObj) {
      // Dynamic fallback for custom database templates!
      const isAr = tObj.language === 'ar';
      if (isAr) {
        newTitle = `${tObj.name} - ${coinName}`;
        newTags = `${genSymbol.toLowerCase()}, عملات-رقمية, قالب-مخصص`;
      } else {
        newTitle = `${tObj.name} - ${coinName}`;
        newTags = `${genSymbol.toLowerCase()}, crypto, custom-template`;
      }
      
      // Perform dynamic placeholder substitution
      newBody = tObj.structure_instructions
        .replace(/<CoinName>/g, coinName)
        .replace(/<Price>/g, priceNum.toLocaleString(undefined, { maximumFractionDigits: 2 }))
        .replace(/<Volume>/g, (currentCoinData.volume24h || 120000000).toLocaleString(undefined, { maximumFractionDigits: 0 }))
        .replace(/<RSI>/g, '54.5')
        .replace(/<Support Level 1>/g, support1.toLocaleString(undefined, { maximumFractionDigits: 2 }))
        .replace(/<Support Level 2>/g, support2.toLocaleString(undefined, { maximumFractionDigits: 2 }))
        .replace(/<Support Level 2 - a bit lower>/g, support3.toLocaleString(undefined, { maximumFractionDigits: 2 }))
        .replace(/<Resistance Level 1>/g, resistance1.toLocaleString(undefined, { maximumFractionDigits: 2 }))
        .replace(/<Resistance Level 2>/g, resistance2.toLocaleString(undefined, { maximumFractionDigits: 2 }))
        .replace(/<Resistance Level 2 \+ a bit higher>/g, resistance3.toLocaleString(undefined, { maximumFractionDigits: 2 }))
        // Support some secondary potential placeholders as well
        .replace(/<Support Level 3>/g, support3.toLocaleString(undefined, { maximumFractionDigits: 2 }))
        .replace(/<Resistance Level 3>/g, resistance3.toLocaleString(undefined, { maximumFractionDigits: 2 }));
    } else {
      return;
    }

    setTitle(newTitle);
    setContent(newBody);
    setTags(newTags);

    if (tObj) {
      if (tObj.style_image) {
        setEditorStyleImage(tObj.style_image);
      } else {
        setEditorStyleImage(null);
      }
      if (tObj.style_description) {
        setEditorStyleDescription(tObj.style_description);
      } else {
        setEditorStyleDescription(null);
      }
      if (tObj.inline_style_image) {
        setEditorInlineStyleImage(tObj.inline_style_image);
      } else {
        setEditorInlineStyleImage(null);
      }
      if (tObj.inline_style_description) {
        setEditorInlineStyleDescription(tObj.inline_style_description);
      } else {
        setEditorInlineStyleDescription(null);
      }
    } else {
      setEditorStyleImage(null);
      setEditorStyleDescription(null);
      setEditorInlineStyleImage(null);
      setEditorInlineStyleDescription(null);
    }

    triggerAutoSave(newTitle, newBody, newTags);
    addLog('success', `Applied template style: ${tObj ? tObj.name : templateId}`, 'Article Editor');
  };

  // -------------------------------------------------------------
  // STYLE REFERENCE & PLACEHOLDER IMAGE GENERATION FLOW HANDLERS
  // -------------------------------------------------------------
  const handleEditorStyleImageUpload = async (e: React.ChangeEvent<HTMLInputElement> | React.DragEvent<HTMLDivElement>) => {
    let file: File | null = null;
    if ('dataTransfer' in e) {
      e.preventDefault();
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        file = e.dataTransfer.files[0];
      }
    } else {
      if (e.target.files && e.target.files.length > 0) {
        file = e.target.files[0];
      }
    }

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert(isArabic ? 'يرجى تحميل ملف صورة صالح!' : 'Please upload a valid image file!');
      return;
    }

    setAnalyzingEditorStyle(true);
    addLog('info', 'Uploading and analyzing custom style reference image...', 'Article Editor');

    const formData = new FormData();
    formData.append('image', file);

    try {
      const response = await axios.post('/api/templates/analyze-style', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      if (response.data.success) {
        setEditorStyleImage(response.data.style_image);
        setEditorStyleDescription(response.data.style_description);
        addLog('success', 'Successfully extracted style details from uploaded base image.', 'Article Editor');
      }
    } catch (err: any) {
      console.error(err);
      alert(isArabic ? 'فشل تحليل نمط الصورة' : 'Failed to analyze style reference image.');
      addLog('error', `Style reference analysis failed: ${err.message}`, 'Article Editor');
    } finally {
      setAnalyzingEditorStyle(false);
    }
  };

  const handleEditorInlineStyleImageUpload = async (e: React.ChangeEvent<HTMLInputElement> | React.DragEvent<HTMLDivElement>) => {
    let file: File | null = null;
    if ('dataTransfer' in e) {
      e.preventDefault();
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        file = e.dataTransfer.files[0];
      }
    } else {
      if (e.target.files && e.target.files.length > 0) {
        file = e.target.files[0];
      }
    }

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert(isArabic ? 'يرجى تحميل ملف صورة صالح!' : 'Please upload a valid image file!');
      return;
    }

    setAnalyzingEditorInlineStyle(true);
    addLog('info', 'Uploading and analyzing custom inline style reference image...', 'Article Editor');

    const formData = new FormData();
    formData.append('image', file);

    try {
      const response = await axios.post('/api/templates/analyze-style', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      if (response.data.success) {
        setEditorInlineStyleImage(response.data.style_image);
        setEditorInlineStyleDescription(response.data.style_description);
        addLog('success', 'Successfully extracted inline style details from uploaded base image.', 'Article Editor');
      }
    } catch (err: any) {
      console.error(err);
      alert(isArabic ? 'فشل تحليل نمط الصورة المضمنة' : 'Failed to analyze inline style reference image.');
      addLog('error', `Inline style reference analysis failed: ${err.message}`, 'Article Editor');
    } finally {
      setAnalyzingEditorInlineStyle(false);
    }
  };

  const handleGeneratePlaceholderImage = async (placeholder: string) => {
    const isCover = placeholder.toLowerCase().includes('cover');
    let styleToUse = '';

    if (isCover) {
      if (editorStyleDescription && editorStyleDescription.trim()) {
        styleToUse = editorStyleDescription;
      } else {
        alert(isArabic ? 'يرجى رفع أو وصف نمط غلاف الصورة أولاً!' : 'Please upload or describe the cover style first!');
        return;
      }
    } else {
      if (editorInlineStyleDescription && editorInlineStyleDescription.trim()) {
        styleToUse = editorInlineStyleDescription;
      } else if (editorStyleDescription && editorStyleDescription.trim()) {
        styleToUse = editorStyleDescription; // smart fallback to cover style
      } else {
        alert(isArabic ? 'يرجى رفع أو وصف نمط الصور المضمنة أولاً!' : 'Please upload or describe the inline images style first!');
        return;
      }
    }

    const subjectPrompt = placeholderPrompts[placeholder]?.trim();
    if (!subjectPrompt) {
      alert(isArabic ? 'يرجى كتابة موضوع الصورة المراد توليدها!' : 'Please enter a subject prompt describing what to render in this image!');
      return;
    }

    setGeneratingPlaceholder(placeholder);
    addLog('info', `Triggering styled generation for placeholder ${placeholder}...`, 'Article Editor');

    // Get active topic title
    const activeTopic = topics.find(t => t.id === selectedTopicId);
    const topicTitle = activeTopic ? activeTopic.title : 'Market Technical Analysis';
    const aspectRatio = isCover ? '4:3' : '1:1';

    try {
      const response = await axios.post('/api/templates/generate-styled-image', {
        style_description: styleToUse,
        subject_prompt: subjectPrompt,
        symbol: genSymbol,
        topic_title: topicTitle,
        aspect_ratio: aspectRatio
      });

      if (response.data.success && response.data.imageUrl) {
        const generatedUrl = response.data.imageUrl;
        addLog('success', `Styled image generated successfully for ${placeholder}! URL: ${generatedUrl}`, 'Article Editor');

        // Replace placeholder inside content
        const markdownReplacement = `![${placeholder.replace(/[\[\]]/g, '')}](${generatedUrl})`;
        const updatedContent = content.replace(placeholder, markdownReplacement);
        
        setContent(updatedContent);
        triggerAutoSave(title, updatedContent, tags);

        // Add to uploaded images cache so they can re-insert if needed
        setUploadedImages(prev => [generatedUrl, ...prev]);

        alert(isArabic 
          ? `تم توليد الصورة واستبدال ${placeholder} بنجاح!` 
          : `Successfully generated styled image and replaced ${placeholder}!`);
      }
    } catch (err: any) {
      console.error(err);
      const errorMsg = err.response?.data?.error || err.message;
      alert(isArabic ? `فشل توليد الصورة: ${errorMsg}` : `Failed to generate image: ${errorMsg}`);
      addLog('error', `Placeholder image generation failed: ${errorMsg}`, 'Article Editor');
    } finally {
      setGeneratingPlaceholder(null);
    }
  };

  // Calculations
  const getWordCount = () => {
    if (!content) return 0;
    return content.trim().split(/\s+/).filter(Boolean).length;
  };

  const getCharCount = () => {
    return content ? content.length : 0;
  };

  const getReadingTime = () => {
    const words = getWordCount();
    return Math.max(1, Math.ceil(words / 220));
  };

  const detectedPlaceholders = React.useMemo(() => {
    if (!content) return [];
    const regex = /\[([^\]]*?image[^\]]*?)\]/gi;
    const matches = content.match(regex);
    if (!matches) return [];
    return Array.from(new Set(matches));
  }, [content]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      {/* -------------------------------------------------------------
          AI GENERATION PANEL MODAL
          ------------------------------------------------------------- */}
      <AnimatePresence>
        {isGenerating && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-2xl space-y-6 text-white overflow-hidden"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-indigo-400 animate-pulse" />
                    AI Article Composer Active
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">Generating deep-analysis market reports & visuals asynchronously...</p>
                </div>
                <div className="bg-slate-950 px-3 py-1 border border-slate-800 rounded-lg text-xs font-mono text-indigo-400">
                  {elapsedTime}s elapsed
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-slate-350">{genStepMessage}</span>
                  <span className="text-indigo-400">{genProgress}%</span>
                </div>
                <div className="h-2 bg-slate-950 rounded-full overflow-hidden p-0.5 border border-slate-800">
                  <motion.div
                    className="h-full bg-indigo-500 rounded-full"
                    initial={{ width: '0%' }}
                    animate={{ width: `${genProgress}%` }}
                    transition={{ duration: 0.3 }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Terminal className="h-3.5 w-3.5" /> Pipeline Stream Log
                </div>
                <div className="h-44 bg-slate-950 border border-slate-850 rounded-lg p-3 font-mono text-[10px] text-slate-300 overflow-y-auto space-y-1.5 scrollbar-thin">
                  {genLogs.length === 0 ? (
                    <div className="text-slate-600 italic">Connecting to active compiler...</div>
                  ) : (
                    genLogs.map((log, idx) => {
                      let color = 'text-slate-300';
                      if (log.includes('ERROR')) color = 'text-rose-400';
                      if (log.includes('SUCCESS') || log.includes('Successfully')) color = 'text-emerald-400';
                      if (log.includes('WARN')) color = 'text-amber-400';
                      return (
                        <div key={idx} className={color}>
                          {log}
                        </div>
                      );
                    })
                  )}
                  <div ref={logTerminalEndRef} />
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* -------------------------------------------------------------
          HEADER & ACTIONS
          ------------------------------------------------------------- */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">{t('article_composer_title')}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t('article_composer_subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Draft Actions Dropdown */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-1 rounded-lg">
            <select
              value={activeDraftId || ''}
              onChange={(e) => handleSelectDraft(Number(e.target.value))}
              className="text-xs bg-transparent text-slate-800 dark:text-slate-200 font-bold focus:outline-none px-2 py-1 max-w-[200px]"
            >
              {drafts.length === 0 ? (
                <option value="">No Drafts Available</option>
              ) : (
                drafts.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.title || 'Untitled Draft'}
                  </option>
                ))
              )}
            </select>
            <button
              onClick={handleCreateNewDraft}
              title="Create New Empty Draft"
              className="p-1 text-slate-500 hover:text-indigo-500 dark:text-slate-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              onClick={handleDuplicateDraft}
              disabled={!activeDraftId}
              title="Duplicate Selected Draft"
              className="p-1 text-slate-500 hover:text-indigo-500 dark:text-slate-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer disabled:opacity-40"
            >
              <Copy className="h-4 w-4" />
            </button>
            <button
              onClick={handleDeleteDraft}
              disabled={!activeDraftId}
              title="Delete Draft Permanently"
              className="p-1 text-slate-500 hover:text-rose-500 dark:text-slate-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          {isAutoSaving && (
            <span className="text-xs text-indigo-500 flex items-center gap-1 font-bold animate-pulse">
              <Loader2 className="h-3 w-3 animate-spin" /> Saving...
            </span>
          )}
          {lastAutoSaveTime && !isAutoSaving && (
            <span className="text-[10px] text-slate-400 font-medium bg-slate-100 dark:bg-slate-950 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-850">
              Saved {lastAutoSaveTime}
            </span>
          )}
          
          <button
            onClick={handleManualSave}
            disabled={!activeDraftId}
            className="inline-flex items-center gap-1 bg-white hover:bg-slate-50 dark:bg-slate-950 dark:hover:bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> Save
          </button>
          
          <button
            onClick={() => {
              if (activeDraftId) {
                localStorage.setItem('active_preview_draft_id', activeDraftId.toString());
                setActivePage('preview');
              }
            }}
            disabled={!activeDraftId}
            className="inline-flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 text-xs font-bold rounded-lg shadow-md cursor-pointer disabled:opacity-50"
          >
            Preview & Publish <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* -------------------------------------------------------------
          DRAFT CONTEXT CONTROLLER (Publisher & Subscribed Communities)
          ------------------------------------------------------------- */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm items-center">
        {/* Profile */}
        <div className="md:col-span-5 space-y-1">
          <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping"></span>
            Target Publisher Account
          </label>
          {loadingAccounts ? (
            <div className="text-xs text-slate-400 animate-pulse flex items-center gap-1.5 py-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" /> Resolving active publisher profile...
            </div>
          ) : accounts.length === 0 ? (
            <div className="text-xs text-rose-500 font-semibold p-2 bg-rose-50/50 dark:bg-rose-950/10 border border-rose-100 dark:border-rose-950 rounded-lg">
              No active profiles found. Configure your Blurt keys in accounts tab first.
            </div>
          ) : (
            <div className="relative">
              <select
                value={selectedAccountId || ''}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setSelectedAccountId(id);
                  const acc = accounts.find(a => a.id === id);
                  if (acc && acc.communityCache && acc.communityCache.length > 0) {
                    setSelectedCommunity(acc.communityCache[0].name);
                  }
                }}
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {accounts.map(acc => (
                  <option key={acc.id} value={acc.id}>
                    @{acc.username} {acc.displayName ? `(${acc.displayName})` : ''} {acc.isDefault ? '[Default]' : ''}
                  </option>
                ))}
              </select>
              <div className="absolute left-3 top-2.5 text-indigo-500">
                <Globe className="h-4 w-4" />
              </div>
            </div>
          )}
        </div>

        {/* Community List Dropdown */}
        <div className="md:col-span-5 space-y-1">
          <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex justify-between">
            <span>Blockchain Joined Group / Community</span>
            {activeAccount && communities.length > 0 && (
              <span className="text-indigo-500 font-bold bg-indigo-50 dark:bg-indigo-950/20 px-1.5 py-0.5 rounded text-[9px]">
                {communities.length} Subscribed
              </span>
            )}
          </label>
          {!selectedAccountId ? (
            <select disabled className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-400 cursor-not-allowed">
              <option>Please choose active profile first</option>
            </select>
          ) : communities.length === 0 ? (
            <div className="text-xs text-amber-500 font-medium px-3 py-2 bg-amber-50/40 dark:bg-amber-950/10 rounded-lg border border-amber-200 dark:border-amber-950 flex justify-between items-center">
              <span>No cached communities</span>
              <button 
                onClick={handleSyncCommunities}
                className="text-[9px] font-bold bg-amber-500 hover:bg-amber-600 text-white px-2 py-0.5 rounded transition-colors cursor-pointer"
              >
                Sync Cache
              </button>
            </div>
          ) : (
            <select
              value={selectedCommunity}
              onChange={(e) => setSelectedCommunity(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {communities.map((comm: any) => (
                <option key={comm.name} value={comm.name}>
                  {comm.title} ({comm.name})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Sync Button */}
        <div className="md:col-span-2 pt-4 flex justify-end">
          <button
            onClick={handleSyncCommunities}
            disabled={syncingCommunities || !selectedAccountId}
            className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-bold border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950 rounded-lg text-slate-650 dark:text-slate-350 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingCommunities ? 'animate-spin' : ''}`} />
            <span>Sync Group</span>
          </button>
        </div>
      </div>

      {/* -------------------------------------------------------------
          AI COMPOSER COMPONENT BAR
          ------------------------------------------------------------- */}
      <div className="bg-gradient-to-r from-indigo-500/10 via-indigo-600/5 to-transparent border border-indigo-500/20 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-xs font-extrabold text-slate-900 dark:text-slate-50 flex items-center gap-1.5 uppercase tracking-wider">
            <Sparkles className="h-4 w-4 text-indigo-500" /> AI Content Generator
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Generate structured cryptocurrency market analyses incorporating dynamic price trends instantly.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Current Topic Selection (Replaces Asset Symbol) */}
          <div className="flex items-center gap-1 bg-white dark:bg-slate-950 p-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] font-bold text-slate-400 px-1.5">
              {isArabic ? 'الموضوع الحالي:' : 'Current Topic:'}
            </span>
            <select
              value={selectedTopicId || ''}
              onChange={(e) => handleTopicChange(e.target.value)}
              className="text-xs bg-transparent text-slate-800 dark:text-slate-200 font-bold focus:outline-none pr-2 max-w-[280px] md:max-w-[400px] truncate"
            >
              <option value="">{isArabic ? '-- اختر موضوع التحرير --' : '-- Select Editorial Topic --'}</option>
              {topics.map(topic => (
                <option key={topic.id} value={topic.id}>
                  [{topic.category}] {topic.title}
                </option>
              ))}
            </select>
          </div>

          {/* Template Style Selection */}
          <div className="flex items-center gap-1 bg-white dark:bg-slate-950 p-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] font-bold text-slate-400 px-1.5">
              {isArabic ? 'نمط المقال:' : 'Template Style:'}
            </span>
            <select
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              className="text-xs bg-transparent text-slate-800 dark:text-slate-200 font-bold focus:outline-none pr-2 max-w-[220px] truncate"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id.toString()}>
                  {t.name} ({t.language.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          {/* Asset Symbol is now automatically detected/derived from the selected topic */}
          {genSymbol && (
            <div className="flex items-center gap-1 bg-indigo-50/80 dark:bg-indigo-950/30 px-2.5 py-1.5 rounded-lg border border-indigo-100 dark:border-indigo-900/50 text-indigo-600 dark:text-indigo-400 font-bold text-[10px] uppercase">
              <span>{isArabic ? 'العملة المكتشفة:' : 'Detected Coin:'} {genSymbol}</span>
            </div>
          )}

          <button
            onClick={startAIGeneration}
            disabled={isGenerating || !selectedTopicId}
            className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 text-xs font-bold rounded-lg shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5 fill-white" /> Compile Article
          </button>
        </div>
      </div>

      {/* -------------------------------------------------------------
          PRIMARY COMPOSER EDITING VIEW (Full-width text workspace)
          ------------------------------------------------------------- */}
      {activeDraftId ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
          
          {/* Article Title */}
          <div className="space-y-1">
            <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">Article Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                triggerAutoSave(e.target.value, content, tags);
              }}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white font-bold placeholder:font-normal focus:outline-none focus:ring-1 focus:ring-indigo-500"
              placeholder="Enter your article title here..."
            />
          </div>

          {/* Template Selection Feature */}
          <div className="bg-slate-50 dark:bg-slate-950 border border-slate-250/60 dark:border-slate-850 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-450 dark:text-slate-500 flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-indigo-500" />
                {isArabic ? 'تطبيق قالب مستند فوري' : 'Apply Quick Document Template'}
              </span>
              <span className="text-[9px] font-semibold text-slate-400 bg-slate-250/50 dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800">
                {isArabic ? `العملة النشطة: ${genSymbol}` : `Active Coin: ${genSymbol}`}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
              {templates.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => handleApplyTemplate(t.id.toString())}
                  className="group flex flex-col items-start p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 hover:ring-1 hover:ring-indigo-500 rounded-xl text-left transition-all cursor-pointer shadow-sm"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-indigo-500">
                    <span className={`h-2 w-2 rounded-full ${t.isSystem ? 'bg-indigo-500' : 'bg-purple-500'}`}></span>
                    {t.name}
                  </div>
                  <p className="text-[10px] text-slate-450 dark:text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
                    {t.description || (isArabic ? 'اضغط لتطبيق هيكل القالب المخصص هذا.' : 'Click to apply this custom template layout.')}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* AI Styled Image Placeholder Assistant */}
          {detectedPlaceholders.length > 0 && (
            <div className="bg-gradient-to-r from-indigo-50/40 via-purple-50/10 to-transparent dark:from-slate-950 dark:via-slate-950 dark:to-transparent border border-indigo-150 dark:border-slate-800 rounded-xl p-4.5 space-y-4 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-850 pb-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-500 animate-pulse" />
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    {isArabic ? 'مساعد الصور الذكي المنسق بالنمط المرجعي' : 'AI Styled Image Placeholder Assistant'}
                  </span>
                </div>
                <span className="text-[10px] font-extrabold text-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/40 px-2 py-0.5 rounded-full border border-indigo-100/50 dark:border-indigo-900/40">
                  {isArabic ? `${detectedPlaceholders.length} نائبة صورة مكتشفة` : `${detectedPlaceholders.length} Placeholders Detected`}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Reference Style Column */}
                <div className="space-y-4">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                    {isArabic ? '1. حدد أو ارفع الأنماط المرجعية الفنية:' : '1. Reference Art Styles (Source Styles):'}
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Cover Style Sub-Card */}
                    <div className="space-y-1.5 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/20 dark:bg-slate-900/10">
                      <div className="flex items-center gap-1">
                        <Sparkles className="h-3 w-3 text-indigo-500" />
                        <span className="text-[9px] font-extrabold text-slate-500 uppercase tracking-wider">
                          {isArabic ? 'نمط غلاف المقال:' : 'Cover Image Style:'}
                        </span>
                      </div>

                      {analyzingEditorStyle ? (
                        <div className="h-[100px] border border-dashed border-indigo-200 dark:border-indigo-900 rounded-lg bg-indigo-50/10 dark:bg-indigo-950/5 flex flex-col items-center justify-center gap-1.5">
                          <Loader2 className="h-4 w-4 text-indigo-500 animate-spin" />
                          <span className="text-[9px] font-bold text-indigo-500 animate-pulse">
                            {isArabic ? 'جاري التحليل...' : 'Analyzing cover...'}
                          </span>
                        </div>
                      ) : editorStyleImage ? (
                        <div className="space-y-1.5">
                          <div className="relative aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-850 bg-slate-100 dark:bg-slate-900 shadow-xs">
                            <img 
                              src={editorStyleImage} 
                              alt="Cover style reference" 
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setEditorStyleImage(null);
                                setEditorStyleDescription(null);
                              }}
                              className="absolute top-1 right-1 p-0.5 bg-rose-500 hover:bg-rose-600 text-white rounded-full shadow-md cursor-pointer hover:scale-105 transition-all"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                          <textarea
                            value={editorStyleDescription || ''}
                            onChange={(e) => setEditorStyleDescription(e.target.value)}
                            rows={2}
                            className="w-full p-1.5 text-[9px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md outline-none text-slate-700 dark:text-slate-300 focus:border-indigo-500 transition-colors resize-none leading-relaxed italic"
                            placeholder="Cover style instructions..."
                          />
                        </div>
                      ) : (
                        <div className="relative border border-dashed border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-900 rounded-lg p-4 bg-white dark:bg-slate-950 text-center cursor-pointer transition-all group min-h-[100px] flex flex-col items-center justify-center">
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleEditorStyleImageUpload}
                            className="absolute inset-0 opacity-0 cursor-pointer z-10"
                          />
                          <UploadCloud className="h-4 w-4 text-indigo-500 mb-1 group-hover:scale-110 transition-transform" />
                          <p className="text-[9px] font-bold text-slate-700 dark:text-slate-300">
                            {isArabic ? 'انقر لرفع نمط الغلاف' : 'Click to upload cover style'}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Inline Style Sub-Card */}
                    <div className="space-y-1.5 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/20 dark:bg-slate-900/10">
                      <div className="flex items-center gap-1">
                        <ImageIcon className="h-3 w-3 text-emerald-500" />
                        <span className="text-[9px] font-extrabold text-slate-500 uppercase tracking-wider">
                          {isArabic ? 'نمط الصور المضمنة:' : 'Inline Images Style:'}
                        </span>
                      </div>

                      {analyzingEditorInlineStyle ? (
                        <div className="h-[100px] border border-dashed border-emerald-200 dark:border-emerald-900 rounded-lg bg-emerald-50/10 dark:bg-emerald-950/5 flex flex-col items-center justify-center gap-1.5">
                          <Loader2 className="h-4 w-4 text-emerald-500 animate-spin" />
                          <span className="text-[9px] font-bold text-emerald-500 animate-pulse">
                            {isArabic ? 'جاري التحليل...' : 'Analyzing inline...'}
                          </span>
                        </div>
                      ) : editorInlineStyleImage ? (
                        <div className="space-y-1.5">
                          <div className="relative aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-850 bg-slate-100 dark:bg-slate-900 shadow-xs">
                            <img 
                              src={editorInlineStyleImage} 
                              alt="Inline style reference" 
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setEditorInlineStyleImage(null);
                                setEditorInlineStyleDescription(null);
                              }}
                              className="absolute top-1 right-1 p-0.5 bg-rose-500 hover:bg-rose-600 text-white rounded-full shadow-md cursor-pointer hover:scale-105 transition-all"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                          <textarea
                            value={editorInlineStyleDescription || ''}
                            onChange={(e) => setEditorInlineStyleDescription(e.target.value)}
                            rows={2}
                            className="w-full p-1.5 text-[9px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md outline-none text-slate-700 dark:text-slate-300 focus:border-emerald-500 transition-colors resize-none leading-relaxed italic"
                            placeholder="Inline style instructions..."
                          />
                        </div>
                      ) : (
                        <div className="relative border border-dashed border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-900 rounded-lg p-4 bg-white dark:bg-slate-950 text-center cursor-pointer transition-all group min-h-[100px] flex flex-col items-center justify-center">
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleEditorInlineStyleImageUpload}
                            className="absolute inset-0 opacity-0 cursor-pointer z-10"
                          />
                          <UploadCloud className="h-4 w-4 text-emerald-500 mb-1 group-hover:scale-110 transition-transform" />
                          <p className="text-[9px] font-bold text-slate-700 dark:text-slate-300">
                            {isArabic ? 'انقر لرفع نمط الصور المضمنة' : 'Click to upload inline style'}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Placeholders Column */}
                <div className="space-y-2.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                    {isArabic ? '2. قم بتوليد واستبدال الصور للمواقع المحددة:' : '2. Describe scene subject matter & generate styled images:'}
                  </span>

                  <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1 scrollbar-thin">
                    {detectedPlaceholders.map((ph) => {
                      const isGeneratingThis = generatingPlaceholder === ph;
                      return (
                        <div key={ph} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl">
                          <div className="flex items-center gap-1.5 px-2 py-1 bg-indigo-50/50 dark:bg-indigo-950/40 border border-indigo-100/30 dark:border-indigo-900/30 rounded-lg shrink-0">
                            <ImageIcon className="h-3.5 w-3.5 text-indigo-500" />
                            <span className="font-mono text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400">{ph}</span>
                          </div>

                          <div className="flex-1 relative">
                            <input
                              type="text"
                              value={placeholderPrompts[ph] || ''}
                              onChange={(e) => setPlaceholderPrompts(prev => ({ ...prev, [ph]: e.target.value }))}
                              className="w-full pl-2.5 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500 transition-colors"
                              placeholder={isArabic ? 'موضوع المشهد (مثال: شمعة خضراء صاعدة)...' : 'Scene subject matter (e.g. green bullish candle with neon glow)...'}
                            />
                            {placeholderPrompts[ph] && (
                              <button
                                type="button"
                                onClick={() => setPlaceholderPrompts(prev => ({ ...prev, [ph]: '' }))}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={!!generatingPlaceholder || !(ph.toLowerCase().includes('cover') ? !!editorStyleDescription : (!!editorInlineStyleDescription || !!editorStyleDescription)) || !placeholderPrompts[ph]}
                            onClick={() => handleGeneratePlaceholderImage(ph)}
                            className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-bold text-[10px] px-3 py-1.5 rounded-lg flex items-center justify-center gap-1 shrink-0 transition-all cursor-pointer hover:shadow-xs"
                          >
                            {isGeneratingThis ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin" />
                                <span>{isArabic ? 'جاري التوليد...' : 'Generating...'}</span>
                              </>
                            ) : (
                              <>
                                <Wand2 className="h-3 w-3" />
                                <span>{isArabic ? 'توليد واستبدال' : 'Generate & Replace'}</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* Main Markdown Area */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Markdown Body Content
              </label>
              
              {/* Media & Interactive Tools Panel */}
              <div className="flex items-center gap-2">
                {/* Emoji Picker Popover */}
                <div className="relative">
                  <button
                    onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-slate-600 dark:text-slate-350 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 border border-slate-200 dark:border-slate-750 rounded-lg cursor-pointer transition-colors"
                  >
                    <Smile className="h-3.5 w-3.5 text-amber-500" />
                    <span>Insert Emoji</span>
                  </button>

                  <AnimatePresence>
                    {showEmojiPicker && (
                      <div className="absolute right-0 top-7.5 z-40 w-64 bg-white dark:bg-slate-900 border border-slate-250 dark:border-slate-750 rounded-xl p-3 shadow-xl space-y-3">
                        <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-1">
                          <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100">Emoji Palette</span>
                          <button onClick={() => setShowEmojiPicker(false)} className="text-[10px] text-slate-400 hover:text-slate-600">Close</button>
                        </div>
                        <div className="space-y-2.5 max-h-48 overflow-y-auto scrollbar-thin">
                          {emojiCategories.map(cat => (
                            <div key={cat.name} className="space-y-1">
                              <span className="text-[9px] font-extrabold uppercase text-slate-400 tracking-wider block">{cat.name}</span>
                              <div className="grid grid-cols-6 gap-1">
                                {cat.items.map(emoji => (
                                  <button
                                    key={emoji}
                                    onClick={() => handleEmojiClick(emoji)}
                                    className="p-1.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800 rounded transition-colors text-center cursor-pointer"
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Upload Image Trigger */}
                <button
                  onClick={() => setShowImageUpload(!showImageUpload)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-slate-600 dark:text-slate-350 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 border border-slate-200 dark:border-slate-750 rounded-lg cursor-pointer transition-colors"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-indigo-500" />
                  <span>Upload Image</span>
                </button>
              </div>
            </div>

            {/* Drag and Drop Image Dropzone Box */}
            <AnimatePresence>
              {showImageUpload && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div
                    onDragOver={handleDragOver}
                    onDrop={handleDrop}
                    className="border-2 border-dashed border-indigo-500/30 rounded-xl p-5 bg-indigo-50/5 dark:bg-indigo-950/5 text-center space-y-2 cursor-pointer transition-colors hover:border-indigo-500/50"
                  >
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleImageFileChange}
                      accept="image/*"
                      className="hidden"
                      id="upload-file-picker"
                    />
                    
                    <Upload className="h-7 w-7 text-indigo-500 mx-auto animate-bounce" />
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Drag & Drop or <span onClick={() => fileInputRef.current?.click()} className="text-indigo-500 underline decoration-indigo-400">browse</span> to upload article images
                      </p>
                      <p className="text-[10px] text-slate-400">Supported formats: JPG, PNG, WEBP, GIF (Max size: 8MB)</p>
                    </div>

                    {isUploading && (
                      <div className="text-xs text-slate-400 flex items-center justify-center gap-1 animate-pulse font-medium">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" /> Uploading image to storage server...
                      </div>
                    )}
                    
                    {uploadSuccess && (
                      <div className="text-xs text-emerald-500 font-bold flex items-center justify-center gap-1.5">
                        <CheckCircle className="h-4 w-4" /> Successfully uploaded and link placed at cursor!
                      </div>
                    )}

                    {uploadError && (
                      <div className="text-xs text-rose-500 font-bold flex items-center justify-center gap-1.5">
                        <AlertCircle className="h-4 w-4" /> {uploadError}
                      </div>
                    )}
                  </div>

                  {/* Horizontal Recent Uploads Bar */}
                  {uploadedImages.length > 0 && (
                    <div className="mt-3 p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-850 space-y-2">
                      <span className="text-[9px] font-extrabold uppercase text-slate-400 tracking-wider">Uploaded Images Cache</span>
                      <div className="flex gap-3 overflow-x-auto py-1 scrollbar-thin">
                        {uploadedImages.map((img, i) => (
                          <div key={i} className="relative flex-shrink-0 group rounded-lg overflow-hidden border border-slate-250 dark:border-slate-800 h-16 w-16 bg-slate-900 flex items-center justify-center">
                            <img src={img} alt="Uploaded" className="h-full w-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
                            <button
                              onClick={() => handleInsertText(`\n![Image](${img})\n`)}
                              title="Re-insert markdown link"
                              className="absolute inset-0 bg-slate-950/70 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[9px] font-bold cursor-pointer"
                            >
                              Insert Link
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Actual Textarea Editor */}
            <textarea
              id="editor-textarea"
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                triggerAutoSave(title, e.target.value, tags);
              }}
              rows={22}
              className="w-full p-4 font-mono text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-850 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500 placeholder:text-slate-400 leading-relaxed"
              placeholder="Write your article in Markdown. Standard headings like #, ##, ###, images, and lists are fully supported..."
            />

            {/* Metrics Info Footer bar */}
            <div className="flex flex-wrap justify-between text-[11px] text-slate-400 font-bold bg-slate-50 dark:bg-slate-950/50 p-2.5 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1"><BookOpen className="h-3.5 w-3.5 text-slate-400" /> {getWordCount()} words</span>
                <span className="flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-slate-400" /> {getCharCount()} characters</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>Est. {getReadingTime()} min read time</span>
              </div>
            </div>
          </div>

          {/* -------------------------------------------------------------
              TAGS FIELD UNDER THE EDITOR (Exactly matches constraint: "ثالثا tags يجب ان يعرض تحت المحرر")
              ------------------------------------------------------------- */}
          <div className="space-y-1.5 pt-2">
            <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1">
              <Tag className="h-3 w-3 text-slate-400" /> Tags / Keywords (comma-separated)
            </label>
            <input
              type="text"
              value={tags}
              onChange={(e) => {
                setTags(e.target.value);
                triggerAutoSave(title, content, e.target.value);
              }}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-850 dark:text-slate-200 font-bold placeholder:font-normal focus:outline-none focus:ring-1 focus:ring-indigo-500"
              placeholder="e.g., crypto, bitcoin, trading, blurt, writing"
            />
            
            {/* Visual Tag Badges helper */}
            {tags.trim() && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tags.split(',')
                  .map(t => t.trim())
                  .filter(Boolean)
                  .map((tag, i) => (
                    <span key={i} className="text-[10px] font-bold bg-slate-100 dark:bg-slate-950 border border-slate-250 dark:border-slate-800 text-slate-500 px-2 py-0.5 rounded-md flex items-center gap-1">
                      #{tag}
                    </span>
                  ))}
              </div>
            )}
          </div>

        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-4">
          <FolderClosed className="h-12 w-12 text-slate-350 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No Drafts Exist</h3>
            <p className="text-xs text-slate-450">Create a new article draft using the controls above or compile an AI analysis to get started.</p>
          </div>
          <button
            onClick={handleCreateNewDraft}
            className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-bold rounded-lg shadow-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Create First Draft
          </button>
        </div>
      )}
    </motion.div>
  );
};

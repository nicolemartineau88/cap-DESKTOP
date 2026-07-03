/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import axios from 'axios';
import { 
  Eye, ZoomIn, ZoomOut, Sun, Moon, Copy, Check, Printer, 
  Maximize2, Minimize2, FileText, ChevronLeft, Calendar, 
  Clock, Award, MessageSquare, Repeat, Heart, FileCode, Download,
  Send, Globe, History, AlertTriangle, CheckCircle, ExternalLink, Trash2
} from 'lucide-react';
import { useApp } from '../context/AppContext';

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

export const Preview: React.FC = () => {
  const { setActivePage, addLog, t } = useApp();

  // Settings & Interactivity States
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [selectedDraftId, setSelectedDraftId] = useState<number | null>(null);
  const [activeDraft, setActiveDraft] = useState<Draft | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(1); // 0.8, 1.0, 1.2, 1.4
  const [previewTheme, setPreviewTheme] = useState<'light' | 'dark'>('dark');
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [copiedState, setCopiedState] = useState<'none' | 'md' | 'html'>('none');

  // Blurt Accounts & Communities
  const [accounts, setAccounts] = useState<any[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<number | string>('');
  const [communities, setCommunities] = useState<any[]>([]);
  const [selectedCommunity, setSelectedCommunity] = useState<string>('');
  
  // Publishing states
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [publishResult, setPublishResult] = useState<{ success: boolean; permlink?: string; error?: string } | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [modalAlert, setModalAlert] = useState<string | null>(null);
  
  // History states
  const [history, setHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);

  // Fetch drafts from DB
  const loadDrafts = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/drafts');
      if (Array.isArray(res.data)) {
        setDrafts(res.data);
        
        // Load default preview
        const storedActiveId = localStorage.getItem('active_preview_draft_id');
        if (storedActiveId) {
          const matched = res.data.find(d => d.id === Number(storedActiveId));
          if (matched) {
            setSelectedDraftId(matched.id);
            setActiveDraft(matched);
            setLoading(false);
            return;
          }
        }

        if (res.data.length > 0) {
          setSelectedDraftId(res.data[0].id);
          setActiveDraft(res.data[0]);
        }
      }
    } catch (err: any) {
      console.error('Failed to load drafts in preview:', err);
      addLog('error', `Failed to load drafts for preview: ${err.message}`, 'Preview Engine');
    } finally {
      setLoading(false);
    }
  };

  const fetchAccounts = async () => {
    try {
      const res = await axios.get('/api/blurt-accounts');
      if (Array.isArray(res.data)) {
        const enabled = res.data.filter((a: any) => a.enabled);
        setAccounts(enabled);
        
        if (enabled.length > 0) {
          const defaultAcc = enabled.find((a: any) => a.isDefault) || enabled[0];
          setSelectedAccountId(defaultAcc.id);
          
          const cachedComms = defaultAcc.communityCache || [];
          setCommunities(cachedComms);
          if (cachedComms.length > 0) {
            setSelectedCommunity(cachedComms[0].name);
          } else {
            setSelectedCommunity('');
          }
        }
      }
    } catch (err: any) {
      console.error('Failed to fetch blurt accounts in preview:', err);
    }
  };

  const fetchHistory = async () => {
    try {
      setHistoryLoading(true);
      const res = await axios.get('/api/publishing-history');
      if (Array.isArray(res.data)) {
        setHistory(res.data);
      }
    } catch (err: any) {
      console.error('Failed to fetch publishing history:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    loadDrafts();
    fetchAccounts();
    fetchHistory();
  }, []);

  const handleDraftChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = Number(e.target.value);
    setSelectedDraftId(id);
    const matched = drafts.find(d => d.id === id);
    if (matched) {
      setActiveDraft(matched);
      localStorage.setItem('active_preview_draft_id', id.toString());
    }
  };

  const handleAccountChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const accId = Number(e.target.value);
    setSelectedAccountId(accId);
    const acc = accounts.find((a: any) => a.id === accId);
    if (acc) {
      const cachedComms = acc.communityCache || [];
      setCommunities(cachedComms);
      if (cachedComms.length > 0) {
        setSelectedCommunity(cachedComms[0].name);
      } else {
        setSelectedCommunity('');
      }
    }
  };

  const handleClearHistory = async () => {
    if (!window.confirm('Are you sure you want to clear your local publishing history log? This action is permanent.')) return;
    try {
      await axios.post('/api/publishing-history/clear');
      setHistory([]);
      addLog('success', 'Publishing history log successfully cleared.', 'Publishing History');
    } catch (err: any) {
      addLog('error', `Failed to clear publishing history: ${err.message}`, 'Publishing History');
    }
  };

  const handlePublish = () => {
    if (!activeDraft) return;
    if (!selectedAccountId) {
      setModalAlert('Please register or enable a Blurt Account first.');
      return;
    }

    const acc = accounts.find((a: any) => a.id === Number(selectedAccountId));
    if (!acc) {
      setModalAlert('Selected account is missing or invalid.');
      return;
    }

    setShowConfirmModal(true);
  };

  const executePublish = async () => {
    setShowConfirmModal(false);
    if (!activeDraft || !selectedAccountId) return;
    const acc = accounts.find((a: any) => a.id === Number(selectedAccountId));
    if (!acc) return;

    try {
      setIsPublishing(true);
      setPublishResult(null);
      addLog('info', `Broadcasting manual publication to @${acc.username}...`, 'Publishing Engine');

      const res = await axios.post('/api/publish', {
        draftId: activeDraft.id,
        accountId: Number(selectedAccountId),
        community: selectedCommunity
      });

      if (res.data.success) {
        setPublishResult({ success: true, permlink: res.data.permlink });
        addLog('success', `Manual publication succeeded! Post broadcasted as permlink: ${res.data.permlink}`, 'Publishing Engine');
        fetchHistory();
        loadDrafts();
      } else {
        setPublishResult({ success: false, error: res.data.error });
        addLog('error', `Manual publication failed: ${res.data.error}`, 'Publishing Engine');
      }
    } catch (err: any) {
      const errDetail = err.response?.data?.details || err.message;
      setPublishResult({ success: false, error: errDetail });
      addLog('error', `Manual publication failed with network error: ${errDetail}`, 'Publishing Engine');
    } finally {
      setIsPublishing(false);
    }
  };

  const zoomIn = () => {
    if (zoomLevel < 1.4) setZoomLevel(prev => Number((prev + 0.2).toFixed(1)));
  };

  const zoomOut = () => {
    if (zoomLevel > 0.8) setZoomLevel(prev => Number((prev - 0.2).toFixed(1)));
  };

  const handleCopyMarkdown = () => {
    if (!activeDraft) return;
    navigator.clipboard.writeText(activeDraft.body);
    setCopiedState('md');
    addLog('success', 'Article Markdown source copied to clipboard!', 'Preview System');
    setTimeout(() => setCopiedState('none'), 2000);
  };

  const compileToHTML = (title: string, body: string, coverUrl: string) => {
    const lines = body.split('\n');
    let html = `<h1>${title}</h1>\n`;
    if (coverUrl) {
      html += `<img src="${coverUrl}" alt="Cover Image" style="width:100%; max-width:1200px; height:auto; margin-bottom:20px;" />\n`;
    }

    lines.forEach(line => {
      let trimmed = line.trim();
      if (!trimmed) return;

      // Header parsing
      if (trimmed.startsWith('# ')) {
        html += `<h1>${trimmed.substring(2)}</h1>\n`;
      } else if (trimmed.startsWith('## ')) {
        html += `<h2>${trimmed.substring(3)}</h2>\n`;
      } else if (trimmed.startsWith('### ')) {
        html += `<h3>${trimmed.substring(4)}</h3>\n`;
      } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        html += `<li>${trimmed.substring(2)}</li>\n`;
      } else if (trimmed.startsWith('> ')) {
        html += `<blockquote>${trimmed.substring(2)}</blockquote>\n`;
      } else {
        // Simple bold replacements
        let formatted = trimmed.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        formatted = formatted.replace(/\*(.*?)\*/g, '<em>$1</em>');
        html += `<p>${formatted}</p>\n`;
      }
    });

    return html;
  };

  const handleCopyHTML = () => {
    if (!activeDraft) return;
    const compiledHTML = compileToHTML(activeDraft.title, activeDraft.body, activeDraft.coverImageUrl);
    navigator.clipboard.writeText(compiledHTML);
    setCopiedState('html');
    addLog('success', 'Article compiled HTML copied to clipboard!', 'Preview System');
    setTimeout(() => setCopiedState('none'), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  // Custom visual parsing for rendering clean markdown
  const renderMarkdown = (text: string) => {
    if (!text) return [];
    
    // Normalize literal escaped newlines or literal backslash-n sequences to actual newlines
    const normalizedText = text.replace(/\\n/g, '\n').replace(/\r\n/g, '\n');
    const lines = normalizedText.split('\n');
    const elements: React.ReactNode[] = [];
    
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();
      
      // 1. Code blocks (``` or ````)
      if (trimmed.startsWith('```')) {
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        elements.push(
          <pre key={`code-${i}`} className="premium-pre">
            <code>{codeLines.join('\n')}</code>
          </pre>
        );
        i++;
        continue;
      }
      
      // 2. Blockquotes
      if (trimmed.startsWith('> ')) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('> ')) {
          quoteLines.push(lines[i].trim().substring(2));
          i++;
        }
        elements.push(
          <blockquote key={`quote-${i}`} className="premium-blockquote">
            {quoteLines.map((ql, qIdx) => (
              <p key={qIdx} className="m-0">{renderInlineMarkdown(ql)}</p>
            ))}
          </blockquote>
        );
        continue;
      }
      
      // 3. Unordered Lists
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        const listItems: string[] = [];
        while (i < lines.length && (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* '))) {
          listItems.push(lines[i].trim().substring(2));
          i++;
        }
        elements.push(
          <ul key={`ul-${i}`} className="premium-ul">
            {listItems.map((item, itemIdx) => (
              <li key={itemIdx} className="premium-li">
                {renderInlineMarkdown(item)}
              </li>
            ))}
          </ul>
        );
        continue;
      }
      
      // 4. Ordered Lists
      if (/^\d+\.\s/.test(trimmed)) {
        const listItems: string[] = [];
        while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
          const match = lines[i].trim().match(/^\d+\.\s(.*)/);
          if (match) {
            listItems.push(match[1]);
          } else {
            listItems.push(lines[i].trim());
          }
          i++;
        }
        elements.push(
          <ol key={`ol-${i}`} className="premium-ol">
            {listItems.map((item, itemIdx) => (
              <li key={itemIdx} className="premium-li">
                {renderInlineMarkdown(item)}
              </li>
            ))}
          </ol>
        );
        continue;
      }
      
      // 5. Tables
      if (trimmed.startsWith('|')) {
        const tableLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          tableLines.push(lines[i].trim());
          i++;
        }
        
        // Parse tableLines
        if (tableLines.length >= 2) {
          const headers = tableLines[0].split('|').map(s => s.trim()).filter(Boolean);
          const rows = tableLines.slice(2).map(r => r.split('|').map(s => s.trim()).filter(Boolean));
          
          elements.push(
            <div key={`table-${i}`} className="overflow-x-auto my-6">
              <table className="premium-table">
                <thead>
                  <tr>
                    {headers.map((h, hIdx) => (
                      <th key={hIdx} className="premium-th">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="premium-td">{renderInlineMarkdown(cell)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        continue;
      }
      
      // 6. Headers (ordered from most specific to least specific to prevent partial matching)
      if (trimmed.startsWith('#### ')) {
        elements.push(
          <h4 key={`h4-${i}`} className="premium-h4 text-base font-bold text-slate-200 mt-4 mb-2">
            {renderInlineMarkdown(trimmed.substring(5))}
          </h4>
        );
      } else if (trimmed.startsWith('### ')) {
        elements.push(
          <h3 key={`h3-${i}`} className="premium-h3">
            {renderInlineMarkdown(trimmed.substring(4))}
          </h3>
        );
      } else if (trimmed.startsWith('## ')) {
        elements.push(
          <h2 key={`h2-${i}`} className="premium-h2">
            {renderInlineMarkdown(trimmed.substring(3))}
          </h2>
        );
      } else if (trimmed.startsWith('# ')) {
        elements.push(
          <h1 key={`h1-${i}`} className="premium-h1">
            {renderInlineMarkdown(trimmed.substring(2))}
          </h1>
        );
      }
      // 7. Images
      else if (trimmed.startsWith('![') && trimmed.includes('](')) {
        const altStart = trimmed.indexOf('[') + 1;
        const altEnd = trimmed.indexOf(']');
        const urlStart = trimmed.indexOf('(') + 1;
        const urlEnd = trimmed.indexOf(')');
        const alt = trimmed.substring(altStart, altEnd);
        let url = trimmed.substring(urlStart, urlEnd);
        if (url.endsWith(')')) {
          url = url.slice(0, -1);
        }

        // Skip rendering cover image duplicate if it is at the top or inside the body
        if (activeDraft && activeDraft.coverImageUrl && (url === activeDraft.coverImageUrl || url.includes(activeDraft.coverImageUrl))) {
          i++;
          continue;
        }

        elements.push(
          <div key={`img-${i}`} className="my-8 rounded-2xl overflow-hidden border border-white/8 bg-slate-900/40 flex flex-col items-center p-1.5 shadow-md">
            <img src={url} alt={alt} className="max-h-[500px] w-auto rounded-xl object-contain premium-img" referrerPolicy="no-referrer" />
            <span className="text-xs text-slate-400 mt-2 font-medium italic">{alt}</span>
          </div>
        );
      }
      // 8. Paragraphs
      else if (trimmed) {
        // Skip rendering cover image duplicate
        if (activeDraft && trimmed.includes(activeDraft.coverImageUrl)) {
          i++;
          continue;
        }
        elements.push(
          <p key={`p-${i}`} className="premium-p text-justify">
            {renderInlineMarkdown(trimmed)}
          </p>
        );
      }
      
      i++;
    }
    
    return elements;
  };

  // Parses inline Bold, Italic, code, images, and Link tags
  const renderInlineMarkdown = (text: string): React.ReactNode[] => {
    // Split by images and links: (!?\[.*?\]\(.*?\))
    const parts = text.split(/(!?\[.*?\]\(.*?\))/g);
    
    return parts.flatMap((part, idx) => {
      // 1. Image tags
      if (part.startsWith('![') && part.includes('](')) {
        const altStart = part.indexOf('[') + 1;
        const altEnd = part.indexOf(']');
        const urlStart = part.indexOf('](') + 2;
        const alt = part.substring(altStart, altEnd);
        let url = part.substring(urlStart);
        if (url.endsWith(')')) {
          url = url.slice(0, -1);
        }

        // Skip rendering cover image duplicate
        if (activeDraft && activeDraft.coverImageUrl && (url === activeDraft.coverImageUrl || url.includes(activeDraft.coverImageUrl))) {
          return [];
        }

        return (
          <span key={`img-inline-${idx}`} className="my-8 rounded-2xl overflow-hidden border border-white/8 bg-slate-900/40 flex flex-col items-center p-1.5 shadow-md max-w-full block">
            <img src={url} alt={alt} className="max-h-[500px] w-auto rounded-xl object-contain premium-img" referrerPolicy="no-referrer" />
            <span className="text-xs text-slate-400 mt-2 font-medium italic block">{alt}</span>
          </span>
        );
      }

      // 2. Link tags
      if (part.startsWith('[') && part.includes('](')) {
        const textEnd = part.indexOf(']');
        const urlStart = part.indexOf('](') + 2;
        const linkText = part.substring(1, textEnd);
        let linkUrl = part.substring(urlStart);
        if (linkUrl.endsWith(')')) {
          linkUrl = linkUrl.slice(0, -1);
        }
        return (
          <a key={`l-${idx}`} href={linkUrl} target="_blank" rel="noopener noreferrer" className="premium-a">
            {linkText}
          </a>
        );
      }
      
      // Parse inline code: /(`.*?`)/
      const codeParts = part.split(/(`.*?`)/g);
      return codeParts.flatMap((cPart, cIdx) => {
        if (cPart.startsWith('`') && cPart.endsWith('`')) {
          return (
            <code key={`c-${idx}-${cIdx}`} className="premium-code">
              {cPart.slice(1, -1)}
            </code>
          );
        }
        
        // Parse Bold and Italic: /(\*\*.*?\*\*|\*.*?\*)/
        const boldItalicParts = cPart.split(/(\*\*.*?\*\*|\*.*?\*)/g);
        return boldItalicParts.map((biPart, biIdx) => {
          if (biPart.startsWith('**') && biPart.endsWith('**')) {
            return (
              <strong key={`b-${idx}-${cIdx}-${biIdx}`} className="font-bold text-white">
                {biPart.slice(2, -2)}
              </strong>
            );
          }
          if (biPart.startsWith('*') && biPart.endsWith('*')) {
            return (
              <em key={`i-${idx}-${cIdx}-${biIdx}`} className="italic text-slate-100">
                {biPart.slice(1, -1)}
              </em>
            );
          }
          return biPart;
        });
      });
    });
  };

  const selectedAccount = accounts.find((a: any) => a.id === Number(selectedAccountId));

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      {/* Upper Control Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 bg-white dark:bg-slate-900/30 p-4 rounded-xl border border-slate-200 dark:border-slate-850 shadow-xs backdrop-blur-xs">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setActivePage('article-editor')}
            className="p-2 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-850 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 transition-colors cursor-pointer"
            title={t('back_to_editor')}
          >
            <ChevronLeft className="h-4.5 w-4.5" />
          </button>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Eye className="h-5 w-5 text-indigo-500" /> {t('preview_title')}
            </h1>
            <p className="text-xs text-slate-500">{t('preview_subtitle')}</p>
          </div>
        </div>

        {/* Options Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Draft selector */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t('preview_target')}</span>
            {drafts.length === 0 ? (
              <select disabled className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg text-slate-450 cursor-not-allowed">
                <option>{t('no_drafts_available')}</option>
              </select>
            ) : (
              <select
                value={selectedDraftId || ''}
                onChange={handleDraftChange}
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {drafts.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.coinName} ({d.createdAt && typeof d.createdAt === 'string' ? (d.createdAt.split(' ')[0] || d.createdAt.split('T')[0]) : 'Date N/A'}) - {(d.title || '').substring(0, 30)}...
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 mx-1 hidden sm:block"></div>

          {/* Zoom controls */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200 dark:border-slate-850">
            <button
              onClick={zoomOut}
              disabled={zoomLevel <= 0.8}
              className="p-1 rounded bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 disabled:opacity-40 transition-colors cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="text-[10px] font-bold px-1.5 text-slate-500 dark:text-slate-400 w-10 text-center">
              {Math.round(zoomLevel * 100)}%
            </span>
            <button
              onClick={zoomIn}
              disabled={zoomLevel >= 1.4}
              className="p-1 rounded bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 disabled:opacity-40 transition-colors cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Theme controls */}
          <button
            onClick={() => setPreviewTheme(prev => prev === 'light' ? 'dark' : 'light')}
            className="p-2 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-850 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 cursor-pointer"
            title={`Switch preview background to ${previewTheme === 'light' ? 'Dark' : 'Light'}`}
          >
            {previewTheme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          {/* Export copy buttons */}
          <button
            onClick={handleCopyMarkdown}
            disabled={!activeDraft}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-850 text-xs font-semibold text-slate-750 dark:text-slate-300 border border-slate-200 dark:border-slate-800 disabled:opacity-50 cursor-pointer"
            title="Copy Raw Markdown"
          >
            {copiedState === 'md' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            Markdown
          </button>

          <button
            onClick={handleCopyHTML}
            disabled={!activeDraft}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-850 text-xs font-semibold text-slate-750 dark:text-slate-300 border border-slate-200 dark:border-slate-800 disabled:opacity-50 cursor-pointer"
            title="Copy Compiled HTML"
          >
            {copiedState === 'html' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <FileCode className="h-3.5 w-3.5" />}
            HTML
          </button>

          {/* Print */}
          <button
            onClick={handlePrint}
            disabled={!activeDraft}
            className="p-2 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-850 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 disabled:opacity-50 cursor-pointer"
            title="Print Preview Article"
          >
            <Printer className="h-4 w-4" />
          </button>

          {/* Full Screen */}
          <button
            onClick={() => setIsFullScreen(!isFullScreen)}
            className="p-2 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-850 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 cursor-pointer"
            title={isFullScreen ? 'Exit Full Screen' : 'Full Screen Preview'}
          >
            {isFullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white dark:bg-slate-900/10 border border-slate-200 dark:border-slate-850 rounded-xl">
          <div className="h-8 w-8 border-3 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-xs text-slate-400 mt-4 font-semibold">Loading draft simulation...</span>
        </div>
      ) : !activeDraft ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white dark:bg-slate-900/10 border border-slate-200 dark:border-slate-850 rounded-xl space-y-4">
          <FileText className="h-10 w-10 text-slate-350" />
          <div className="text-center">
            <h3 className="text-sm font-bold text-slate-755 dark:text-slate-300">No Generated Article Selected</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">Please go to the Article Editor page, configure parameters, and launch the AI generation workflow to view live mock layouts.</p>
          </div>
          <button
            onClick={() => setActivePage('article-editor')}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-750 text-xs font-semibold text-white rounded-lg shadow-xs cursor-pointer"
          >
            Go to Article Editor
          </button>
        </div>
      ) : (
        /* The Simulated Blurt.blog Canvas Container inside bento-grid */
        <AnimatePresence>
          {isFullScreen ? (
            <div className="fixed inset-0 z-50 bg-[#0F172A]/98 overflow-y-auto p-4 md:p-8 flex items-start justify-center">
              <div 
                className="w-full max-w-[850px] bg-[#111827] border border-white/8 transition-all relative rounded-[18px] p-8 md:p-10 shadow-lg mt-4 mb-12 text-[#E5E7EB]"
                style={{ 
                  zoom: zoomLevel
                }}
              >
                {/* Floating Exit for Fullscreen */}
                <button
                  onClick={() => setIsFullScreen(false)}
                  className="absolute top-4 right-4 p-2 bg-slate-900/50 hover:bg-slate-800 text-slate-400 rounded-lg border border-white/8 cursor-pointer"
                  title="Close Full Screen"
                >
                  <Minimize2 className="h-4.5 w-4.5" />
                </button>

                {/* 1. Target Publishing Account Section */}
                <div className="border-b border-white/8 pb-6 mb-8">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="h-12 w-12 rounded-full bg-indigo-600/10 border border-indigo-500/30 flex items-center justify-center font-bold text-indigo-400 text-lg">
                        {selectedAccount ? selectedAccount.username.substring(0, 1).toUpperCase() : 'B'}
                      </div>
                      <div>
                        <div className="text-[10px] uppercase font-extrabold text-indigo-400 tracking-wider flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-ping"></span>
                          Target Publisher Account
                        </div>
                        <div className="text-sm font-bold text-white flex items-center gap-1.5">
                          <span>@{selectedAccount ? selectedAccount.username : 'blurt-writer'}</span>
                          {selectedAccount?.displayName && (
                            <span className="text-xs text-slate-400 font-normal">({selectedAccount.displayName})</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-950/40 border border-indigo-500/25 rounded-full text-xs font-bold text-indigo-300">
                        <Globe className="h-3.5 w-3.5" />
                        Publishing to {selectedCommunity || '#market-analysis'}
                      </span>
                    </div>
                  </div>
                </div>

                 {/* 2. Main Title */}
                 <div className="mb-6">
                   <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight leading-tight">
                     {activeDraft.title}
                   </h1>
                 </div>

                {/* 3. Cover Image */}
                {activeDraft.coverImageUrl && (
                  <div className="mb-8 rounded-[16px] overflow-hidden border border-white/8 shadow-md">
                    <img 
                      src={activeDraft.coverImageUrl} 
                      alt="Article Cover Banner" 
                      className="w-full h-auto max-h-[480px] object-cover rounded-[16px]" 
                      referrerPolicy="no-referrer"
                    />
                  </div>
                )}

                {/* 4. Complete Article Body */}
                <div className="premium-article border-b border-white/8 pb-8">
                  {renderMarkdown(activeDraft.body)}
                </div>

                {/* 5. Article Tags */}
                <div className="mt-6">
                  <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider mb-2.5">
                    Article Tags (Generated Automatically)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeDraft.tags ? (
                      activeDraft.tags.split(/[\s,]+/).map((tag, i) => {
                        const clean = tag.replace('#', '').trim();
                        if (!clean) return null;
                        return (
                          <span key={i} className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-750 border border-white/5 rounded-full text-xs font-semibold text-slate-300 transition-colors cursor-pointer">
                            #{clean}
                          </span>
                        );
                      })
                    ) : (
                      <span className="text-xs text-slate-500 italic">No tags specified</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
              {/* Simulated Article Layout (3 Columns) */}
              <div className="lg:col-span-3 flex justify-center">
                <div 
                  className="w-full max-w-[850px] bg-[#111827] border border-white/8 transition-all relative rounded-[18px] p-8 md:p-10 shadow-lg text-[#E5E7EB]"
                  style={{ 
                    zoom: zoomLevel
                  }}
                >
                  {/* 1. Target Publishing Account Section */}
                  <div className="border-b border-white/8 pb-6 mb-8">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <div className="h-12 w-12 rounded-full bg-indigo-600/10 border border-indigo-500/30 flex items-center justify-center font-bold text-indigo-400 text-lg">
                          {selectedAccount ? selectedAccount.username.substring(0, 1).toUpperCase() : 'B'}
                        </div>
                        <div>
                          <div className="text-[10px] uppercase font-extrabold text-indigo-400 tracking-wider flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-ping"></span>
                            Target Publisher Account
                          </div>
                          <div className="text-sm font-bold text-white flex items-center gap-1.5">
                            <span>@{selectedAccount ? selectedAccount.username : 'blurt-writer'}</span>
                            {selectedAccount?.displayName && (
                              <span className="text-xs text-slate-400 font-normal">({selectedAccount.displayName})</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div>
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-950/40 border border-indigo-500/25 rounded-full text-xs font-bold text-indigo-300">
                          <Globe className="h-3.5 w-3.5" />
                          Publishing to {selectedCommunity || '#market-analysis'}
                        </span>
                      </div>
                    </div>
                  </div>

                {/* 2. Main Title */}
                <div className="mb-6">
                  <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight leading-tight">
                    {activeDraft.title}
                  </h1>
                </div>

                  {/* 3. Cover Image */}
                  {activeDraft.coverImageUrl && (
                    <div className="mb-8 rounded-[16px] overflow-hidden border border-white/8 shadow-md">
                      <img 
                        src={activeDraft.coverImageUrl} 
                        alt="Article Cover Banner" 
                        className="w-full h-auto max-h-[480px] object-cover rounded-[16px]" 
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  )}

                  {/* 4. Complete Article Body */}
                  <div className="premium-article border-b border-white/8 pb-8">
                    {renderMarkdown(activeDraft.body)}
                  </div>

                  {/* 5. Article Tags */}
                  <div className="mt-6">
                    <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider mb-2.5">
                      Article Tags (Generated Automatically)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeDraft.tags ? (
                        activeDraft.tags.split(/[\s,]+/).map((tag, i) => {
                          const clean = tag.replace('#', '').trim();
                          if (!clean) return null;
                          return (
                            <span key={i} className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-750 border border-white/5 rounded-full text-xs font-semibold text-slate-300 transition-colors cursor-pointer">
                              #{clean}
                            </span>
                          );
                        })
                      ) : (
                        <span className="text-xs text-slate-500 italic">No tags specified</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Sidebar controls (1 Column) */}
              <div className="space-y-6">
                {/* Manual Publishing Panel */}
                <div className="bg-white dark:bg-slate-900/40 p-5 rounded-xl border border-slate-200 dark:border-slate-850 shadow-xs space-y-4">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Send className="h-4 w-4 text-indigo-500" /> Publishing Center
                  </h2>
                  
                  {accounts.length === 0 ? (
                    <div className="rounded-lg bg-amber-50/50 dark:bg-amber-950/10 p-3 border border-amber-150 text-xs text-amber-600 dark:text-amber-400">
                      <div className="flex gap-1.5">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <div>
                          <p className="font-bold">No accounts connected</p>
                          <p className="mt-0.5 leading-relaxed">You must register and enable at least one Blurt profile in the Accounts Manager to broadcast.</p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4.5">
                      {/* Account Selector */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-slate-450 uppercase tracking-wider block">Target Profile</label>
                        <select
                          value={selectedAccountId}
                          onChange={handleAccountChange}
                          className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        >
                          {accounts.map(acc => (
                            <option key={acc.id} value={acc.id}>
                              @{acc.username} {acc.displayName ? `(${acc.displayName})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Community Selector */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-slate-450 uppercase tracking-wider block">Target Community</label>
                        {communities.length === 0 ? (
                          <div className="space-y-2">
                            <select
                              value={selectedCommunity}
                              onChange={(e) => setSelectedCommunity(e.target.value)}
                              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            >
                              <option value="blurt-195055">Main Crypto Community (blurt-195055)</option>
                              <option value="crypto">Crypto Feed (General)</option>
                            </select>
                            <p className="text-[10px] text-amber-500 leading-normal">
                              This account has no cached community subscriptions. Defaulting to general blockchain categories.
                            </p>
                          </div>
                        ) : (
                          <select
                            value={selectedCommunity}
                            onChange={(e) => setSelectedCommunity(e.target.value)}
                            className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          >
                            {communities.map((comm: any) => (
                              <option key={comm.name} value={comm.name}>
                                {comm.title} ({comm.name})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {/* Submit Button */}
                      <motion.button
                        onClick={handlePublish}
                        disabled={isPublishing || !activeDraft}
                        whileTap={{ scale: 0.96 }}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-750 disabled:bg-slate-100 disabled:dark:bg-slate-950 disabled:opacity-50 text-white disabled:text-slate-400 font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-xs"
                      >
                        {isPublishing ? (
                          <>
                            <div className="h-3 w-3 border-2 border-slate-350 border-t-transparent rounded-full animate-spin"></div>
                            <span>Publishing to Blurt...</span>
                          </>
                        ) : (
                          <>
                            <Globe className="h-4 w-4" />
                            <span>Publish to Blurt</span>
                          </>
                        )}
                      </motion.button>
                    </div>
                  )}

                  {/* Real-time publish response banner */}
                  {publishResult && (
                    <div className={`p-3.5 rounded-lg border text-xs leading-normal mt-3 ${publishResult.success ? 'bg-emerald-50/50 dark:bg-emerald-950/10 border-emerald-150 text-emerald-600 dark:text-emerald-400' : 'bg-rose-50/50 dark:bg-rose-950/10 border-rose-150 text-rose-600 dark:text-rose-400'}`}>
                      {publishResult.success ? (
                        <div className="space-y-1">
                          <p className="font-bold flex items-center gap-1.5"><CheckCircle className="h-4 w-4 shrink-0" /> Article Published!</p>
                          <p className="opacity-95">Post broadcast complete. You can view your publication on the decentralized network:</p>
                          <a
                            href={`https://blurt.blog/@${accounts.find(a => a.id === Number(selectedAccountId))?.username}/${publishResult.permlink}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-indigo-500 dark:text-indigo-400 hover:underline font-bold mt-1.5"
                          >
                            Open on Blurt.blog <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <p className="font-bold flex items-center gap-1.5"><AlertTriangle className="h-4 w-4 shrink-0" /> Publishing Failed</p>
                          <p className="opacity-90">{publishResult.error}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Local Publishing History Panel */}
                <div className="bg-white dark:bg-slate-900/40 p-5 rounded-xl border border-slate-200 dark:border-slate-850 shadow-xs space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <History className="h-4 w-4 text-indigo-500" /> Pub History
                    </h2>
                    {history.length > 0 && (
                      <button
                        onClick={handleClearHistory}
                        className="p-1 text-slate-400 hover:text-rose-500 rounded transition-colors cursor-pointer"
                        title="Clear Log History"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {historyLoading ? (
                    <div className="text-center py-4 text-xs text-slate-400">Loading history...</div>
                  ) : history.length === 0 ? (
                    <p className="text-xs text-slate-450 text-center py-4 italic">No published articles yet.</p>
                  ) : (
                    <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                      {history.map((record) => (
                        <div key={record.id} className="p-3 bg-slate-50/50 dark:bg-slate-950/40 rounded-lg border border-slate-150/50 dark:border-slate-850/50 space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-700 dark:text-slate-300">@{record.username}</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${record.status === 'success' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}`}>
                              {record.status}
                            </span>
                          </div>
                          
                          <p className="font-semibold text-slate-600 dark:text-slate-400 line-clamp-1">{record.title}</p>
                          
                          <div className="flex items-center justify-between text-[10px] text-slate-400 font-medium">
                            <span>{record.createdAt && typeof record.createdAt === 'string' ? (record.createdAt.split('T')[0] || record.createdAt.split(' ')[0]) : 'Date N/A'}</span>
                            {record.status === 'success' && record.permlink && (
                              <a
                                href={`https://blurt.blog/@${record.username}/${record.permlink}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-indigo-500 hover:underline inline-flex items-center gap-0.5"
                              >
                                Live <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </AnimatePresence>
      )}

      {/* Custom Confirmation Dialog */}
      <AnimatePresence>
        {showConfirmModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="p-2 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-lg shrink-0">
                  <Globe className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Broadcast to Blurt Blockchain</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Are you sure you want to broadcast this crypto analysis article to @{accounts.find(a => a.id === Number(selectedAccountId))?.username} on the live Blurt blockchain? Once published, posts are permanently stored on the decentralized ledger.
                  </p>
                </div>
              </div>
              
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setShowConfirmModal(false)}
                  className="px-3.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-950/30 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={executePublish}
                  className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  Confirm & Broadcast
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Custom Alert Dialog */}
      <AnimatePresence>
        {modalAlert && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="p-2 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 rounded-lg shrink-0">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Notice</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {modalAlert}
                  </p>
                </div>
              </div>
              
              <div className="flex items-center justify-end pt-2">
                <button
                  onClick={() => setModalAlert(null)}
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

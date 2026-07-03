/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import axios from 'axios';
import { 
  FileText, 
  Plus, 
  Trash2, 
  Edit3, 
  Save, 
  CheckCircle, 
  AlertCircle, 
  RefreshCw, 
  Sparkles, 
  Languages,
  X,
  BookOpen,
  Info,
  UploadCloud,
  Image as ImageIcon
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface ArticleTemplate {
  id: number;
  name: string;
  description: string;
  language: string;
  structure_instructions: string;
  isSystem: boolean;
  style_image?: string | null;
  style_description?: string | null;
  inline_style_image?: string | null;
  inline_style_description?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export const StyleManager: React.FC = () => {
  const { addLog, language } = useApp();
  const isArabic = language === 'ar';

  const [templates, setTemplates] = useState<ArticleTemplate[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Active selected template for viewing/editing
  const [selectedTemplate, setSelectedTemplate] = useState<ArticleTemplate | null>(null);
  const [isEditing, setIsEditing] = useState<boolean>(false);

  // New template form state
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [formName, setFormName] = useState<string>('');
  const [formDescription, setFormDescription] = useState<string>('');
  const [formLanguage, setFormLanguage] = useState<string>('ar');
  const [formInstructions, setFormInstructions] = useState<string>('');
  const [formStyleImage, setFormStyleImage] = useState<string | null>(null);
  const [formStyleDescription, setFormStyleDescription] = useState<string | null>(null);
  const [formInlineStyleImage, setFormInlineStyleImage] = useState<string | null>(null);
  const [formInlineStyleDescription, setFormInlineStyleDescription] = useState<string | null>(null);

  // Edit form state
  const [editName, setEditName] = useState<string>('');
  const [editDescription, setEditDescription] = useState<string>('');
  const [editLanguage, setEditLanguage] = useState<string>('ar');
  const [editInstructions, setEditInstructions] = useState<string>('');
  const [editStyleImage, setEditStyleImage] = useState<string | null>(null);
  const [editStyleDescription, setEditStyleDescription] = useState<string | null>(null);
  const [editInlineStyleImage, setEditInlineStyleImage] = useState<string | null>(null);
  const [editInlineStyleDescription, setEditInlineStyleDescription] = useState<string | null>(null);

  // Action states
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [analyzingStyle, setAnalyzingStyle] = useState<boolean>(false);
  const [analyzingInlineStyle, setAnalyzingInlineStyle] = useState<boolean>(false);

  const handleStyleImageUpload = async (e: React.ChangeEvent<HTMLInputElement> | React.DragEvent<HTMLDivElement>, isEditMode: boolean) => {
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
      setErrorMsg(isArabic ? 'يرجى تحميل ملف صورة صالح!' : 'Please upload a valid image file!');
      return;
    }

    setAnalyzingStyle(true);
    setErrorMsg(null);

    const formData = new FormData();
    formData.append('image', file);

    try {
      const response = await axios.post('/api/templates/analyze-style', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      if (response.data.success) {
        if (isEditMode) {
          setEditStyleImage(response.data.style_image);
          setEditStyleDescription(response.data.style_description);
        } else {
          setFormStyleImage(response.data.style_image);
          setFormStyleDescription(response.data.style_description);
        }
        addLog('success', `Successfully analyzed reference style image for cover template. Style: ${response.data.style_description.substring(0, 40)}...`, 'Template Manager');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || (isArabic ? 'فشل تحليل نمط الصورة باستخدام Gemini' : 'Failed to analyze image style using Gemini'));
      addLog('error', `Style analysis failed: ${err.message}`, 'Template Manager');
    } finally {
      setAnalyzingStyle(false);
    }
  };

  const handleInlineStyleImageUpload = async (e: React.ChangeEvent<HTMLInputElement> | React.DragEvent<HTMLDivElement>, isEditMode: boolean) => {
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
      setErrorMsg(isArabic ? 'يرجى تحميل ملف صورة صالح!' : 'Please upload a valid image file!');
      return;
    }

    setAnalyzingInlineStyle(true);
    setErrorMsg(null);

    const formData = new FormData();
    formData.append('image', file);

    try {
      const response = await axios.post('/api/templates/analyze-style', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      if (response.data.success) {
        if (isEditMode) {
          setEditInlineStyleImage(response.data.style_image);
          setEditInlineStyleDescription(response.data.style_description);
        } else {
          setFormInlineStyleImage(response.data.style_image);
          setFormInlineStyleDescription(response.data.style_description);
        }
        addLog('success', `Successfully analyzed reference style image for inline template. Style: ${response.data.style_description.substring(0, 40)}...`, 'Template Manager');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || (isArabic ? 'فشل تحليل نمط الصورة باستخدام Gemini' : 'Failed to analyze image style using Gemini'));
      addLog('error', `Inline style analysis failed: ${err.message}`, 'Template Manager');
    } finally {
      setAnalyzingInlineStyle(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  const fetchTemplates = async (selectIdAfterFetch?: number) => {
    setLoading(true);
    try {
      const response = await axios.get('/api/templates');
      setTemplates(response.data);
      if (response.data.length > 0) {
        const targetId = selectIdAfterFetch || selectedTemplate?.id;
        const currentSelected = targetId 
          ? response.data.find((t: any) => t.id === targetId)
          : null;
        setSelectedTemplate(currentSelected || response.data[0]);
      } else {
        setSelectedTemplate(null);
      }
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(isArabic ? 'فشل تحميل قوالب المقالات' : 'Failed to load article templates');
      addLog('error', `Failed to fetch templates: ${err.message}`, 'Template Manager');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTemplate = (template: ArticleTemplate) => {
    setSelectedTemplate(template);
    setIsEditing(false);
    setIsCreating(false);
  };

  const handleStartEdit = () => {
    if (!selectedTemplate) return;
    setEditName(selectedTemplate.name);
    setEditDescription(selectedTemplate.description);
    setEditLanguage(selectedTemplate.language);
    setEditInstructions(selectedTemplate.structure_instructions);
    setEditStyleImage(selectedTemplate.style_image || null);
    setEditStyleDescription(selectedTemplate.style_description || null);
    setEditInlineStyleImage(selectedTemplate.inline_style_image || null);
    setEditInlineStyleDescription(selectedTemplate.inline_style_description || null);
    setIsEditing(true);
    setIsCreating(false);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditStyleImage(null);
    setEditStyleDescription(null);
    setEditInlineStyleImage(null);
    setEditInlineStyleDescription(null);
  };

  const handleSaveEdit = async () => {
    if (!selectedTemplate) return;
    if (!editName.trim() || !editInstructions.trim()) {
      setErrorMsg(isArabic ? 'الاسم وهيكل القالب مطلوبان!' : 'Name and structure instructions are required!');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      await axios.put(`/api/templates/${selectedTemplate.id}`, {
        name: editName,
        description: editDescription,
        language: editLanguage,
        structure_instructions: editInstructions,
        style_image: editStyleImage,
        style_description: editStyleDescription,
        inline_style_image: editInlineStyleImage,
        inline_style_description: editInlineStyleDescription
      });

      setSuccessMsg(isArabic ? 'تم تحديث القالب بنجاح!' : 'Template updated successfully!');
      addLog('success', `Template updated: ${editName}`, 'Template Manager');
      setIsEditing(false);
      await fetchTemplates();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || (isArabic ? 'فشل تحديث القالب' : 'Failed to update template'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartCreate = () => {
    setFormName('');
    setFormDescription('');
    setFormLanguage(isArabic ? 'ar' : 'en');
    setFormInstructions('');
    setFormStyleImage(null);
    setFormStyleDescription(null);
    setFormInlineStyleImage(null);
    setFormInlineStyleDescription(null);
    setIsCreating(true);
    setIsEditing(false);
  };

  const handleCancelCreate = () => {
    setIsCreating(false);
    setFormStyleImage(null);
    setFormStyleDescription(null);
    setFormInlineStyleImage(null);
    setFormInlineStyleDescription(null);
  };

  const handleCreateTemplate = async () => {
    if (!formName.trim() || !formInstructions.trim()) {
      setErrorMsg(isArabic ? 'الاسم وهيكل القالب مطلوبان!' : 'Name and structure instructions are required!');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const response = await axios.post('/api/templates', {
        name: formName,
        description: formDescription,
        language: formLanguage,
        structure_instructions: formInstructions,
        style_image: formStyleImage,
        style_description: formStyleDescription,
        inline_style_image: formInlineStyleImage,
        inline_style_description: formInlineStyleDescription
      });

      setSuccessMsg(isArabic ? 'تم إضافة قالب المقال الجديد بنجاح!' : 'New article template added successfully!');
      addLog('success', `New template created: ${formName}`, 'Template Manager');
      setIsCreating(false);
      await fetchTemplates(response.data?.id);
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || (isArabic ? 'فشل إضافة القالب الجديد' : 'Failed to create template'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTemplate = async (id: number, name: string) => {
    if (!window.confirm(isArabic ? `هل أنت متأكد من حذف القالب "${name}"؟` : `Are you sure you want to delete template "${name}"?`)) {
      return;
    }

    try {
      await axios.delete(`/api/templates/${id}`);
      setSuccessMsg(isArabic ? 'تم حذف القالب بنجاح' : 'Template deleted successfully');
      addLog('warning', `Template deleted: ${name}`, 'Template Manager');
      
      if (selectedTemplate?.id === id) {
        setSelectedTemplate(null);
      }
      await fetchTemplates();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.error || (isArabic ? 'فشل حذف القالب' : 'Failed to delete template'));
    }
  };

  return (
    <div className="space-y-6">
      {/* Title block */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-indigo-500" />
            {isArabic ? 'قوالب المقالات للذكاء الاصطناعي' : 'AI Article Templates'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isArabic 
              ? 'قم بإنشاء وتعديل وإدارة هياكل المقالات المخصصة التي يستخدمها نموذج الذكاء الاصطناعي لصياغة المقالات.'
              : 'Create, edit, and manage custom layout structures utilized by the AI writing engine.'}
          </p>
        </div>
        
        <button
          onClick={handleStartCreate}
          className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-md shadow-indigo-500/10 cursor-pointer transition-all"
        >
          <Plus className="h-4 w-4" />
          <span>{isArabic ? 'إضافة قالب جديد' : 'Add New Template'}</span>
        </button>
      </div>

      {/* Notifications */}
      <AnimatePresence mode="wait">
        {errorMsg && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-3.5 bg-rose-50 dark:bg-rose-950/15 border border-rose-200/50 dark:border-rose-900/30 text-rose-700 dark:text-rose-400 text-xs rounded-xl flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button onClick={() => setErrorMsg(null)} className="text-rose-400 hover:text-rose-600">
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}

        {successMsg && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-3.5 bg-emerald-50 dark:bg-emerald-950/15 border border-emerald-200/50 dark:border-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-xs rounded-xl flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button onClick={() => setSuccessMsg(null)} className="text-emerald-400 hover:text-emerald-600">
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main split grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left pane: Template List (5/12 cols) */}
        <div className="lg:col-span-5 space-y-3">
          <div className="bg-white dark:bg-[#020617] border border-slate-200 dark:border-slate-850 rounded-2xl overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-100 dark:border-slate-850 bg-slate-50/50 dark:bg-slate-900/20">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {isArabic ? 'القوالب المتاحة' : 'Available Templates'}
              </h3>
            </div>

            {loading ? (
              <div className="p-12 flex flex-col items-center justify-center gap-3">
                <RefreshCw className="h-6 w-6 text-indigo-500 animate-spin" />
                <span className="text-xs text-slate-400 font-medium">
                  {isArabic ? 'جاري تحميل قائمة القوالب...' : 'Loading templates list...'}
                </span>
              </div>
            ) : templates.length === 0 ? (
              <div className="p-12 text-center text-slate-400 dark:text-slate-500 text-xs font-medium">
                {isArabic ? 'لا توجد قوالب معرفة بعد' : 'No templates defined yet.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-850">
                {templates.map((template) => {
                  const isSelected = selectedTemplate?.id === template.id;
                  return (
                    <div
                      key={template.id}
                      onClick={() => handleSelectTemplate(template)}
                      className={`p-4 flex items-start justify-between gap-3 cursor-pointer transition-all ${
                        isSelected 
                          ? 'bg-indigo-50/40 dark:bg-slate-900/50 border-l-4 border-indigo-500' 
                          : 'hover:bg-slate-50/50 dark:hover:bg-slate-900/20 border-l-4 border-transparent'
                      }`}
                    >
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-slate-900 dark:text-white text-xs leading-snug">
                            {template.name}
                          </h4>
                          
                          {template.isSystem ? (
                            <span className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-bold">
                              {isArabic ? 'نظامي' : 'System'}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold">
                              {isArabic ? 'مخصص' : 'Custom'}
                            </span>
                          )}

                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-bold">
                            <Languages className="h-2.5 w-2.5" />
                            <span>{template.language.toUpperCase()}</span>
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                          {template.description || (isArabic ? 'لا يوجد وصف متاح.' : 'No description provided.')}
                        </p>
                      </div>

                      {!template.isSystem && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteTemplate(template.id, template.name);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-all cursor-pointer"
                          title={isArabic ? 'حذف القالب' : 'Delete Template'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Info Box */}
          <div className="p-4 bg-indigo-50/20 dark:bg-indigo-950/5 border border-indigo-500/10 dark:border-indigo-500/20 rounded-2xl flex items-start gap-3">
            <Info className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h5 className="font-bold text-slate-800 dark:text-white text-xs">
                {isArabic ? 'استخدام موجهات الهيكل المخصصة' : 'Custom Structure Prompting'}
              </h5>
              <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
                {isArabic 
                  ? 'هيكل القالب يوجه الذكاء الاصطناعي لكتابة أجزاء محددة كالعناوين ومستويات الدعم/المقاومة. استخدم متغيرات مثل [title] و [subtitle] و [body] لتحديد المخرجات، ولا تضع فاصل المقالات "---" داخله.'
                  : 'Structure instructions tell the AI how to format outputs like support/resistance levels. Ensure you instruct the AI on headlines, placeholders like [inline_image_1], and never use article separators "---".'}
              </p>
            </div>
          </div>
        </div>

        {/* Right pane: Content View / Create / Edit (7/12 cols) */}
        <div className="lg:col-span-7">
          <AnimatePresence mode="wait">
            {isCreating ? (
              /* CREATE TEMPLATE FORM */
              <motion.div
                key="create-form"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                className="bg-white dark:bg-[#020617] border border-slate-200 dark:border-slate-850 rounded-2xl p-6 space-y-4 shadow-xs"
              >
                <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-850">
                  <div className="flex items-center gap-2">
                    <Plus className="h-5 w-5 text-indigo-500" />
                    <h2 className="font-black text-slate-900 dark:text-white text-sm">
                      {isArabic ? 'إضافة قالب مقال مخصص' : 'Create Custom Article Template'}
                    </h2>
                  </div>
                  <button onClick={handleCancelCreate} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-4">
                  {/* Name field */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {isArabic ? 'اسم القالب:' : 'Template Name:'}
                    </label>
                    <input
                      type="text"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder={isArabic ? 'مثال: التقرير التحليلي الفاخر' : 'e.g. Premium Analytical Brief'}
                      className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 font-semibold text-xs transition-colors"
                    />
                  </div>

                  {/* Description field */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {isArabic ? 'وصف القالب:' : 'Template Description:'}
                    </label>
                    <input
                      type="text"
                      value={formDescription}
                      onChange={(e) => setFormDescription(e.target.value)}
                      placeholder={isArabic ? 'وصف مختصر لاستخدامات القالب...' : 'Short description summarizing the template context...'}
                      className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 text-xs transition-colors"
                    />
                  </div>

                  {/* Language & Style selectors */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        {isArabic ? 'لغة المقال:' : 'Article Language:'}
                      </label>
                      <select
                        value={formLanguage}
                        onChange={(e) => setFormLanguage(e.target.value)}
                        className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 text-xs font-bold transition-colors"
                      >
                        <option value="ar">{isArabic ? 'العربية' : 'Arabic'}</option>
                        <option value="en">{isArabic ? 'الإنجليزية' : 'English'}</option>
                      </select>
                    </div>
                  </div>

                  {/* Structure instructions text-area */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {isArabic ? 'تعليمات هيكل المقال التفصيلية (موجه الذكاء الاصطناعي):' : 'Detailed Structure Instructions (AI Prompt):'}
                    </label>
                    <textarea
                      value={formInstructions}
                      onChange={(e) => setFormInstructions(e.target.value)}
                      rows={14}
                      placeholder={isArabic ? 'اكتب تعليمات الهيكل التفصيلية للذكاء الاصطناعي هنا...' : 'Write the structure guidelines for the AI here...'}
                      className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 font-mono text-xs leading-relaxed transition-colors"
                    />
                    <span className="text-[10px] text-slate-400 block leading-normal mt-1">
                      {isArabic 
                        ? 'تنبيه هام: تجنب إضافة علامة "---" داخل القالب حتى لا يتعطل معالج المقالات.' 
                        : 'Crucial: Avoid using "---" dividers within templates to prevent breaks in parser workflows.'}
                    </span>
                  </div>

                  {/* Reference Style Image Section */}
                  <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-850">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Cover Style Image */}
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                          <Sparkles className="h-4 w-4 text-indigo-500" />
                          <span>{isArabic ? 'صورة نمط غلاف المقال:' : 'Cover Image Reference Style:'}</span>
                        </div>
                        
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
                          {isArabic 
                            ? 'نمط الصورة الخارجية لغلاف المقال الرئيسي.' 
                            : 'Artistic style for the main cover image.'}
                        </p>

                        {analyzingStyle ? (
                          <div className="w-full p-6 border border-dashed border-indigo-300 dark:border-indigo-900 rounded-2xl bg-indigo-50/10 dark:bg-indigo-950/5 flex flex-col items-center justify-center gap-2">
                            <RefreshCw className="h-5 w-5 text-indigo-500 animate-spin" />
                            <span className="text-[10px] text-indigo-500 font-bold animate-pulse text-center">
                              {isArabic ? 'جاري التحليل...' : 'Analyzing cover style...'}
                            </span>
                          </div>
                        ) : formStyleImage ? (
                          <div className="space-y-2 p-3 border border-slate-200 dark:border-slate-850 rounded-2xl bg-slate-50 dark:bg-slate-900/40">
                            <div className="relative aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-slate-750 shadow-xs">
                              <img 
                                src={formStyleImage} 
                                alt="Style reference preview" 
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setFormStyleImage(null);
                                  setFormStyleDescription(null);
                                }}
                                className="absolute top-2 right-2 p-1 bg-rose-500 hover:bg-rose-600 text-white rounded-full shadow-md cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <textarea
                              value={formStyleDescription || ''}
                              onChange={(e) => setFormStyleDescription(e.target.value)}
                              rows={2}
                              className="w-full p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none text-slate-700 dark:text-slate-300 focus:border-indigo-500 font-medium text-[11px] leading-normal transition-colors"
                              placeholder={isArabic ? 'النمط المستخرج للغلاف...' : 'Extracted style...'}
                            />
                          </div>
                        ) : (
                          <div
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => handleStyleImageUpload(e, false)}
                            className="w-full p-6 border-2 border-dashed border-slate-200 dark:border-slate-850 hover:border-indigo-400/50 dark:hover:border-indigo-500/30 rounded-2xl bg-slate-50 dark:bg-slate-900/10 flex flex-col items-center justify-center gap-2 cursor-pointer transition-all relative"
                          >
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleStyleImageUpload(e, false)}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                            />
                            <UploadCloud className="h-5 w-5 text-indigo-500" />
                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 text-center">
                              {isArabic ? 'اسحب أو اضغط لرفع نمط الغلاف' : 'Drag or click to upload cover style'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-850">
                  <button
                    onClick={handleCancelCreate}
                    className="px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    {isArabic ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    onClick={handleCreateTemplate}
                    disabled={submitting}
                    className="flex items-center gap-1.5 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer transition-all"
                  >
                    {submitting ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>{isArabic ? 'حفظ وإضافة القالب' : 'Save & Add Template'}</span>
                  </button>
                </div>
              </motion.div>
            ) : isEditing ? (
              /* EDIT TEMPLATE FORM */
              <motion.div
                key="edit-form"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                className="bg-white dark:bg-[#020617] border border-slate-200 dark:border-slate-850 rounded-2xl p-6 space-y-4 shadow-xs"
              >
                <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-850">
                  <div className="flex items-center gap-2">
                    <Edit3 className="h-5 w-5 text-indigo-500" />
                    <h2 className="font-black text-slate-900 dark:text-white text-sm">
                      {isArabic ? `تعديل القالب: ${selectedTemplate?.name}` : `Edit Template: ${selectedTemplate?.name}`}
                    </h2>
                  </div>
                  <button onClick={handleCancelEdit} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-4">
                  {/* Name field */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {isArabic ? 'اسم القالب:' : 'Template Name:'}
                    </label>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      disabled={selectedTemplate?.isSystem}
                      className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 font-semibold text-xs transition-colors disabled:opacity-55"
                    />
                    {selectedTemplate?.isSystem && (
                      <span className="text-[10px] text-slate-400 block">
                        {isArabic ? 'ملاحظة: لا يمكن تعديل اسم القوالب النظامية.' : 'Note: System template names cannot be changed.'}
                      </span>
                    )}
                  </div>

                  {/* Description field */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {isArabic ? 'وصف القالب:' : 'Template Description:'}
                    </label>
                    <input
                      type="text"
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 text-xs transition-colors"
                    />
                  </div>

                  {/* Language selectors */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        {isArabic ? 'لغة المقال:' : 'Article Language:'}
                      </label>
                      <select
                        value={editLanguage}
                        onChange={(e) => setEditLanguage(e.target.value)}
                        className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 text-xs font-bold transition-colors"
                      >
                        <option value="ar">{isArabic ? 'العربية' : 'Arabic'}</option>
                        <option value="en">{isArabic ? 'الإنجليزية' : 'English'}</option>
                      </select>
                    </div>
                  </div>

                  {/* Structure instructions text-area */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {isArabic ? 'تعليمات هيكل المقال التفصيلية (موجه الذكاء الاصطناعي):' : 'Detailed Structure Instructions (AI Prompt):'}
                    </label>
                    <textarea
                      value={editInstructions}
                      onChange={(e) => setEditInstructions(e.target.value)}
                      rows={14}
                      className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 font-mono text-xs leading-relaxed transition-colors"
                    />
                    <span className="text-[10px] text-slate-400 block leading-normal mt-1">
                      {isArabic 
                        ? 'تنبيه هام: تجنب إضافة علامة "---" داخل القالب حتى لا يتعطل معالج المقالات.' 
                        : 'Crucial: Avoid using "---" dividers within templates to prevent breaks in parser workflows.'}
                    </span>
                  </div>

                  {/* Reference Style Image Section */}
                  <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-850">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Cover Style Image */}
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                          <Sparkles className="h-4 w-4 text-indigo-500" />
                          <span>{isArabic ? 'صورة نمط غلاف المقال:' : 'Cover Image Reference Style:'}</span>
                        </div>
                        
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
                          {isArabic 
                            ? 'نمط الصورة الخارجية لغلاف المقال الرئيسي.' 
                            : 'Artistic style for the main cover image.'}
                        </p>

                        {analyzingStyle ? (
                          <div className="w-full p-6 border border-dashed border-indigo-300 dark:border-indigo-900 rounded-2xl bg-indigo-50/10 dark:bg-indigo-950/5 flex flex-col items-center justify-center gap-2">
                            <RefreshCw className="h-5 w-5 text-indigo-500 animate-spin" />
                            <span className="text-[10px] text-indigo-500 font-bold animate-pulse text-center">
                              {isArabic ? 'جاري التحليل...' : 'Analyzing cover style...'}
                            </span>
                          </div>
                        ) : editStyleImage ? (
                          <div className="space-y-2 p-3 border border-slate-200 dark:border-slate-850 rounded-2xl bg-slate-50 dark:bg-slate-900/40">
                            <div className="relative aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-slate-750 shadow-xs">
                              <img 
                                src={editStyleImage} 
                                alt="Style reference preview" 
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setEditStyleImage(null);
                                  setEditStyleDescription(null);
                                }}
                                className="absolute top-2 right-2 p-1 bg-rose-500 hover:bg-rose-600 text-white rounded-full shadow-md cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <textarea
                              value={editStyleDescription || ''}
                              onChange={(e) => setEditStyleDescription(e.target.value)}
                              rows={2}
                              className="w-full p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none text-slate-700 dark:text-slate-300 focus:border-indigo-500 font-medium text-[11px] leading-normal transition-colors"
                              placeholder={isArabic ? 'النمط المستخرج للغلاف...' : 'Extracted style...'}
                            />
                          </div>
                        ) : (
                          <div
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => handleStyleImageUpload(e, true)}
                            className="w-full p-6 border-2 border-dashed border-slate-200 dark:border-slate-850 hover:border-indigo-400/50 dark:hover:border-indigo-500/30 rounded-2xl bg-slate-50 dark:bg-slate-900/10 flex flex-col items-center justify-center gap-2 cursor-pointer transition-all relative"
                          >
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleStyleImageUpload(e, true)}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                            />
                            <UploadCloud className="h-5 w-5 text-indigo-500" />
                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 text-center">
                              {isArabic ? 'اسحب أو اضغط لرفع نمط الغلاف' : 'Drag or click to upload cover style'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-850">
                  <button
                    onClick={handleCancelEdit}
                    className="px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    {isArabic ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    onClick={handleSaveEdit}
                    disabled={submitting}
                    className="flex items-center gap-1.5 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer transition-all"
                  >
                    {submitting ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>{isArabic ? 'حفظ التغييرات' : 'Save Changes'}</span>
                  </button>
                </div>
              </motion.div>
            ) : selectedTemplate ? (
              /* TEMPLATE VIEW PANEL */
              <motion.div
                key="view-panel"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className="bg-white dark:bg-[#020617] border border-slate-200 dark:border-slate-850 rounded-2xl overflow-hidden shadow-xs"
              >
                {/* Header */}
                <div className="p-6 border-b border-slate-100 dark:border-slate-850 flex justify-between items-start gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-black text-slate-900 dark:text-white text-base leading-snug">
                        {selectedTemplate.name}
                      </h2>
                      {selectedTemplate.isSystem ? (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                          {isArabic ? 'نظامي' : 'System Template'}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold uppercase tracking-wider">
                          {isArabic ? 'قالب مخصص' : 'Custom Template'}
                        </span>
                      )}

                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                        {isArabic ? 'اللغة:' : 'Language:'} {selectedTemplate.language.toUpperCase()}
                      </span>
                    </div>
                    
                    <p className="text-slate-500 dark:text-slate-400 text-xs">
                      {selectedTemplate.description || (isArabic ? 'لا يوجد وصف.' : 'No description provided.')}
                    </p>
                  </div>

                  <button
                    onClick={handleStartEdit}
                    className="flex items-center gap-1 px-3 py-2 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl text-slate-600 dark:text-slate-350 text-xs font-bold transition-all cursor-pointer bg-slate-50/50 dark:bg-slate-900/40"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-indigo-500" />
                    <span>{isArabic ? 'تعديل هيكل القالب' : 'Edit Structure'}</span>
                  </button>
                </div>

                {/* Style image preview and description inside view panel */}
                {selectedTemplate.style_image && (
                  <div className="mx-6 mt-4">
                    {/* Cover Style */}
                    <div className="p-4 border border-indigo-100/50 dark:border-indigo-950/30 rounded-2xl bg-indigo-50/10 dark:bg-indigo-950/5 grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="relative aspect-video rounded-xl overflow-hidden border border-indigo-100/20 dark:border-indigo-950/20 sm:col-span-1 shadow-xs">
                        <img 
                          src={selectedTemplate.style_image} 
                          alt="Cover style" 
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-2 flex flex-col justify-center">
                        <div className="flex items-center gap-1">
                          <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                          <span className="font-extrabold text-indigo-500 text-[9px] uppercase tracking-wider">
                            {isArabic ? 'نمط الغلاف:' : 'Cover Image Style:'}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed italic line-clamp-3">
                          "{selectedTemplate.style_description}"
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Structure code block */}
                <div className="p-6 space-y-3">
                  <div className="flex items-center gap-1.5 text-slate-400 font-mono text-[10px] font-bold uppercase tracking-wider">
                    <FileText className="h-3.5 w-3.5 text-slate-400" />
                    <span>{isArabic ? 'مخطط هيكل المقال (تعليمات التوليد):' : 'Article Layout Blueprint (Generation Instructions):'}</span>
                  </div>

                  <div className="w-full max-h-[460px] overflow-y-auto p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-850 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {selectedTemplate.structure_instructions}
                  </div>
                </div>
              </motion.div>
            ) : (
              <div className="p-12 text-center text-slate-400 dark:text-slate-500 text-xs font-medium">
                {isArabic ? 'يرجى اختيار قالب من القائمة الجانبية لعرض تفاصيله.' : 'Select a template from the list to display details.'}
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

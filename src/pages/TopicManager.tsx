/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import axios from 'axios';
import { 
  List, 
  Plus, 
  Edit2, 
  Trash2, 
  ArrowUp, 
  ArrowDown, 
  RotateCcw, 
  AlertCircle, 
  CheckCircle2, 
  FileText, 
  Tag, 
  SlidersHorizontal,
  Search,
  Check,
  Clock,
  HelpCircle
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface Topic {
  id: number;
  title: string;
  category: string;
  sortOrder: number;
  promptOverride: string | null;
  completed: number;
}

export default function TopicManager() {
  const { language, t } = useApp();
  const isArabic = language === 'ar';

  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Form states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    category: 'Market Analysis',
    promptOverride: ''
  });

  // Load topics
  const fetchTopics = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/topics');
      setTopics(res.data);
      setError(null);
    } catch (err: any) {
      console.error(err);
      setError(isArabic ? 'فشل في تحميل المواضيع.' : 'Failed to fetch topics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTopics();
  }, []);

  const handleOpenAdd = () => {
    setEditingTopic(null);
    setFormData({
      title: '',
      category: 'Market Analysis',
      promptOverride: ''
    });
    setIsFormOpen(true);
  };

  const handleOpenEdit = (topic: Topic) => {
    setEditingTopic(topic);
    setFormData({
      title: topic.title,
      category: topic.category,
      promptOverride: topic.promptOverride || ''
    });
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      setError(isArabic ? 'يرجى إدخال عنوان الموضوع.' : 'Topic title is required.');
      return;
    }

    try {
      const payload = {
        title: formData.title.trim(),
        category: formData.category,
        promptOverride: formData.promptOverride.trim() || null
      };

      if (editingTopic) {
        await axios.put(`/api/topics/${editingTopic.id}`, payload);
        showSuccess(isArabic ? 'تم تحديث الموضوع بنجاح.' : 'Topic updated successfully.');
      } else {
        await axios.post('/api/topics', payload);
        showSuccess(isArabic ? 'تم إضافة الموضوع بنجاح.' : 'Topic added successfully.');
      }

      setIsFormOpen(false);
      fetchTopics();
    } catch (err: any) {
      console.error(err);
      setError(isArabic ? 'فشل في حفظ الموضوع.' : 'Failed to save topic.');
    }
  };

  const handleDelete = async (id: number) => {
    const confirmMsg = isArabic 
      ? 'هل أنت متأكد من حذف هذا الموضوع؟' 
      : 'Are you sure you want to delete this topic?';
    if (!window.confirm(confirmMsg)) return;

    try {
      await axios.delete(`/api/topics/${id}`);
      showSuccess(isArabic ? 'تم حذف الموضوع بنجاح.' : 'Topic deleted successfully.');
      fetchTopics();
    } catch (err: any) {
      console.error(err);
      setError(isArabic ? 'فشل في حذف الموضوع.' : 'Failed to delete topic.');
    }
  };

  const handleMoveUp = async (id: number) => {
    try {
      await axios.post(`/api/topics/${id}/up`);
      fetchTopics();
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleMoveDown = async (id: number) => {
    try {
      await axios.post(`/api/topics/${id}/down`);
      fetchTopics();
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleResetCompleted = async () => {
    const confirmMsg = isArabic 
      ? 'هل أنت متأكد من إعادة تعيين حالات اكتمال جميع المواضيع لهذه الدورة؟' 
      : 'Are you sure you want to reset completion states for all topics?';
    if (!window.confirm(confirmMsg)) return;

    try {
      await axios.post('/api/topics/reset');
      showSuccess(isArabic ? 'تم إعادة تعيين الحالات بنجاح.' : 'Completion states reset successfully.');
      fetchTopics();
    } catch (err: any) {
      console.error(err);
      setError(isArabic ? 'فشل في إعادة التعيين.' : 'Failed to reset completion states.');
    }
  };

  const showSuccess = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 4000);
  };

  // Filter topics
  const filteredTopics = topics.filter(t => 
    t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const completedCount = topics.filter(t => t.completed === 1).length;
  const pendingCount = topics.length - completedCount;

  return (
    <div className={`p-6 max-w-7xl mx-auto space-y-6 ${isArabic ? 'rtl' : 'ltr'}`}>
      
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-md">
              <List className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {isArabic ? 'إدارة المواضيع (Topic Manager)' : 'Topic Manager'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isArabic 
                  ? 'قم بإدارة المواضيع والتعليمات المخصصة التي يكتب المحرك عنها.' 
                  : 'Manage specific editorial topics, custom prompts, and categories.'}
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={handleResetCompleted}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {isArabic ? 'إعادة ضبط حالات الاكتمال' : 'Reset Cycles Completed'}
          </button>
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow transition"
          >
            <Plus className="h-3.5 w-3.5" />
            {isArabic ? 'إضافة موضوع جديد' : 'Add New Topic'}
          </button>
        </div>
      </div>

      {/* FEEDBACK BANNER */}
      <AnimatePresence>
        {error && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-3.5 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-lg flex items-center gap-2.5 text-xs text-red-650 dark:text-red-400"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </motion.div>
        )}
        {success && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-3.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 rounded-lg flex items-center gap-2.5 text-xs text-emerald-650 dark:text-emerald-400"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* STATISTICS METRICS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
              {isArabic ? 'إجمالي المواضيع' : 'Total Topics'}
            </span>
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {topics.length}
            </span>
          </div>
          <div className="h-10 w-10 bg-blue-50 dark:bg-blue-950/40 rounded-lg flex items-center justify-center text-blue-600">
            <List className="h-5 w-5" />
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
              {isArabic ? 'مكتملة في الدورة الحالية' : 'Completed In Cycle'}
            </span>
            <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {completedCount}
            </span>
          </div>
          <div className="h-10 w-10 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg flex items-center justify-center text-emerald-600">
            <Check className="h-5 w-5" />
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
              {isArabic ? 'قيد الانتظار' : 'Pending Queue'}
            </span>
            <span className="text-2xl font-bold text-amber-500">
              {pendingCount}
            </span>
          </div>
          <div className="h-10 w-10 bg-amber-50 dark:bg-amber-950/40 rounded-lg flex items-center justify-center text-amber-500">
            <Clock className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* FILTER SEARCH BAR */}
      <div className="bg-white dark:bg-[#1E293B] p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-3">
        <Search className="h-4.5 w-4.5 text-slate-400 shrink-0" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={isArabic ? 'ابحث في العناوين أو الفئات...' : 'Search topic titles or categories...'}
          className="bg-transparent text-sm w-full outline-none text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500"
        />
      </div>

      {/* TOPICS TABLE CARD */}
      <div className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-12 text-center text-slate-500 text-xs">
              {isArabic ? 'جاري تحميل المواضيع...' : 'Loading editorial topics...'}
            </div>
          ) : filteredTopics.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center gap-3">
              <HelpCircle className="h-8 w-8 text-slate-300" />
              <span>{isArabic ? 'لا توجد مواضيع متاحة. أضف موضوعاً للبدء.' : 'No topics found. Add a topic to get started.'}</span>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4 font-bold">{isArabic ? 'الترتيب' : 'Order'}</th>
                  <th className="py-3 px-4 font-bold">{isArabic ? 'العنوان' : 'Topic Title'}</th>
                  <th className="py-3 px-4 font-bold">{isArabic ? 'الفئة' : 'Category'}</th>
                  <th className="py-3 px-4 font-bold">{isArabic ? 'تخصيص المطالبة' : 'Prompt Override'}</th>
                  <th className="py-3 px-4 font-bold">{isArabic ? 'حالة الدورة' : 'Cycle Status'}</th>
                  <th className="py-3 px-4 text-center font-bold">{isArabic ? 'خيارات الترتيب' : 'Sort Reorder'}</th>
                  <th className="py-3 px-4 text-right font-bold">{isArabic ? 'إجراءات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTopics.map((topic, idx) => (
                  <tr 
                    key={topic.id} 
                    className="hover:bg-slate-50/50 dark:hover:bg-[#020617]/20 transition text-slate-700 dark:text-slate-300"
                  >
                    {/* Order */}
                    <td className="py-3.5 px-4 font-mono text-[10px] text-slate-400 dark:text-slate-500">
                      #{topic.sortOrder}
                    </td>
                    
                    {/* Title */}
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white max-w-xs md:max-w-md truncate">
                        {topic.title}
                      </div>
                    </td>

                    {/* Category */}
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                        <Tag className="h-3 w-3 shrink-0" />
                        {topic.category}
                      </span>
                    </td>

                    {/* Prompt Override Indicator */}
                    <td className="py-3.5 px-4">
                      {topic.promptOverride ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 dark:bg-violet-950/30 text-violet-650 dark:text-violet-400 font-medium">
                          <SlidersHorizontal className="h-3 w-3 shrink-0" />
                          {isArabic ? 'تخصيص نشط' : 'Custom Active'}
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-600">
                          {isArabic ? 'تلقائي (افتراضي)' : 'Standard Fallback'}
                        </span>
                      )}
                    </td>

                    {/* Completion status */}
                    <td className="py-3.5 px-4">
                      {topic.completed === 1 ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 font-semibold text-[10px]">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-600"></span>
                          {isArabic ? 'مكتمل' : 'Completed'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-150 dark:bg-slate-800 text-slate-500 font-semibold text-[10px]">
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-400"></span>
                          {isArabic ? 'قيد الانتظار' : 'Pending'}
                        </span>
                      )}
                    </td>

                    {/* Sort buttons */}
                    <td className="py-3.5 px-4 text-center">
                      <div className="flex justify-center items-center gap-1.5">
                        <button
                          disabled={idx === 0}
                          onClick={() => handleMoveUp(topic.id)}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent text-slate-500"
                          title="Move Up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          disabled={idx === filteredTopics.length - 1}
                          onClick={() => handleMoveDown(topic.id)}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent text-slate-500"
                          title="Move Down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEdit(topic)}
                          className="p-1.5 bg-slate-50 dark:bg-slate-850 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded border border-slate-200 dark:border-slate-800 transition"
                          title="Edit"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(topic.id)}
                          className="p-1.5 bg-red-50 dark:bg-red-950/10 hover:bg-red-100 dark:hover:bg-red-950/30 text-red-650 dark:text-red-400 border border-red-200/50 dark:border-red-900/40 rounded transition"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* DIALOG ADD/EDIT MODAL OVERLAY */}
      <AnimatePresence>
        {isFormOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-xl overflow-hidden shadow-xl"
            >
              {/* Modal header */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F172A] flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white text-sm">
                  {editingTopic 
                    ? (isArabic ? 'تعديل الموضوع' : 'Edit Topic') 
                    : (isArabic ? 'إضافة موضوع جديد' : 'Add New Topic')}
                </span>
                <button 
                  onClick={() => setIsFormOpen(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 text-lg font-bold"
                >
                  &times;
                </button>
              </div>

              {/* Form body */}
              <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
                
                {/* Topic Title */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    {isArabic ? 'عنوان الموضوع / التركيز الأساسي' : 'Topic Title / Main Focus Focus'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder={isArabic ? 'مثال: Bitcoin approaches golden cross pattern on daily charts' : 'e.g., Bitcoin golden cross on 200 EMA charts'}
                    className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none text-slate-800 dark:text-slate-150 focus:border-emerald-500"
                  />
                  <span className="text-[10px] text-slate-400 block">
                    {isArabic 
                      ? 'سيقوم الذكاء الاصطناعي ببناء المقال بالكامل حول هذا العنوان المحدد وتضمين تحليلات للعملة المذكورة فيه.' 
                      : 'The AI will build the complete market update centering strictly on this specific title/focus instruction.'}
                  </span>
                </div>

                {/* Category Selection */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    {isArabic ? 'الفئة (Category)' : 'Category'}
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none text-slate-800 dark:text-slate-150 focus:border-emerald-500"
                  >
                    <option value="Market Analysis">{isArabic ? 'تحليل السوق (Market Analysis)' : 'Market Analysis'}</option>
                    <option value="Technical Analysis">{isArabic ? 'التحليل الفني (Technical Analysis)' : 'Technical Analysis'}</option>
                    <option value="Fundamental Analysis">{isArabic ? 'التحليل الأساسي (Fundamental Analysis)' : 'Fundamental Analysis'}</option>
                    <option value="Crypto News">{isArabic ? 'أخبار الكريبتو (Crypto News)' : 'Crypto News'}</option>
                    <option value="Macro Outlook">{isArabic ? 'نظرة عامة كلية (Macro Outlook)' : 'Macro Outlook'}</option>
                  </select>
                </div>

                {/* Prompt Override (Optional) */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block flex items-center justify-between">
                    <span>{isArabic ? 'تعليمات مخصصة (تجاوز المطالبة الافتراضية - اختياري)' : 'Prompt Override (Optional)'}</span>
                    <span className="text-[10px] font-normal text-slate-400">
                      {isArabic ? 'فارغ للاستخدام الافتراضي' : 'Blank for standard default'}
                    </span>
                  </label>
                  <textarea
                    value={formData.promptOverride}
                    onChange={(e) => setFormData({ ...formData, promptOverride: e.target.value })}
                    rows={4}
                    placeholder={isArabic 
                      ? 'اكتب مطالبات مخصصة للموديل لتعديل سلوك الكتابة لهذا الموضوع فقط.' 
                      : 'Provide custom prompt directives to override default prompt template for this topic only.'}
                    className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none text-slate-800 dark:text-slate-150 focus:border-emerald-500 font-mono"
                  />
                  <span className="text-[10px] text-slate-400 block">
                    {isArabic 
                      ? 'يمكنك استخدام المتغيرات مثل {{coin}} أو {{price}} للتعويض التلقائي.' 
                      : 'You can use placeholder variables such as {{coin}} or {{price}} for dynamic mapping.'}
                  </span>
                </div>

                {/* Buttons */}
                <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-semibold"
                  >
                    {isArabic ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold shadow"
                  >
                    {isArabic ? 'حفظ وموافق' : 'Save Topic'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}

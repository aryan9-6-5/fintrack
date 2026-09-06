'use client';

import React, { useState, useEffect, useRef } from 'react';
import { api, CreateTransactionRequest, Transaction } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { parseMultipleNaturalLanguageTransactions, ParsedTransactionDraft } from '@/lib/nlpParser';
import { 
  X, 
  Plus, 
  AlertCircle, 
  ArrowUpRight, 
  ArrowDownRight, 
  Sparkles, 
  Upload, 
  FileText, 
  Check, 
  Trash2,
  Images,
  Layers,
  ArrowRight
} from 'lucide-react';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (tx: Transaction) => void;
  userAverage?: number;
  draftItems: ParsedTransactionDraft[];
  setDraftItems: React.Dispatch<React.SetStateAction<ParsedTransactionDraft[]>>;
}

const CATEGORIES = [
  'Food & Groceries',
  'Housing & Rent',
  'Utilities',
  'Transport',
  'Entertainment',
  'Healthcare',
  'Travel',
  'Tech',
  'Salary',
  'Other'
];

export default function TransactionModal({ 
  isOpen, 
  onClose, 
  onCreated, 
  userAverage = 0,
  draftItems,
  setDraftItems
}: TransactionModalProps) {
  const { success, warning, error: toastError } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Active Mode: 'MANUAL' | 'SMART' | 'REVIEW'
  const [activeTab, setActiveTab] = useState<'MANUAL' | 'SMART' | 'REVIEW'>('MANUAL');

  // Manual Form States
  const [type, setType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  
  // Smart Entry States (supports multiple lines & multiple images)
  const [smartInputText, setSmartInputText] = useState('');
  const [receiptFiles, setReceiptFiles] = useState<File[]>([]);
  const [isExtracting, setIsExtracting] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset form when modal opens
  useEffect(() => {
    if (isOpen) {
      setError(null);
      setIsSubmitting(false);
      setIsExtracting(false);
      if (draftItems.length > 0) {
        setActiveTab('REVIEW');
      } else {
        setActiveTab('MANUAL');
      }
    }
  }, [isOpen]);



  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const numAmount = parseFloat(amount) || 0;
  // Human-centric Unusual Expense detection
  const isUnusualExpense = type === 'EXPENSE' && userAverage > 0 && numAmount >= userAverage * 3;

  const setDateToday = () => setDate(new Date().toISOString().split('T')[0]);
  const setDateYesterday = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    setDate(d.toISOString().split('T')[0]);
  };

  // Multiple File Selection
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      setReceiptFiles((prev) => [...prev, ...files]);
    }
  };

  const removeReceiptFile = (index: number) => {
    setReceiptFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // Smart Entry: Run Extraction on multi-line text and/or multiple receipts
  const handleExtractSmartInput = async () => {
    if (!smartInputText.trim() && receiptFiles.length === 0) {
      setError('Please enter transaction details or select receipts.');
      return;
    }

    setError(null);
    setIsExtracting(true);

    try {
      // Convert all files to base64
      const imagesBase64: string[] = [];
      for (const file of receiptFiles) {
        const b64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
        imagesBase64.push(b64);
      }

      // Try Groq API route
      const res = await fetch('/api/smart-extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: smartInputText.trim(),
          imagesBase64
        })
      });

      const resData = await res.json().catch(() => null);

      if (res.ok && resData?.success && Array.isArray(resData?.transactions) && resData.transactions.length > 0) {
        const items: ParsedTransactionDraft[] = resData.transactions.map((t: any) => {
          const amt = (t.amount !== null && t.amount !== undefined && !isNaN(Number(t.amount)) && Number(t.amount) > 0) ? Number(t.amount) : undefined;
          const dt = t.date && typeof t.date === 'string' && t.date.trim().length > 0 ? t.date.trim() : '';
          const hasMissingAmt = !amt;
          const hasMissingDt = !dt;

          return {
            id: Math.random().toString(36).substring(2, 9),
            amount: amt,
            type: t.type === 'INCOME' ? 'INCOME' : 'EXPENSE',
            category: t.category || 'Other',
            description: t.description || 'Transaction',
            date: dt,
            isUncertain: t.isUncertain || hasMissingAmt || hasMissingDt,
            uncertaintyReason: hasMissingAmt && hasMissingDt 
              ? 'Amount & Date missing — please specify' 
              : hasMissingAmt 
              ? 'Amount not detected — please enter' 
              : hasMissingDt 
              ? 'Date not specified — please pick date' 
              : null
          };
        });
        setDraftItems((prev) => [...prev, ...items]);
        setSmartInputText('');
        setReceiptFiles([]);
        setActiveTab('REVIEW');
        setIsExtracting(false);
        return;
      }
    } catch {
      // Fallback seamlessly to local multi-line parser
    } finally {
      setIsExtracting(false);
    }

    // Client-side multi-line parsing fallback
    const rawLines = [
      smartInputText.trim(),
      ...receiptFiles.map((f) => `Receipt: ${f.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ')}`)
    ].filter(Boolean).join('\n');

    const drafts = parseMultipleNaturalLanguageTransactions(rawLines);
    if (drafts.length > 0) {
      setDraftItems((prev) => [...prev, ...drafts]);
      setSmartInputText('');
      setReceiptFiles([]);
      setActiveTab('REVIEW');
    } else {
      setError('Could not parse transactions. Please review and type details.');
    }
  };


  // Update a single draft row
  const updateDraftItem = (index: number, key: keyof ParsedTransactionDraft, value: any) => {
    setDraftItems((prev) => {
      const copy = [...prev];
      const updatedItem = { 
        ...copy[index], 
        [key]: value 
      };

      const hasAmt = updatedItem.amount !== undefined && updatedItem.amount > 0;
      const hasDt = updatedItem.date !== undefined && updatedItem.date.trim() !== '';

      if (hasAmt && hasDt) {
        updatedItem.isUncertain = false;
        updatedItem.uncertaintyReason = null;
      } else if (!hasAmt && !hasDt) {
        updatedItem.isUncertain = true;
        updatedItem.uncertaintyReason = 'Amount & Date missing — please specify';
      } else if (!hasAmt) {
        updatedItem.isUncertain = true;
        updatedItem.uncertaintyReason = 'Amount not detected — please enter';
      } else if (!hasDt) {
        updatedItem.isUncertain = true;
        updatedItem.uncertaintyReason = 'Date missing — please pick date';
      }

      copy[index] = updatedItem;
      return copy;
    });
  };

  // Remove a draft row
  const removeDraftItem = (index: number) => {
    setDraftItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Add another blank draft row
  const addDraftRow = () => {
    setDraftItems((prev) => [
      ...prev,
      {
        id: Math.random().toString(36).substring(2, 9),
        amount: undefined,
        type: 'EXPENSE',
        category: 'Food & Groceries',
        description: '',
        date: '',
        isUncertain: true,
        uncertaintyReason: 'Please enter amount and date'
      }
    ]);
  };

  // Save all valid items from the Multi-Draft review list, keeping incomplete items for user review
  const handleSaveAllDrafts = async () => {
    if (draftItems.length === 0) return;

    const validItems = draftItems.filter((item) => item.amount !== undefined && item.amount > 0 && item.date && item.date.trim() !== '');
    const incompleteItems = draftItems.filter((item) => !item.amount || item.amount <= 0 || !item.date || item.date.trim() === '');

    if (validItems.length === 0) {
      setError('Incomplete transaction details. Please enter an amount and select a date for your items.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      let createdCount = 0;
      let flaggedCount = 0;

      for (const item of validItems) {
        const payload: CreateTransactionRequest = {
          amount: Number(item.amount),
          type: item.type,
          category: item.category,
          description: item.description.trim() || item.category,
          date: item.date.trim()
        };

        const res = await api.createTransaction(payload);
        onCreated(res);
        createdCount += 1;
        if (res.isFlagged) flaggedCount += 1;
      }

      if (incompleteItems.length > 0) {
        // Leave remaining incomplete items for review
        setDraftItems(incompleteItems);
        if (flaggedCount > 0) {
          warning(`Saved ${createdCount} valid transactions (${flaggedCount} flagged as unusual). ${incompleteItems.length} incomplete ${incompleteItems.length === 1 ? 'item' : 'items'} left for review.`);
        } else {
          success(`Saved ${createdCount} valid transactions. ${incompleteItems.length} incomplete ${incompleteItems.length === 1 ? 'item' : 'items'} left for review.`);
        }
      } else {
        // All items saved successfully
        if (flaggedCount > 0) {
          warning(`Saved all ${createdCount} transactions (${flaggedCount} flagged as unusual).`);
        } else {
          success(`Saved all ${createdCount} transactions.`);
        }
        onClose();
      }
    } catch {
      toastError('Failed to save some transactions. Please check your connection.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Single Manual Submit
  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || numAmount <= 0) {
      setError('Please enter an amount greater than 0');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const payload: CreateTransactionRequest = {
        amount: numAmount,
        type,
        category,
        description: description.trim() || category,
        date,
      };

      const created = await api.createTransaction(payload);
      onCreated(created);
      
      if (created.isFlagged) {
        warning(`Transaction recorded — Highlighted as an unusual expense (₹${numAmount.toFixed(2)})`);
      } else {
        success(`Transaction of ₹${numAmount.toFixed(2)} recorded`);
      }

      onClose();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to record transaction. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-[#0B0F17]/85 backdrop-blur-xs p-4">
      <div className={`w-full ${draftItems.length > 0 ? 'max-w-2xl' : 'max-w-lg'} bg-white dark:bg-[#111722] border border-slate-200/90 dark:border-[#1E293B] rounded-2xl text-slate-900 dark:text-[#F8FAFC] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 transition-all`}>
        
        {/* Header with 3 Distinct Modes: Manual Entry | Smart New Input | Review Queue */}
        <div className="h-16 border-b border-slate-100 dark:border-[#1E293B] px-6 flex items-center justify-between">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-[#0B0F17] rounded-lg border border-slate-200/60 dark:border-[#1E293B]">
            <button
              type="button"
              onClick={() => setActiveTab('MANUAL')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'MANUAL'
                  ? 'bg-white dark:bg-[#161F2E] text-slate-900 dark:text-white shadow-xs font-semibold'
                  : 'text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Manual entry
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('SMART')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'SMART'
                  ? 'bg-white dark:bg-[#161F2E] text-emerald-700 dark:text-emerald-400 shadow-xs font-semibold'
                  : 'text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
              <span>Smart entry</span>
            </button>

            {draftItems.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('REVIEW')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                  activeTab === 'REVIEW'
                    ? 'bg-white dark:bg-[#161F2E] text-indigo-700 dark:text-indigo-400 shadow-xs font-semibold'
                    : 'text-indigo-600 dark:text-indigo-400 hover:text-indigo-950 dark:hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-indigo-500" />
                <span>Review Queue ({draftItems.length})</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* Flow pill */}
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-[#64748B] font-medium">
              <span>Input</span>
              <ArrowRight className="w-3 h-3" />
              <span>Review</span>
              <ArrowRight className="w-3 h-3" />
              <span>Confirm</span>
            </span>

            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#161F2E] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>


        {/* Modal Body */}
        <div className="p-6 overflow-y-auto max-h-[calc(85vh-4rem)]">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-[#F43F5E]/10 border border-rose-200 dark:border-[#F43F5E]/30 text-rose-700 dark:text-[#F43F5E] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* SMART ENTRY INPUT STEP (Always accessible to enter new text/images even with drafts in queue) */}
          {activeTab === 'SMART' && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#94A3B8]">
                    Paste one or multiple transaction sentences
                  </label>
                  <span className="text-[11px] text-slate-400 dark:text-[#64748B]">1 line = 1 transaction</span>
                </div>
                <textarea
                  rows={4}
                  value={smartInputText}
                  onChange={(e) => setSmartInputText(e.target.value)}
                  placeholder="Paste multiple transactions on separate lines, e.g.:&#10;Paid ₹450 for dinner at Zomato yesterday&#10;Paid ₹1,200 for groceries at supermarket today&#10;Received ₹50,000 salary deposit"
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-slate-400 dark:focus:border-[#94A3B8] transition-colors resize-none leading-relaxed"
                />
              </div>

              {/* Multiple Receipts Upload */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#94A3B8]">
                    Upload receipts or payment screenshots (Optional)
                  </label>
                  <span className="text-[11px] text-slate-400 dark:text-[#64748B]">Select 1 or more</span>
                </div>

                <input
                  type="file"
                  multiple
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept="image/*,.pdf"
                  className="hidden"
                />

                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="p-4 border-2 border-dashed border-slate-200 dark:border-[#1E293B] hover:border-slate-400 dark:hover:border-[#334155] rounded-xl flex flex-col items-center justify-center text-center cursor-pointer transition-colors bg-slate-50/50 dark:bg-[#0B0F17]/50"
                >
                  <Upload className="w-5 h-5 text-slate-400 dark:text-[#64748B] mb-1.5" />
                  <span className="text-xs text-slate-600 dark:text-[#94A3B8] font-medium">
                    Click to select receipts, invoices, or screenshots
                  </span>
                  <span className="text-[11px] text-slate-400 dark:text-[#64748B] mt-0.5">
                    Select 1 or more images (PNG, JPG, PDF)
                  </span>
                </div>

                {/* Selected Files Badge List */}
                {receiptFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2.5">
                    {receiptFiles.map((file, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40 text-[11px] text-emerald-800 dark:text-emerald-300 font-medium"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span className="max-w-[140px] truncate">{file.name}</span>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); removeReceiptFile(idx); }}
                          className="text-emerald-700 hover:text-emerald-950 dark:hover:text-white ml-1 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleExtractSmartInput}
                  disabled={isExtracting || (!smartInputText.trim() && receiptFiles.length === 0)}
                  className="w-full h-10 rounded-xl bg-slate-900 dark:bg-[#F8FAFC] text-white dark:text-[#0B0F17] text-xs font-semibold hover:bg-slate-800 dark:hover:bg-[#E2E8F0] transition-colors flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer shadow-sm"
                >
                  <Sparkles className={`w-4 h-4 text-emerald-400 dark:text-emerald-600 ${isExtracting ? 'animate-spin' : ''}`} />
                  <span>{isExtracting ? 'Extracting details...' : 'Extract & Add to Review Queue'}</span>
                </button>
              </div>

              <div className="text-[11px] text-slate-400 dark:text-[#64748B] text-center">
                Review and edit extracted items in the Review Queue tab before saving. Nothing is auto-saved.
              </div>
            </div>
          )}

          {/* DEDICATED REVIEW QUEUE PANEL: Review/Edit → User confirms → Save */}
          {activeTab === 'REVIEW' && draftItems.length > 0 && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/40 text-indigo-900 dark:text-indigo-300 text-xs flex items-center justify-between">
                <div className="flex items-center gap-2 font-medium">
                  <Check className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>Review {draftItems.length} {draftItems.length === 1 ? 'transaction draft' : 'transaction drafts'}. Edit any field or fill missing details before confirming:</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDraftItems([])}
                  className="text-[11px] underline hover:text-indigo-950 dark:hover:text-indigo-100 cursor-pointer shrink-0 ml-2"
                >
                  Clear queue
                </button>
              </div>

              {/* Draft List */}
              <div className="space-y-3">
                {draftItems.map((item, index) => {
                  const hasMissingAmount = !item.amount || item.amount <= 0;
                  const hasMissingDate = !item.date || item.date.trim() === '';
                  const isIncomplete = hasMissingAmount || hasMissingDate;
                  const isItemUnusual = item.type === 'EXPENSE' && userAverage > 0 && Number(item.amount || 0) >= userAverage * 3;

                  return (
                    <div
                      key={item.id || index}
                      className={`p-3.5 rounded-xl border transition-all ${
                        isIncomplete
                          ? 'bg-amber-50/80 dark:bg-[#F59E0B]/10 border-amber-300 dark:border-[#F59E0B]/50'
                          : isItemUnusual
                          ? 'bg-amber-50/40 dark:bg-[#F59E0B]/5 border-amber-200 dark:border-[#F59E0B]/30'
                          : 'bg-slate-50/70 dark:bg-[#0B0F17]/60 border-slate-200 dark:border-[#1E293B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-[#161F2E] flex items-center justify-center text-[10px] font-mono font-bold text-slate-700 dark:text-[#94A3B8]">
                            {index + 1}
                          </span>
                          <select
                            value={item.type}
                            onChange={(e) => updateDraftItem(index, 'type', e.target.value as 'INCOME' | 'EXPENSE')}
                            className="h-7 px-2 rounded-lg bg-white dark:bg-[#111722] border border-slate-200 dark:border-[#1E293B] text-[11px] font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                          >
                            <option value="EXPENSE">Expense (Money Out)</option>
                            <option value="INCOME">Income (Money In)</option>
                          </select>

                          {hasMissingAmount && (
                            <span className="text-[10px] text-amber-800 dark:text-[#F59E0B] font-semibold flex items-center gap-1 bg-amber-100 dark:bg-[#F59E0B]/20 px-2 py-0.5 rounded-full border border-amber-300 dark:border-[#F59E0B]/30">
                              <AlertCircle className="w-3 h-3" />
                              Please enter amount
                            </span>
                          )}

                          {hasMissingDate && (
                            <span className="text-[10px] text-amber-800 dark:text-[#F59E0B] font-semibold flex items-center gap-1 bg-amber-100 dark:bg-[#F59E0B]/20 px-2 py-0.5 rounded-full border border-amber-300 dark:border-[#F59E0B]/30">
                              <AlertCircle className="w-3 h-3" />
                              Please pick date
                            </span>
                          )}

                          {!isIncomplete && isItemUnusual && (
                            <span className="text-[10px] text-amber-700 dark:text-[#F59E0B] font-semibold flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" />
                              Unusual expense
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => removeDraftItem(index)}
                          title="Remove item"
                          className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Inputs Grid for each draft */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
                        
                        {/* Amount */}
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-medium text-slate-500 dark:text-[#94A3B8] mb-1">
                            Amount (₹)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            value={item.amount || ''}
                            onChange={(e) => updateDraftItem(index, 'amount', parseFloat(e.target.value) || 0)}
                            placeholder="0.00"
                            className={`w-full h-8 px-2.5 rounded-lg bg-white dark:bg-[#111722] border font-mono tabular-nums font-semibold text-xs text-slate-900 dark:text-[#F8FAFC] ${
                              hasMissingAmount
                                ? 'border-amber-400 focus:border-amber-500 ring-1 ring-amber-400/30'
                                : 'border-slate-200 dark:border-[#1E293B]'
                            }`}
                          />
                        </div>

                        {/* Category */}
                        <div className="sm:col-span-4">
                          <label className="block text-[10px] font-medium text-slate-500 dark:text-[#94A3B8] mb-1">
                            Category
                          </label>
                          <select
                            value={item.category}
                            onChange={(e) => updateDraftItem(index, 'category', e.target.value)}
                            className="w-full h-8 px-2 rounded-lg bg-white dark:bg-[#111722] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-[#F8FAFC] cursor-pointer"
                          >
                            {CATEGORIES.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>

                        {/* Date */}
                        <div className="sm:col-span-5">
                          <label className="block text-[10px] font-medium text-slate-500 dark:text-[#94A3B8] mb-1">
                            Date
                          </label>
                          <input
                            type="date"
                            required
                            value={item.date || ''}
                            onChange={(e) => updateDraftItem(index, 'date', e.target.value)}
                            className={`w-full h-8 px-2 rounded-lg bg-white dark:bg-[#111722] border text-xs text-slate-900 dark:text-[#F8FAFC] ${
                              hasMissingDate
                                ? 'border-amber-400 focus:border-amber-500 ring-1 ring-amber-400/30'
                                : 'border-slate-200 dark:border-[#1E293B]'
                            }`}
                          />
                        </div>

                        {/* Description */}
                        <div className="sm:col-span-12">
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) => updateDraftItem(index, 'description', e.target.value)}
                            placeholder="Description note (e.g. Zomato dinner, Supermarket groceries)..."
                            className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-[#111722] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B]"
                          />
                        </div>

                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add row + Action bar */}
              <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-[#1E293B]">
                <button
                  type="button"
                  onClick={addDraftRow}
                  className="px-3 h-8 rounded-lg border border-slate-200 dark:border-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#161F2E] text-xs font-medium text-slate-700 dark:text-[#94A3B8] transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add another item</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 h-9 rounded-xl border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F8FAFC] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAllDrafts}
                    disabled={isSubmitting || draftItems.length === 0}
                    className="px-4 h-9 rounded-xl bg-slate-900 dark:bg-[#F8FAFC] text-white dark:text-[#0B0F17] text-xs font-semibold hover:bg-slate-800 dark:hover:bg-[#E2E8F0] transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600" />
                    <span>{isSubmitting ? 'Saving...' : `Confirm & Save (${draftItems.length})`}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SINGLE MANUAL ENTRY FORM */}
          {activeTab === 'MANUAL' && (
            <form onSubmit={handleManualSubmit} className="space-y-4">

              
              {/* Type Selector Tabs */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setType('EXPENSE')}
                  className={`h-10 text-xs font-medium rounded-xl flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                    type === 'EXPENSE'
                      ? 'bg-rose-50 border-rose-300 text-rose-700 dark:bg-[#F43F5E]/15 dark:border-[#F43F5E]/40 dark:text-[#F43F5E] shadow-xs font-semibold'
                      : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  <ArrowDownRight className="w-4 h-4 text-rose-500" />
                  <span>Expense (Money out)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setType('INCOME')}
                  className={`h-10 text-xs font-medium rounded-xl flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                    type === 'INCOME'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-[#10B981]/15 dark:border-[#10B981]/40 dark:text-[#10B981] shadow-xs font-semibold'
                      : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  <ArrowUpRight className="w-4 h-4 text-emerald-500" />
                  <span>Income (Money in)</span>
                </button>
              </div>

              {/* Amount Input */}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#94A3B8] mb-1.5">
                  Amount
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400 dark:text-[#64748B]">₹</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    autoFocus
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full h-11 pl-8 pr-3 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] text-lg font-mono text-slate-900 dark:text-[#F8FAFC] tabular-nums focus:outline-none focus:border-slate-400 dark:focus:border-[#94A3B8] transition-colors"
                  />
                </div>
              </div>

              {/* Unusual Expense Alert (Human-Centric Wording) */}
              {isUnusualExpense && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-[#F59E0B]/10 border border-amber-200/90 dark:border-[#F59E0B]/30 text-amber-800 dark:text-[#F59E0B] text-xs flex items-start gap-2.5 animate-in fade-in duration-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-[#F59E0B]" />
                  <div>
                    <div className="font-semibold text-amber-900 dark:text-[#F8FAFC]">
                      Unusual expense
                    </div>
                    <div className="text-amber-800/90 dark:text-[#94A3B8] text-[11px] mt-0.5 leading-relaxed">
                      This expense (₹{numAmount.toFixed(2)}) is significantly higher than your usual spending. It will be highlighted in your ledger for review.
                    </div>
                    <div className="text-[10px] text-amber-700/70 dark:text-[#64748B] mt-1 font-mono">
                      Your historical average is ₹{userAverage.toFixed(2)} (this is ≥ 3× average).
                    </div>
                  </div>
                </div>
              )}

              {/* Compact Quick Categories */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#94A3B8]">
                    Category
                  </label>
                  <span className="text-[11px] text-slate-400 dark:text-[#64748B]">Quick select</span>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-2">
                  {CATEGORIES.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setCategory(c)}
                      className={`px-2.5 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                        category === c
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-[#161F2E] dark:hover:bg-[#1E293B] dark:text-[#94A3B8] border border-slate-200/60 dark:border-transparent'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              {/* Date with Quick Shortcuts */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#94A3B8]">
                    Date
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={setDateToday}
                      className="text-xs text-slate-500 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] underline cursor-pointer"
                    >
                      Today
                    </button>
                    <span className="text-slate-300 dark:text-[#334155]">•</span>
                    <button
                      type="button"
                      onClick={setDateYesterday}
                      className="text-xs text-slate-500 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] underline cursor-pointer"
                    >
                      Yesterday
                    </button>
                  </div>
                </div>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-slate-400 dark:focus:border-[#94A3B8] transition-colors"
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#94A3B8] mb-1.5">
                  Description / Note
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Monthly groceries, Team lunch, Electricity bill"
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-slate-400 dark:focus:border-[#94A3B8] placeholder:text-slate-400 dark:placeholder:text-[#64748B] transition-colors"
                />
              </div>

              {/* Action Bar */}
              <div className="pt-3 border-t border-slate-100 dark:border-[#1E293B] flex items-center justify-between">
                <span className="text-[11px] text-slate-400 dark:text-[#64748B] hidden sm:inline">
                  Press <kbd className="px-1.5 py-0.5 bg-slate-100 dark:bg-[#161F2E] border border-slate-200 dark:border-[#1E293B] rounded text-[10px] font-mono">Esc</kbd> to close
                </span>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 h-9 rounded-xl border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-[#161F2E] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 h-9 rounded-xl bg-slate-900 dark:bg-[#F8FAFC] text-white dark:text-[#0B0F17] text-xs font-semibold hover:bg-slate-800 dark:hover:bg-[#E2E8F0] transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isSubmitting ? 'Saving...' : 'Confirm & Save'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}

        </div>

      </div>
    </div>
  );
}

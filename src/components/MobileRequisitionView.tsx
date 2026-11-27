import React, { useState, useEffect } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  ArrowLeft,
  Package,
  QrCode,
  Send
} from 'lucide-react';

export interface MobilePartItem {
  id: string;
  code: string;
  name: string;
  spec: string;
  unit: string;
  unitPrice: number;
  currency: '新台幣' | '美金' | '人民幣';
  stock: number;
}

interface MobileRequisitionViewProps {
  parts: MobilePartItem[];
  preselectedPartCode?: string;
  onSubmitRequisition: (payload: {
    department: string;
    applicant: string;
    purpose: string;
    items: Array<{ partId: string; quantity: number }>;
  }) => Promise<string | null>;
  onExitToDashboard: () => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function MobileRequisitionView({
  parts,
  preselectedPartCode,
  onSubmitRequisition,
  onExitToDashboard,
  showToast
}: MobileRequisitionViewProps) {
  const [department, setDepartment] = useState('創新研發部');
  const [applicant, setApplicant] = useState('');
  const [purpose, setPurpose] = useState('');
  const [items, setItems] = useState<Array<{ partId: string; quantity: number }>>([]);
  const [selectedPartId, setSelectedPartId] = useState('');
  const [selectedQty, setSelectedQty] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [submittedReqNo, setSubmittedReqNo] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedPartCode && parts.length > 0) {
      const found = parts.find(
        p => p.code.toLowerCase() === preselectedPartCode.toLowerCase() || p.id === preselectedPartCode
      );
      if (found) {
        setItems([{ partId: found.id, quantity: 1 }]);
      }
    }
  }, [preselectedPartCode, parts]);

  const handleAddItem = () => {
    if (!selectedPartId) {
      showToast('請先選擇要領用的零件', 'error');
      return;
    }
    const existingIdx = items.findIndex(i => i.partId === selectedPartId);
    if (existingIdx > -1) {
      const updated = [...items];
      updated[existingIdx].quantity += Math.max(1, selectedQty);
      setItems(updated);
    } else {
      setItems([...items, { partId: selectedPartId, quantity: Math.max(1, selectedQty) }]);
    }
    setSelectedPartId('');
    setSelectedQty(1);
  };

  const handleAdjustQty = (partId: string, delta: number) => {
    setItems(prev =>
      prev.map(item =>
        item.partId === partId
          ? { ...item, quantity: Math.max(1, item.quantity + delta) }
          : item
      )
    );
  };

  const handleRemoveItem = (partId: string) => {
    setItems(prev => prev.filter(item => item.partId !== partId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applicant.trim() || !purpose.trim()) {
      showToast('請填寫申請人姓名與領用用途', 'error');
      return;
    }
    if (items.length === 0) {
      showToast('請至少加入一項領用零件', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const reqNo = await onSubmitRequisition({
        department,
        applicant: applicant.trim(),
        purpose: purpose.trim(),
        items
      });
      if (reqNo) {
        setSubmittedReqNo(reqNo);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubmittedReqNo(null);
    setPurpose('');
    if (preselectedPartCode) {
      const found = parts.find(p => p.code.toLowerCase() === preselectedPartCode.toLowerCase());
      setItems(found ? [{ partId: found.id, quantity: 1 }] : []);
    } else {
      setItems([]);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Compact Mobile-First Header */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 py-4 sticky top-0 z-30">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                掃碼快速領用申請
              </h1>
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                部門零件庫存管理系統
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitToDashboard}
            className="px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 rounded-xl flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            管理系統
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-xl w-full mx-auto px-5 py-6">
        {submittedReqNo ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 shadow-sm text-center space-y-6">
            <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">領用申請已送出</h2>
              <p className="text-sm text-slate-500">
                申請單號：<span className="font-mono font-extrabold text-blue-600">{submittedReqNo}</span>
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                已同步至管理系統「領用申請與審核」待主管核准發料。
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={handleReset}
                className="flex-1 py-3 px-5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-2xl text-sm shadow-sm transition-colors"
              >
                繼續申請下一筆
              </button>
              <button
                type="button"
                onClick={onExitToDashboard}
                className="flex-1 py-3 px-5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold rounded-2xl text-sm transition-colors"
              >
                查看審核進度
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {preselectedPartCode && (
              <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-4 flex items-center gap-3 text-sm">
                <Package className="w-5 h-5 text-emerald-600 shrink-0" />
                <div className="text-emerald-900 dark:text-emerald-200 font-medium">
                  已透過 QR Code 自動帶入料號 <span className="font-mono font-bold">{preselectedPartCode}</span>
                </div>
              </div>
            )}

            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    領用部門
                  </label>
                  <select
                    value={department}
                    onChange={e => setDepartment(e.target.value)}
                    className="w-full px-4 py-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-base font-semibold"
                  >
                    <option value="創新研發部">創新研發部</option>
                    <option value="研發技轉課">研發技轉課</option>
                    <option value="技術處">技術處</option>
                    <option value="品保部">品保部</option>
                    <option value="倉儲物流部">倉儲物流部</option>
                    <option value="業務部">業務部</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    申請人姓名 *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="請輸入您的姓名"
                    value={applicant}
                    onChange={e => setApplicant(e.target.value)}
                    className="w-full px-4 py-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-base font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  領用用途 / 機台或專案 *
                </label>
                <input
                  type="text"
                  required
                  placeholder="例如：現場設備維修更換"
                  value={purpose}
                  onChange={e => setPurpose(e.target.value)}
                  className="w-full px-4 py-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-base font-semibold"
                />
              </div>
            </div>

            {/* Part Picker Card */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-blue-600" />
                  領用零件清單 ({items.length})
                </h2>
              </div>

              <div className="space-y-3">
                <select
                  value={selectedPartId}
                  onChange={e => setSelectedPartId(e.target.value)}
                  className="w-full px-4 py-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-semibold"
                >
                  <option value="">-- 選擇要新增的零件品項 --</option>
                  {parts.map(p => (
                    <option key={p.id} value={p.id}>
                      [{p.code}] {p.name} (現有庫存: {p.stock} {p.unit})
                    </option>
                  ))}
                </select>

                <div className="flex gap-3">
                  <input
                    type="number"
                    min="1"
                    value={selectedQty}
                    onChange={e => setSelectedQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-28 px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-mono text-center text-base font-bold"
                  />
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="flex-1 py-3 px-4 bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 text-white font-bold rounded-2xl text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    加入領用清單
                  </button>
                </div>
              </div>

              {/* Selected Items */}
              <div className="space-y-2.5 pt-2">
                {items.map(item => {
                  const p = parts.find(x => x.id === item.partId);
                  if (!p) return null;
                  const isOverStock = item.quantity > p.stock;
                  return (
                    <div
                      key={item.partId}
                      className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-xs font-bold text-blue-600">{p.code}</div>
                        <div className="font-bold text-sm text-slate-900 dark:text-white truncate">{p.name}</div>
                        <div className={`text-xs font-semibold mt-0.5 ${isOverStock ? 'text-rose-600' : 'text-slate-500'}`}>
                          現有庫存：{p.stock} {p.unit}
                          {isOverStock ? '（超出目前庫存）' : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleAdjustQty(item.partId, -1)}
                          className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-10 text-center font-mono font-extrabold text-base">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAdjustQty(item.partId, 1)}
                          className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.partId)}
                          className="w-8 h-8 rounded-xl text-rose-600 hover:bg-rose-50 flex items-center justify-center ml-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {items.length === 0 && (
                  <div className="text-center py-8 text-slate-400 text-sm font-medium border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                    請從上方選單加入需要領用的零件
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-extrabold rounded-2xl text-base shadow-md flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50"
            >
              <Send className="w-5 h-5" />
              {submitting ? '送出申請中...' : '送出領用申請'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}

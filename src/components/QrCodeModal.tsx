import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  X,
  Download,
  Copy,
  Check,
  Printer,
  Smartphone,
  Package,
  FileText
} from 'lucide-react';

export interface QrPartOption {
  id: string;
  code: string;
  name: string;
  unit: string;
  stock: number;
}

interface QrCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  parts: QrPartOption[];
  initialPartCode?: string;
  onPreviewScan: (partCode?: string) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function QrCodeModal({
  isOpen,
  onClose,
  parts,
  initialPartCode = '',
  onPreviewScan,
  showToast
}: QrCodeModalProps) {
  const [qrMode, setQrMode] = useState<'general' | 'specific'>(initialPartCode ? 'specific' : 'general');
  const [selectedPartCode, setSelectedPartCode] = useState<string>(initialPartCode);
  const [baseUrl, setBaseUrl] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return `${window.location.origin}${window.location.pathname}`;
    }
    return '';
  });
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (initialPartCode) {
        setQrMode('specific');
        setSelectedPartCode(initialPartCode);
      } else {
        setQrMode('general');
        setSelectedPartCode(parts[0]?.code || '');
      }
    }
  }, [isOpen, initialPartCode, parts]);

  const selectedPart = parts.find(p => p.code === selectedPartCode);

  const targetUrl = (() => {
    const cleanBase = baseUrl.trim().replace(/\/$/, '') || (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '');
    const params = new URLSearchParams();
    params.set('mode', 'request');
    if (qrMode === 'specific' && selectedPartCode) {
      params.set('part', selectedPartCode);
    }
    return `${cleanBase}?${params.toString()}`;
  })();

  useEffect(() => {
    if (!isOpen || !targetUrl) return;
    let cancelled = false;
    QRCode.toDataURL(targetUrl, {
      width: 340,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    })
      .then(url => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(err => {
        console.error('QR Code generation failed:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, targetUrl]);

  if (!isOpen) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      showToast('已複製掃碼領用申請連結');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('無法自動複製，請手動複製下方連結', 'error');
    }
  };

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      const width = 440;
      const height = qrMode === 'specific' && selectedPart ? 560 : 520;
      canvas.width = width;
      canvas.height = height;

      // White card background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Subtle border
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, width - 20, height - 20);

      // Header text
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('部門零件掃碼領用申請', width / 2, 56);

      ctx.fillStyle = '#059669';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(
        qrMode === 'specific' && selectedPart ? `料號：${selectedPart.code}` : '請以手機掃描 QR Code 填寫領用單',
        width / 2,
        88
      );

      // Draw QR code
      const qrSize = 310;
      ctx.drawImage(img, (width - qrSize) / 2, 110, qrSize, qrSize);

      // Footer text
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 18px sans-serif';
      if (qrMode === 'specific' && selectedPart) {
        const label = selectedPart.name.length > 22 ? selectedPart.name.slice(0, 22) + '...' : selectedPart.name;
        ctx.fillText(label, width / 2, 462);
        ctx.fillStyle = '#64748b';
        ctx.font = '14px sans-serif';
        ctx.fillText('掃碼後自動帶入此零件，填寫數量即可申請', width / 2, 496);
      } else {
        ctx.fillText('通用領用申請入口', width / 2, 464);
        ctx.fillStyle = '#64748b';
        ctx.font = '14px sans-serif';
        ctx.fillText('適用倉庫櫃台 / 部門張貼', width / 2, 492);
      }

      const link = document.createElement('a');
      link.download =
        qrMode === 'specific' && selectedPart
          ? `領用QR_${selectedPart.code}.png`
          : '部門零件領用申請_QRCode.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
      showToast('QR Code 圖片已下載');
    };
    img.src = qrDataUrl;
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full p-7 sm:p-8 shadow-2xl space-y-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between print:hidden">
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <QrCode className="w-6 h-6 text-blue-600" />
            領用申請 QR Code 產生器
          </h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-xl"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* QR Mode Switcher */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm print:hidden">
          <button
            type="button"
            onClick={() => setQrMode('general')}
            className={`p-4 rounded-2xl border text-left transition-colors ${
              qrMode === 'general'
                ? 'bg-blue-50 border-blue-500 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200'
                : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="font-bold flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              通用領用申請 QR Code
            </div>
            <p className="text-xs mt-1 opacity-80">張貼於倉庫門口或領料區，掃描後可自由挑選零件申請</p>
          </button>
          <button
            type="button"
            onClick={() => {
              setQrMode('specific');
              if (!selectedPartCode && parts[0]) {
                setSelectedPartCode(parts[0].code);
              }
            }}
            className={`p-4 rounded-2xl border text-left transition-colors ${
              qrMode === 'specific'
                ? 'bg-emerald-50 border-emerald-500 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="font-bold flex items-center gap-2">
              <Package className="w-4 h-4 text-emerald-600" />
              指定零件專用 QR Code
            </div>
            <p className="text-xs mt-1 opacity-80">張貼於料架/料盒上，掃描後自動帶入該零件與料號</p>
          </button>
        </div>

        {qrMode === 'specific' && (
          <div className="print:hidden">
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              選擇要綁定的零件品項
            </label>
            <select
              value={selectedPartCode}
              onChange={e => setSelectedPartCode(e.target.value)}
              className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-semibold"
            >
              {parts.map(p => (
                <option key={p.id} value={p.code}>
                  [{p.code}] {p.name} (庫存: {p.stock} {p.unit})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Printable QR Card */}
        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-3xl border border-slate-200 dark:border-slate-700 p-6 flex flex-col items-center text-center space-y-4">
          <div className="space-y-1">
            <div className="text-lg font-extrabold text-slate-900 dark:text-white">
              部門零件掃碼領用申請
            </div>
            {qrMode === 'specific' && selectedPart ? (
              <div className="space-y-0.5">
                <div className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400">
                  {selectedPart.code}
                </div>
                <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  {selectedPart.name}
                </div>
              </div>
            ) : (
              <div className="text-sm text-slate-500 font-medium">
                請使用手機相機掃描下方 QR Code 填寫領用單
              </div>
            )}
          </div>

          <div className="bg-white p-4 rounded-2xl shadow-md border border-slate-200">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="領用申請 QR Code"
                className="w-56 h-56 sm:w-64 sm:h-64 block"
              />
            ) : (
              <div className="w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center text-slate-400 text-sm">
                產生 QR Code 中...
              </div>
            )}
          </div>

          <div className="w-full max-w-md space-y-2 print:hidden">
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2">
              <input
                type="text"
                readOnly
                value={targetUrl}
                className="flex-1 bg-transparent text-xs font-mono text-slate-600 dark:text-slate-300 focus:outline-none truncate"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? '已複製' : '複製'}
              </button>
            </div>
          </div>
        </div>

        {/* Editable Base URL */}
        <div className="print:hidden space-y-1.5">
          <label className="block text-xs font-bold text-slate-500">
            系統網址前綴（預設為目前系統網址，如有分享網址可直接貼上修改）
          </label>
          <input
            type="url"
            value={baseUrl}
            onChange={e => setBaseUrl(e.target.value)}
            className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-700 dark:text-slate-200"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 print:hidden">
          <button
            type="button"
            onClick={() => {
              onClose();
              onPreviewScan(qrMode === 'specific' ? selectedPartCode : undefined);
            }}
            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold rounded-xl text-sm flex items-center gap-2 transition-colors"
          >
            <Smartphone className="w-4 h-4 text-blue-600" />
            預覽掃碼申請表單
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold rounded-xl text-sm flex items-center gap-2 transition-colors"
            >
              <Printer className="w-4 h-4" />
              列印
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-sm shadow-sm flex items-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              下載 QR 圖片
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

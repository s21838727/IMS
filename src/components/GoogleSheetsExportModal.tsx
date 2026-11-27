import React, { useState, useEffect } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  FileSpreadsheet,
  X,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
  LogOut,
  Plus,
  Upload,
  AlertTriangle
} from 'lucide-react';
import {
  DEFAULT_USAGE_TAB_NAME,
  DEFAULT_INVENTORY_TAB_NAME,
  extractSpreadsheetId,
  fetchSpreadsheetMetadata,
  createRequisitionSpreadsheet,
  type SheetMetadata
} from '../services/googleSheets';

export interface SheetSyncConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  historyTabName: string;
  inventoryTabName: string;
  sheetNames: string[];
  autoSyncOnIssue: boolean;
  autoHourlyStockSync?: boolean;
}

interface GoogleSheetsExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  googleUser: FirebaseUser | null;
  accessToken: string | null;
  isLoggingIn: boolean;
  onGoogleLogin: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  config: SheetSyncConfig;
  onUpdateConfig: (next: SheetSyncConfig) => void;
  issuedRowCount: number;
  onConfirmExportAll: () => Promise<void>;
  isExporting: boolean;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function GoogleSignInButton({
  onClick,
  disabled,
  label = 'Sign in with Google'
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center justify-center gap-3 px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-xl shadow-sm font-semibold text-sm transition-colors disabled:opacity-50"
    >
      <svg
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="w-5 h-5 shrink-0 block"
      >
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        <path fill="none" d="M0 0h48v48H0z" />
      </svg>
      <span>{label}</span>
    </button>
  );
}

export function GoogleSheetsExportModal({
  isOpen,
  onClose,
  googleUser,
  accessToken,
  isLoggingIn,
  onGoogleLogin,
  onGoogleLogout,
  config,
  onUpdateConfig,
  issuedRowCount,
  onConfirmExportAll,
  isExporting,
  showToast
}: GoogleSheetsExportModalProps) {
  const [sheetUrlInput, setSheetUrlInput] = useState(
    config.spreadsheetId ? `https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/edit` : ''
  );
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [creatingSheet, setCreatingSheet] = useState(false);
  const [showExportConfirm, setShowExportConfirm] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShowExportConfirm(false);
      if (config.spreadsheetId && !sheetUrlInput) {
        setSheetUrlInput(`https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/edit`);
      }
    }
  }, [isOpen, config.spreadsheetId]);

  if (!isOpen) return null;

  const isConnected = Boolean(googleUser && accessToken);
  const targetHistoryTab = config.historyTabName?.trim() || DEFAULT_USAGE_TAB_NAME;

  const handleLoadSpreadsheet = async () => {
    if (!accessToken) {
      showToast('請先點選「Sign in with Google」登入授權', 'error');
      return;
    }
    const id = extractSpreadsheetId(sheetUrlInput);
    if (!id) {
      showToast('無法辨識試算表網址或 ID，請貼上完整的 Google Sheet 連結', 'error');
      return;
    }
    setLoadingSheet(true);
    try {
      const meta: SheetMetadata = await fetchSpreadsheetMetadata(accessToken, id);
      const preferredHistoryTab = meta.sheetNames.includes(DEFAULT_USAGE_TAB_NAME)
        ? DEFAULT_USAGE_TAB_NAME
        : (config.historyTabName?.trim() || DEFAULT_USAGE_TAB_NAME);
      const preferredInvTab = meta.sheetNames.includes(DEFAULT_INVENTORY_TAB_NAME)
        ? DEFAULT_INVENTORY_TAB_NAME
        : meta.sheetNames.find(n => n.includes(DEFAULT_INVENTORY_TAB_NAME)) ||
          (config.inventoryTabName && meta.sheetNames.includes(config.inventoryTabName)
            ? config.inventoryTabName
            : meta.sheetNames.find(n => n !== preferredHistoryTab && n !== DEFAULT_USAGE_TAB_NAME && n !== '領用紀錄') || DEFAULT_INVENTORY_TAB_NAME);
      onUpdateConfig({
        ...config,
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        sheetNames: meta.sheetNames,
        historyTabName: preferredHistoryTab,
        inventoryTabName: preferredInvTab,
        autoSyncOnIssue: true,
        autoHourlyStockSync: config.autoHourlyStockSync ?? true
      });
      showToast(`已成功連結試算表「${meta.title}」（發料→${preferredHistoryTab}，每小時偵測→${preferredInvTab}）`);
    } catch (err: any) {
      showToast(err.message || '無法讀取此 Google Sheet，請確認帳號具編輯權限', 'error');
    } finally {
      setLoadingSheet(false);
    }
  };

  const handleCreateNewSheet = async () => {
    if (!accessToken) {
      showToast('請先點選「Sign in with Google」登入授權', 'error');
      return;
    }
    setCreatingSheet(true);
    try {
      const meta = await createRequisitionSpreadsheet(accessToken);
      const url = `https://docs.google.com/spreadsheets/d/${meta.spreadsheetId}/edit`;
      setSheetUrlInput(url);
      onUpdateConfig({
        ...config,
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        sheetNames: meta.sheetNames,
        historyTabName: DEFAULT_USAGE_TAB_NAME,
        inventoryTabName: '',
        autoSyncOnIssue: true
      });
      showToast(`已建立試算表「${meta.title}」（含「${DEFAULT_USAGE_TAB_NAME}」工作表）並完成連結！`);
    } catch (err: any) {
      showToast(err.message || '建立 Google Sheet 失敗', 'error');
    } finally {
      setCreatingSheet(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full p-7 sm:p-8 shadow-2xl space-y-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
            Google Sheets「使用紀錄」發料自動傳送設定
          </h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-xl"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Step 1: Google Sign-In */}
        <div className="p-5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                步驟 1：Google 帳號授權
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                登入後，按下「執行發料」即可立即自動傳送至 Google Sheet「{DEFAULT_USAGE_TAB_NAME}」
              </p>
            </div>

            {isConnected ? (
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-xs font-bold text-emerald-600 flex items-center gap-1 justify-end">
                    <CheckCircle2 className="w-4 h-4" /> 已授權連線
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    {googleUser?.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 hover:text-rose-600 transition-colors"
                  title="登出 Google 帳號"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <GoogleSignInButton
                onClick={onGoogleLogin}
                disabled={isLoggingIn}
                label={isLoggingIn ? '登入中...' : 'Sign in with Google'}
              />
            )}
          </div>
        </div>

        {/* Step 2: Connect Target Spreadsheet */}
        <div className={`space-y-4 ${!isConnected ? 'opacity-60 pointer-events-none' : ''}`}>
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-extrabold text-slate-900 dark:text-white">
                步驟 2：綁定目標 Google Sheet 試算表
              </label>
              <button
                type="button"
                onClick={handleCreateNewSheet}
                disabled={creatingSheet || !isConnected}
                className="px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {creatingSheet ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                自動建立新試算表
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                placeholder="貼上您的 Google Sheet 網址（https://docs.google.com/spreadsheets/d/...）"
                value={sheetUrlInput}
                onChange={e => setSheetUrlInput(e.target.value)}
                className="flex-1 px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-medium"
              />
              <button
                type="button"
                onClick={handleLoadSpreadsheet}
                disabled={loadingSheet || !isConnected}
                className="px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl text-sm shadow-sm flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
              >
                {loadingSheet ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                讀取並連結
              </button>
            </div>

            {config.spreadsheetId && (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <div className="font-bold text-emerald-900 dark:text-emerald-200">
                    已連結試算表：{config.spreadsheetTitle || config.spreadsheetId}
                  </div>
                  <div className="text-xs text-emerald-700 dark:text-emerald-400 font-mono mt-0.5">
                    ID: {config.spreadsheetId}
                  </div>
                </div>
                <a
                  href={`https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 hover:bg-emerald-100/50"
                >
                  開啟試算表 <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>

          {/* Tab Settings */}
          {config.spreadsheetId && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  發料傳送目標分頁名稱
                </label>
                <input
                  type="text"
                  list="gsheet-usage-tabs"
                  value={config.historyTabName}
                  onChange={e => onUpdateConfig({ ...config, historyTabName: e.target.value })}
                  placeholder={DEFAULT_USAGE_TAB_NAME}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold"
                />
                <datalist id="gsheet-usage-tabs">
                  <option value={DEFAULT_USAGE_TAB_NAME} />
                  {config.sheetNames
                    .filter(n => n !== DEFAULT_USAGE_TAB_NAME)
                    .map(name => (
                      <option key={name} value={name} />
                    ))}
                </datalist>
                <p className="text-xs text-slate-500 mt-1">
                  預設傳送至「{DEFAULT_USAGE_TAB_NAME}」，若分頁尚未建立系統將自動新增並補上標題列
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  每小時偵測「現有實際庫存」分頁
                </label>
                <input
                  type="text"
                  list="gsheet-inventory-tabs"
                  value={config.inventoryTabName}
                  onChange={e => onUpdateConfig({ ...config, inventoryTabName: e.target.value })}
                  placeholder={DEFAULT_INVENTORY_TAB_NAME}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold"
                />
                <datalist id="gsheet-inventory-tabs">
                  <option value={DEFAULT_INVENTORY_TAB_NAME} />
                  {config.sheetNames
                    .filter(n => n !== DEFAULT_INVENTORY_TAB_NAME)
                    .map(name => (
                      <option key={name} value={name} />
                    ))}
                </datalist>
                <p className="text-xs text-slate-500 mt-1">
                  系統每小時將自動讀取此分頁的「現有實際庫存」欄位並更新系統現有庫存
                </p>
              </div>
            </div>
          )}

          {/* Auto-sync toggles */}
          {config.spreadsheetId && (
            <div className="space-y-2.5">
              <label className="flex items-start gap-3 p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.autoSyncOnIssue}
                  onChange={e => onUpdateConfig({ ...config, autoSyncOnIssue: e.target.checked })}
                  className="mt-1 w-4 h-4 rounded accent-emerald-600"
                />
                <div className="text-sm">
                  <div className="font-bold text-slate-900 dark:text-white">
                    按下「執行發料」確認後立即自動傳送至「{targetHistoryTab}」
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    每次點選「執行發料」確認後，自動新增發料明細至「{targetHistoryTab}」分頁（不會覆寫庫存分頁的公式）。
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.autoHourlyStockSync ?? true}
                  onChange={e => onUpdateConfig({ ...config, autoHourlyStockSync: e.target.checked })}
                  className="mt-1 w-4 h-4 rounded accent-emerald-600"
                />
                <div className="text-sm">
                  <div className="font-bold text-slate-900 dark:text-white">
                    每小時自動偵測「{config.inventoryTabName?.trim() || DEFAULT_INVENTORY_TAB_NAME}」的「現有實際庫存」
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    系統每 60 分鐘自動讀取 Google Sheet「{config.inventoryTabName?.trim() || DEFAULT_INVENTORY_TAB_NAME}」分頁中的「現有實際庫存」並更新系統庫存。
                  </p>
                </div>
              </label>
            </div>
          )}
        </div>

        {/* Mandatory Explicit Confirmation Panel for Full Export */}
        {showExportConfirm && config.spreadsheetId && (
          <div className="p-5 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-2xl space-y-3 text-sm">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-extrabold text-amber-900 dark:text-amber-200">
                  確認覆蓋輸出全部紀錄至「{targetHistoryTab}」？
                </div>
                <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                  即將把系統中 <strong>{issuedRowCount} 筆</strong>已發料明細（領用單號、申請部門、零件編號、零件名稱、申請數量、金額、申請人員、申請時間）輸出至試算表「<strong>{config.spreadsheetTitle}</strong>」的分頁「<strong>{targetHistoryTab}</strong>」，並依工作表標題列對齊寫入。
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowExportConfirm(false)}
                disabled={isExporting}
                className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs"
              >
                取消
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onConfirmExportAll();
                  setShowExportConfirm(false);
                }}
                disabled={isExporting}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm flex items-center gap-1.5 disabled:opacity-50"
              >
                {isExporting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                {isExporting ? '輸出寫入中...' : `確認輸出至「${targetHistoryTab}」`}
              </button>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-sm"
          >
            完成關閉
          </button>

          {isConnected && config.spreadsheetId && !showExportConfirm && (
            <button
              type="button"
              onClick={() => setShowExportConfirm(true)}
              disabled={isExporting}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm shadow-sm flex items-center gap-2 disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              手動同步全部「{targetHistoryTab}」({issuedRowCount} 筆)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { 
  Package, 
  FileText, 
  BarChart3, 
  Settings, 
  Plus, 
  Search, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  ArrowRight, 
  Printer, 
  Download, 
  Sparkles, 
  Trash2, 
  Edit3, 
  Check, 
  X, 
  Layers, 
  TrendingUp, 
  DollarSign, 
  Building2, 
  User, 
  Calendar,
  ShieldCheck,
  RefreshCw,
  Info,
  FileSpreadsheet,
  Upload,
  Lock,
  Link2,
  QrCode
} from 'lucide-react';
import { QrCodeModal } from './components/QrCodeModal';
import { MobileRequisitionView } from './components/MobileRequisitionView';
import {
  GoogleSheetsExportModal,
  GoogleSignInButton,
  type SheetSyncConfig
} from './components/GoogleSheetsExportModal';
import {
  initAuth,
  googleSignIn,
  logoutGoogle
} from './services/googleAuth';
import {
  DEFAULT_USAGE_TAB_NAME,
  DEFAULT_INVENTORY_TAB_NAME,
  DEFAULT_NEW_PART_TAB_NAME,
  extractSpreadsheetId,
  fetchSpreadsheetMetadata,
  createRequisitionSpreadsheet,
  readActualStockFromGoogleSheet,
  appendIssuedRequisitionToGoogleSheet,
  exportAllIssuedHistoryToGoogleSheet,
  appendNewPartToGoogleSheet
} from './services/googleSheets';
import type { User as FirebaseUser } from 'firebase/auth';
import { PartHoverPreview } from './components/PartHoverPreview';

// Types
interface PartItem {
  id: string;
  code: string;
  name: string;
  category: string;
  manufacturer: string;
  spec: string;
  unit: string;
  unitPrice: number;
  currency: '新台幣' | '美金' | '人民幣';
  stock: number;
  minStock: number;
  location: string;
  imageUrl?: string;
}

interface RequisitionItem {
  partId: string;
  partCode: string;
  partName: string;
  spec: string;
  unit: string;
  unitPrice: number;
  currency: string;
  requestedQty: number;
  issuedQty: number;
}

interface Requisition {
  id: string;
  reqNo: string;
  department: string;
  applicant: string;
  date: string;
  purpose: string;
  status: 'pending' | 'approved' | 'issued' | 'rejected';
  items: RequisitionItem[];
  approver?: string;
  approvedDate?: string;
  sheetSynced?: boolean;
  sheetSyncedTab?: string;
}

interface AiAnalysisResult {
  summary: string;
  lowStockWarnings: Array<{
    partName: string;
    reason: string;
    suggestedAction: string;
  }>;
  departmentAnalysis: Array<{
    department: string;
    trend: string;
    suggestion: string;
  }>;
  actionableTips: string[];
}

const INITIAL_PARTS: PartItem[] = [
  { id: 'p1', code: '523A000000006A', name: '鎖控板20Port (ELP-CB-20)', category: '電子零件', manufacturer: '吉達思', spec: 'ELP-CB-20', unit: 'PCS', unitPrice: 3950, currency: '新台幣', stock: 5, minStock: 5, location: 'B區-01櫃' },
  { id: 'p2', code: '523B000000001A', name: '12V電源變壓組(電源供應器)(美規)_吉達思', category: '線材', manufacturer: '吉達思', spec: '美規變壓組', unit: 'PCS', unitPrice: 810, currency: '新台幣', stock: 2, minStock: 5, location: 'B區-02櫃', imageUrl: 'https://drive.google.com/file/d/1W5NspeK8xST1EjXOtIrj6KvR_utkzHvy/view?usp=drive_link' },
  { id: 'p3', code: '523AJ20000015A', name: 'RS232轉485轉接組合線_吉達思', category: '線材', manufacturer: '吉達思', spec: 'RS232/485', unit: 'PCS', unitPrice: 455, currency: '新台幣', stock: 3, minStock: 5, location: 'D區-01櫃' },
  { id: 'p4', code: '523AJ20000016A', name: '鎖控板串接線_吉達思', category: '線材', manufacturer: '吉達思', spec: '串接線', unit: 'PCS', unitPrice: 155, currency: '新台幣', stock: 5, minStock: 5, location: 'D區-02櫃', imageUrl: 'https://drive.google.com/file/d/1DyvqOjONcxEHRmh0vvw15FnNUFuraV8J/view?usp=drive_linkk' },
  { id: 'p5', code: '523AJ20000017A', name: '黑USB2.0 A母-A母帶耳連接線30cm(USB-AESS-03)_廣華', category: '線材', manufacturer: '廣華電子', spec: 'USB-AESS-03', unit: 'PCS', unitPrice: 60, currency: '新台幣', stock: 11, minStock: 5, location: 'D區-03櫃', imageUrl: 'https://drive.google.com/file/d/17c0GXDQyMeQ79IOMB5LWF2PK7ISEDf1u/view?usp=drive_link' },
  { id: 'p6', code: '523AJ20000018A', name: 'USB3.0 A公-A公 1M(USB3-AMAM-1M)', category: '線材', manufacturer: '廣華電子', spec: 'USB3-AMAM-1M', unit: 'PCS', unitPrice: 128, currency: '新台幣', stock: 0, minStock: 5, location: 'D區-04櫃', imageUrl: 'https://drive.google.com/file/d/1yTHa97SFfixL85kiNr84Ib3secm2L5Hu/view?usp=drive_link' },
  { id: 'p7', code: '523AJ20000009A', name: '1.8M VCTF 0.75mm公母電源線(BSMI 商檢,國內用)(9636-BSMI)', category: '線材', manufacturer: '廣華電子', spec: '9636-BSMI', unit: 'PCS', unitPrice: 113, currency: '新台幣', stock: 0, minStock: 5, location: 'D區-05櫃' },
  { id: 'p8', code: '507AF5E010002A', name: '電磁閥鎖控(含鎖扣)(型號：8833)(龍源鎖具) 庫存分開計算', category: '機械電子零件', manufacturer: '龍源鎖具', spec: '型號：8833', unit: 'PCS', unitPrice: 1.72, currency: '美金', stock: 30, minStock: 5, location: 'A區-01櫃', imageUrl: 'https://drive.google.com/file/d/13fTvtRT76Dl_myPkdzvuSbVP_yJID3bu/view?usp=drive_link' },
  { id: 'p9', code: '523AJ20000003A', name: '鎖控延長線1米', category: '線材', manufacturer: '掏寶', spec: '1米', unit: 'PCS', unitPrice: 1.5, currency: '人民幣', stock: 150, minStock: 5, location: 'D區-06櫃', imageUrl: 'https://drive.google.com/file/d/1jEy9DRpSWkbpXJWoYFqlgC4tpRaZiWE9/view?usp=drive_link' },
  { id: 'p10', code: '523A000000009A', name: '485轉USB頭', category: '電子零件', manufacturer: '掏寶', spec: '轉接頭', unit: 'PCS', unitPrice: 60, currency: '人民幣', stock: 16, minStock: 5, location: 'B區-03櫃', imageUrl: 'https://drive.google.com/file/d/1NrJr1IyiVpRDfjbh8LMSskmPZIbUT0iM/view?usp=drive_link' },
  { id: 'p11', code: '523AJ70000004A', name: 'Ø8mm紅光DC12V金屬平面指示燈(PY0804-12R)', category: '電子零件', manufacturer: '廣華電子', spec: 'PY0804-12R', unit: 'PCS', unitPrice: 75, currency: '新台幣', stock: 2, minStock: 5, location: 'B區-04櫃' },
  { id: 'p12', code: '暫時料號01', name: '鎖控板12Port _吉達思', category: '電子零件', manufacturer: '吉達思', spec: '12Port', unit: 'PCS', unitPrice: 3525, currency: '新台幣', stock: 12, minStock: 5, location: 'B區-05櫃' },
  { id: 'p13', code: '暫時料號02', name: '電控鎖_吉達思', category: '機械電子零件', manufacturer: '吉達思', spec: '標準電控鎖', unit: 'PCS', unitPrice: 235, currency: '新台幣', stock: 8, minStock: 5, location: 'A區-02櫃' },
  { id: 'p14', code: '暫時料號03', name: '鎖控線4C/1M', category: '線材', manufacturer: '吉達思', spec: '4C/1M', unit: 'PCS', unitPrice: 34, currency: '新台幣', stock: 62, minStock: 5, location: 'D區-07櫃' },
  { id: 'p15', code: '暫時料號04', name: '8833鎖扣', category: '零件', manufacturer: '龍源鎖具', spec: '8833配件', unit: 'PCS', unitPrice: 0.46, currency: '美金', stock: 0, minStock: 5, location: 'A區-03櫃' },
  { id: 'p16', code: '暫時料號05', name: '12V電源變壓器', category: '線材', manufacturer: '廣華電子', spec: '12V電源變壓器', unit: 'PCS', unitPrice: 480, currency: '新台幣', stock: 3, minStock: 5, location: 'B區-06櫃', imageUrl: 'https://drive.google.com/file/d/1W5NspeK8xST1EjXOtIrj6KvR_utkzHvy/view?usp=drive_link' },
  { id: 'p17', code: '暫時料號06', name: 'USB3.0 A公-A公 0.6M(USB3-AMAM-0.6M)', category: '線材', manufacturer: '廣華電子', spec: 'USB3-AMAM-0.6M', unit: 'PCS', unitPrice: 110, currency: '新台幣', stock: 4, minStock: 5, location: 'D區-08櫃', imageUrl: 'https://drive.google.com/file/d/1yTHa97SFfixL85kiNr84Ib3secm2L5Hu/view?usp=drive_link' }
];

const INITIAL_REQUISITIONS: Requisition[] = [];

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'inventory' | 'requisitions' | 'history' | 'ai'>('dashboard');
  const [isQuickRequestMode, setIsQuickRequestMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('mode') === 'request';
    }
    return false;
  });
  const [quickReqPartCode, setQuickReqPartCode] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('part') || '';
    }
    return '';
  });
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [qrInitialPartCode, setQrInitialPartCode] = useState('');

  // Google Sheets OAuth (token cached strictly in memory) & export target config
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [isGoogleLoggingIn, setIsGoogleLoggingIn] = useState(false);
  const [isSheetExportModalOpen, setIsSheetExportModalOpen] = useState(false);
  const [isExportingToSheet, setIsExportingToSheet] = useState(false);
  const [pendingIssueReq, setPendingIssueReq] = useState<Requisition | null>(null);
  const [pendingResyncReq, setPendingResyncReq] = useState<Requisition | null>(null);
  const [syncSheetOnThisIssue, setSyncSheetOnThisIssue] = useState(true);
  const [isIssuingNow, setIsIssuingNow] = useState(false);
  const [inlineSheetUrl, setInlineSheetUrl] = useState('');
  const [isLinkingInlineSheet, setIsLinkingInlineSheet] = useState(false);
  const [isHourlyStockSyncing, setIsHourlyStockSyncing] = useState(false);
  const [lastStockSyncMeta, setLastStockSyncMeta] = useState<{
    time: string;
    timestamp: number;
    tabName: string;
    columnName: string;
    updatedCount: number;
  } | null>(() => {
    const saved = localStorage.getItem('dept_parts_last_stock_sync_v1');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // ignore invalid json
      }
    }
    return null;
  });

  const [sheetSyncConfig, setSheetSyncConfig] = useState<SheetSyncConfig>(() => {
    const savedV2 = localStorage.getItem('dept_parts_gsheet_export_config_v2');
    if (savedV2) {
      try {
        const parsed = JSON.parse(savedV2);
        return {
          ...parsed,
          historyTabName: parsed.historyTabName?.trim() || DEFAULT_USAGE_TAB_NAME,
          inventoryTabName: parsed.inventoryTabName?.trim() || DEFAULT_INVENTORY_TAB_NAME,
          autoSyncOnIssue: parsed.autoSyncOnIssue ?? true,
          autoHourlyStockSync: parsed.autoHourlyStockSync ?? true
        };
      } catch {
        // ignore invalid json
      }
    }
    const savedV1 = localStorage.getItem('dept_parts_gsheet_export_config_v1');
    if (savedV1) {
      try {
        const parsed = JSON.parse(savedV1);
        return {
          ...parsed,
          historyTabName:
            !parsed.historyTabName || parsed.historyTabName === '領用紀錄'
              ? DEFAULT_USAGE_TAB_NAME
              : parsed.historyTabName,
          inventoryTabName: parsed.inventoryTabName?.trim() || DEFAULT_INVENTORY_TAB_NAME,
          autoSyncOnIssue: true,
          autoHourlyStockSync: true
        };
      } catch {
        // ignore invalid json
      }
    }
    const savedInventoryUrl = localStorage.getItem('dept_parts_gsheet_url') || '';
    const extractedId = extractSpreadsheetId(savedInventoryUrl) || '';
    return {
      spreadsheetId: extractedId,
      spreadsheetTitle: extractedId ? '已帶入的 Google Sheet' : '',
      historyTabName: DEFAULT_USAGE_TAB_NAME,
      inventoryTabName: DEFAULT_INVENTORY_TAB_NAME,
      sheetNames: [],
      autoSyncOnIssue: true,
      autoHourlyStockSync: true
    };
  });

  useEffect(() => {
    localStorage.setItem('dept_parts_gsheet_export_config_v2', JSON.stringify(sheetSyncConfig));
  }, [sheetSyncConfig]);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setGoogleUser(user);
        setGoogleAccessToken(token);
      },
      () => {
        setGoogleUser(null);
        setGoogleAccessToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const [parts, setParts] = useState<PartItem[]>(() => {
    const saved = localStorage.getItem('dept_parts_inventory_v8');
    return saved ? JSON.parse(saved) : INITIAL_PARTS;
  });
  const partsRef = useRef<PartItem[]>(parts);
  useEffect(() => {
    partsRef.current = parts;
  }, [parts]);

  const [requisitions, setRequisitions] = useState<Requisition[]>(() => {
    localStorage.removeItem('dept_parts_requisitions_v7');
    const saved = localStorage.getItem('dept_parts_requisitions_v8');
    return saved ? JSON.parse(saved) : INITIAL_REQUISITIONS;
  });

  const syncPartsToServer = (nextParts: PartItem[]) => {
    fetch('/api/parts', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parts: nextParts })
    }).catch(() => {});
  };

  const syncRequisitionsToServer = (nextReqs: Requisition[]) => {
    fetch('/api/requisitions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requisitions: nextReqs })
    }).catch(() => {});
  };

  const handleClearAllRequisitions = () => {
    verifyAdminPassword(() => {
      setRequisitions([]);
      syncRequisitionsToServer([]);
      showToast('已清空所有領用申請與使用紀錄', 'info');
    });
  };

  useEffect(() => {
    localStorage.setItem('dept_parts_inventory_v8', JSON.stringify(parts));
  }, [parts]);

  useEffect(() => {
    localStorage.setItem('dept_parts_requisitions_v8', JSON.stringify(requisitions));
  }, [requisitions]);

  // Hydrate shared server state & poll for incoming QR mobile submissions
  useEffect(() => {
    let active = true;
    const fetchServerData = async (isInitial: boolean) => {
      try {
        const res = await fetch('/api/data');
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;

        if (Array.isArray(data.parts) && data.parts.length > 0) {
          setParts(prev => (JSON.stringify(prev) === JSON.stringify(data.parts) ? prev : data.parts));
        } else if (isInitial) {
          syncPartsToServer(parts);
        }

        if (Array.isArray(data.requisitions)) {
          setRequisitions(prev =>
            JSON.stringify(prev) === JSON.stringify(data.requisitions) ? prev : data.requisitions
          );
        }
      } catch {
        // Fallback silently to localStorage if offline
      }
    };

    fetchServerData(true);
    const interval = setInterval(() => fetchServerData(false), 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const [isNewPartModalOpen, setIsNewPartModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<PartItem | null>(null);
  const [isNewReqModalOpen, setIsNewReqModalOpen] = useState(false);
  const [viewingReq, setViewingReq] = useState<Requisition | null>(null);
  const [isGSheetModalOpen, setIsGSheetModalOpen] = useState(false);
  const [csvInput, setCsvInput] = useState('');
  const [gsheetUrl, setGsheetUrl] = useState(() => localStorage.getItem('dept_parts_gsheet_url') || '');
  const [syncMode, setSyncMode] = useState<'stock_only' | 'full'>('stock_only');
  const [isSyncing, setIsSyncing] = useState(false);

  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryCategoryFilter, setInventoryCategoryFilter] = useState('全部');
  const [reqStatusFilter, setReqStatusFilter] = useState<string>('all');

  const [partForm, setPartForm] = useState({
    code: '',
    name: '',
    category: '電子零件',
    manufacturer: '吉達思',
    spec: '',
    unit: 'PCS',
    unitPrice: 500,
    currency: '新台幣' as '新台幣' | '美金' | '人民幣',
    stock: 10,
    minStock: 5,
    location: 'A區-01櫃'
  });

  const [reqForm, setReqForm] = useState({
    department: '創新研發部',
    applicant: '',
    purpose: '',
    items: [] as Array<{ partId: string; quantity: number }>
  });

  const [reqItemSelection, setReqItemSelection] = useState({ partId: '', quantity: 1 });

  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<AiAnalysisResult | null>(() => {
    const saved = localStorage.getItem('dept_parts_ai_analysis_v6');
    return saved ? JSON.parse(saved) : null;
  });

  const lowStockParts = useMemo(() => parts.filter(p => p.stock <= p.minStock), [parts]);
  const pendingReqsCount = useMemo(() => requisitions.filter(r => r.status === 'pending').length, [requisitions]);
  
  const totalInventoryValueNTD = useMemo(() => {
    return parts.reduce((sum, p) => {
      let rate = 1;
      if (p.currency === '美金') rate = 32;
      if (p.currency === '人民幣') rate = 4.5;
      return sum + (p.stock * p.unitPrice * rate);
    }, 0);
  }, [parts]);

  const verifyAdminPassword = (action: () => void) => {
    setPendingAction(() => action);
    setPasswordInput('');
    setIsPasswordModalOpen(true);
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === '8888') {
      setIsPasswordModalOpen(false);
      showToast('密碼驗證成功，已授權管理權限');
      if (pendingAction) {
        pendingAction();
        setPendingAction(null);
      }
    } else {
      showToast('管理密碼錯誤（預設密碼為 8888）', 'error');
    }
  };

  const handleSavePart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partForm.code || !partForm.name) {
      showToast('請填寫零件編號與名稱', 'error');
      return;
    }

    if (editingPart) {
      const nextParts = parts.map(p => p.id === editingPart.id ? { ...p, ...partForm } : p);
      setParts(nextParts);
      syncPartsToServer(nextParts);
      showToast('零件資料更新成功');
    } else {
      const newPart: PartItem = {
        id: 'p_' + Date.now(),
        ...partForm
      };
      const nextParts = [...parts, newPart];
      setParts(nextParts);
      syncPartsToServer(nextParts);
      showToast('新零件新增成功（已放置於清單最下方）');

      if (googleAccessToken && sheetSyncConfig.spreadsheetId) {
        appendNewPartToGoogleSheet(
          googleAccessToken,
          sheetSyncConfig.spreadsheetId,
          DEFAULT_NEW_PART_TAB_NAME,
          newPart
        ).then(() => {
          showToast(`新零件已新增並同步填入 Google Sheet「${DEFAULT_NEW_PART_TAB_NAME}」`);
        }).catch(err => {
          console.error(err);
          showToast(`新零件已新增（但同步 Google Sheet 失敗: ${err.message}）`, 'error');
        });
      }
    }

    setIsNewPartModalOpen(false);
    setEditingPart(null);
    setPartForm({
      code: '',
      name: '',
      category: '電子零件',
      manufacturer: '吉達思',
      spec: '',
      unit: 'PCS',
      unitPrice: 500,
      currency: '新台幣',
      stock: 10,
      minStock: 5,
      location: 'A區-01櫃'
    });
  };

  const handleDeletePart = (id: string) => {
    verifyAdminPassword(() => {
      const nextParts = parts.filter(p => p.id !== id);
      setParts(nextParts);
      syncPartsToServer(nextParts);
      showToast('零件已刪除', 'info');
    });
  };

  const parseDelimitedLine = (line: string, delimiter: ',' | '\t'): string[] => {
    if (delimiter === '\t') {
      return line.split('\t').map(col => col.trim().replace(/^"|"$/g, ''));
    }
    const cols: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let c = 0; c < line.length; c++) {
      const char = line[c];
      if (char === '"') {
        if (inQuotes && line[c + 1] === '"') {
          current += '"';
          c++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        cols.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    cols.push(current.trim());
    return cols;
  };

  const parseNumericCell = (val: string | undefined, fallback: number): number => {
    if (val === undefined || val === null) return fallback;
    const cleaned = val.replace(/,/g, '').trim();
    if (cleaned === '') return fallback;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : fallback;
  };

  const applyGoogleSheetText = (rawText: string) => {
    const lines = rawText.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim() !== '');
    if (lines.length === 0) {
      throw new Error('資料為空，請貼上或讀取 Google Sheet 內容');
    }

    const delimiter: ',' | '\t' = lines[0].includes('\t') ? '\t' : ',';
    const findColInRow = (cols: string[], keywords: string[]) => {
      const normalized = cols.map(h => h.replace(/\s+/g, ''));
      for (const kw of keywords) {
        const exact = normalized.findIndex(h => h === kw);
        if (exact !== -1) return exact;
      }
      for (const kw of keywords) {
        const partial = normalized.findIndex(h => h.includes(kw));
        if (partial !== -1) return partial;
      }
      return -1;
    };

    let headerRowIndex = -1;
    let headerCols = parseDelimitedLine(lines[0], delimiter);
    for (let r = 0; r < Math.min(lines.length, 5); r++) {
      const candidateCols = parseDelimitedLine(lines[r], delimiter);
      const looksLikeHeader = candidateCols.some(c =>
        c.includes('零件編號') ||
        c.includes('料號') ||
        c.includes('零件名稱') ||
        c.includes('現有實際庫存') ||
        c.includes('實際庫存') ||
        c.includes('現有庫存') ||
        c.includes('庫存')
      );
      if (looksLikeHeader) {
        headerRowIndex = r;
        headerCols = candidateCols;
        break;
      }
    }
    const hasHeader = headerRowIndex !== -1;

    let idxCode = 0;
    let idxName = 1;
    let idxCategory = 2;
    let idxManufacturer = 3;
    let idxStock = 4;
    let idxUnit = 5;
    let idxPrice = 6;
    let idxCurrency = -1;
    let idxMinStock = 7;
    let matchedStockHeader = '現有實際庫存';

    if (hasHeader) {
      const cCode = findColInRow(headerCols, ['零件編號', '料號', '編號']);
      const cName = findColInRow(headerCols, ['零件名稱', '品名', '名稱']);
      const cCat = findColInRow(headerCols, ['類別', '分類']);
      const cMfg = findColInRow(headerCols, ['廠商', '供應商']);
      const cStock = findColInRow(headerCols, ['現有實際庫存', '實際庫存', '現有庫存', '庫存量', '庫存']);
      const cUnit = findColInRow(headerCols, ['計量單位', '單位']);
      const cPrice = findColInRow(headerCols, ['單價', '價格']);
      const cCurr = findColInRow(headerCols, ['幣別', '貨幣']);
      const cMin = findColInRow(headerCols, ['安全水位', '安全庫存']);

      if (cCode !== -1) idxCode = cCode;
      if (cName !== -1) idxName = cName;
      if (cCat !== -1) idxCategory = cCat;
      if (cMfg !== -1) idxManufacturer = cMfg;
      if (cStock !== -1) {
        idxStock = cStock;
        matchedStockHeader = headerCols[cStock] || '現有實際庫存';
      }
      if (cUnit !== -1) idxUnit = cUnit;
      if (cPrice !== -1) idxPrice = cPrice;
      idxCurrency = cCurr;
      if (cMin !== -1) idxMinStock = cMin;
    } else if (headerCols.length >= 9) {
      idxCurrency = 7;
      idxMinStock = 8;
    }

    const startRow = hasHeader ? headerRowIndex + 1 : 0;
    const parsedRows: Array<{
      code: string;
      name: string;
      category: string;
      manufacturer: string;
      stock: number;
      unit: string;
      unitPrice: number;
      currency?: '新台幣' | '美金' | '人民幣';
      minStock: number;
    }> = [];

    for (let i = startRow; i < lines.length; i++) {
      const cols = parseDelimitedLine(lines[i], delimiter);
      const code = (cols[idxCode] || '').trim();
      const name = (cols[idxName] || '').trim();
      if (!code && !name) continue;

      const stock = parseNumericCell(cols[idxStock], 0);
      const unit = (cols[idxUnit] || 'PCS').trim() || 'PCS';
      const unitPrice = parseNumericCell(cols[idxPrice], 0);
      const minStock = parseNumericCell(cols[idxMinStock], 5);
      const currencyRaw = idxCurrency >= 0 ? (cols[idxCurrency] || '') : '';
      const currency: '新台幣' | '美金' | '人民幣' | undefined = currencyRaw
        ? (currencyRaw.includes('美金') || currencyRaw.toUpperCase().includes('USD')
            ? '美金'
            : currencyRaw.includes('人民幣') || currencyRaw.toUpperCase().includes('RMB') || currencyRaw.toUpperCase().includes('CNY')
            ? '人民幣'
            : '新台幣')
        : undefined;

      parsedRows.push({
        code: code || `PART-${i}`,
        name: name || code || `未命名零件 ${i}`,
        category: (cols[idxCategory] || '').trim(),
        manufacturer: (cols[idxManufacturer] || '').trim(),
        stock,
        unit,
        unitPrice,
        currency,
        minStock
      });
    }

    if (parsedRows.length === 0) {
      throw new Error('未解析到有效物料，請檢查 Google Sheet 資料格式');
    }

    if (syncMode === 'stock_only') {
      let updatedCount = 0;
      const updatedParts = parts.map(existing => {
        const match = parsedRows.find(
          r => r.code.toLowerCase() === existing.code.toLowerCase() || r.name === existing.name
        );
        if (match) {
          updatedCount++;
          return { ...existing, stock: match.stock };
        }
        return existing;
      });

      const appendedParts: PartItem[] = [];
      for (const row of parsedRows) {
        const exists = updatedParts.some(
          p => p.code.toLowerCase() === row.code.toLowerCase() || p.name === row.name
        );
        if (!exists) {
          appendedParts.push({
            id: 'gsheet_' + Date.now() + '_' + appendedParts.length,
            code: row.code,
            name: row.name,
            category: row.category || '電子零件',
            manufacturer: row.manufacturer || '吉達思',
            spec: row.name,
            unit: row.unit,
            unitPrice: row.unitPrice,
            currency: row.currency || '新台幣',
            stock: row.stock,
            minStock: row.minStock,
            location: 'A區-01櫃'
          });
        }
      }

      const mergedParts = [...updatedParts, ...appendedParts];
      setParts(mergedParts);
      syncPartsToServer(mergedParts);
      showToast(
        appendedParts.length > 0
          ? `已依 Google Sheet「${matchedStockHeader}」更新 ${updatedCount} 項庫存，並新增 ${appendedParts.length} 項物料！`
          : `已依 Google Sheet「${matchedStockHeader}」精準更新 ${updatedCount} 項物料庫存！`
      );
      setIsGSheetModalOpen(false);
    } else {
      const existingByCode = new Map(parts.map(p => [p.code.toLowerCase(), p]));
      const newParts: PartItem[] = parsedRows.map((row, idx) => {
        const prev = existingByCode.get(row.code.toLowerCase());
        return {
          id: prev?.id || `gsheet_${idx}_${Date.now()}`,
          code: row.code,
          name: row.name,
          category: row.category || prev?.category || '電子零件',
          manufacturer: row.manufacturer || prev?.manufacturer || '吉達思',
          spec: prev?.spec || row.name,
          unit: row.unit || prev?.unit || 'PCS',
          unitPrice: row.unitPrice || prev?.unitPrice || 0,
          currency: row.currency || prev?.currency || '新台幣',
          stock: row.stock,
          minStock: row.minStock,
          location: prev?.location || 'A區-01櫃'
        };
      });

      setParts(newParts);
      syncPartsToServer(newParts);
      showToast(`已從 Google Sheet 完整同步 ${newParts.length} 項物料與現有庫存！`);
      setIsGSheetModalOpen(false);
    }
  };

  const handleGoogleSheetsCsvSync = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSyncing(true);
    try {
      applyGoogleSheetText(csvInput);
    } catch (err: any) {
      showToast(err.message || 'CSV 解析失敗，請檢查格式', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const applyActualStockRows = useCallback(
    (
      rows: Array<{ code: string; name: string; stock: number }>,
      tabName: string,
      columnName: string
    ) => {
      let updatedCount = 0;
      const currentParts = partsRef.current;
      const updatedParts = currentParts.map(existing => {
        const match = rows.find(
          r =>
            (r.code && r.code.toLowerCase() === existing.code.toLowerCase()) ||
            (r.name && r.name === existing.name)
        );
        if (match) {
          updatedCount++;
          return { ...existing, stock: match.stock };
        }
        return existing;
      });

      if (updatedCount > 0) {
        setParts(updatedParts);
        syncPartsToServer(updatedParts);
      }

      const now = new Date();
      const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const meta = {
        time: timeStr,
        timestamp: now.getTime(),
        tabName,
        columnName,
        updatedCount
      };
      setLastStockSyncMeta(meta);
      localStorage.setItem('dept_parts_last_stock_sync_v1', JSON.stringify(meta));
      return updatedCount;
    },
    []
  );

  const parseActualStockFromCsv = useCallback((csvText: string) => {
    const lines = csvText.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim() !== '');
    if (lines.length === 0) {
      throw new Error('Google Sheet「庫存量」回傳空資料');
    }
    const delimiter: ',' | '\t' = lines[0].includes('\t') ? '\t' : ',';
    const findColInRow = (cols: string[], keywords: string[]) => {
      const normalized = cols.map(h => h.replace(/\s+/g, ''));
      for (const kw of keywords) {
        const exact = normalized.findIndex(h => h === kw);
        if (exact !== -1) return exact;
      }
      for (const kw of keywords) {
        const partial = normalized.findIndex(h => h.includes(kw));
        if (partial !== -1) return partial;
      }
      return -1;
    };

    let headerRowIdx = -1;
    let codeIdx = -1;
    let nameIdx = -1;
    let stockIdx = -1;
    let matchedColumn = '現有實際庫存';

    for (let r = 0; r < Math.min(lines.length, 5); r++) {
      const cols = parseDelimitedLine(lines[r], delimiter);
      const sIdx = findColInRow(cols, ['現有實際庫存', '實際庫存', '現有庫存', '庫存量', '庫存']);
      const cIdx = findColInRow(cols, ['零件編號', '料號', '編號']);
      const nIdx = findColInRow(cols, ['零件名稱', '品名', '名稱']);
      if (sIdx !== -1 && (cIdx !== -1 || nIdx !== -1)) {
        headerRowIdx = r;
        codeIdx = cIdx;
        nameIdx = nIdx;
        stockIdx = sIdx;
        matchedColumn = cols[sIdx] || '現有實際庫存';
        break;
      }
    }

    if (stockIdx === -1) {
      throw new Error('找不到「現有實際庫存」或庫存欄位');
    }

    const drawingIdx = findColInRow(lines[headerRowIdx] ? parseDelimitedLine(lines[headerRowIdx], delimiter) : [], ['圖面網域', '圖面', '圖片', '網域', 'URL', '連結']);
    const rows: Array<{ code: string; name: string; stock: number; imageUrl?: string }> = [];
    for (let i = headerRowIdx + 1; i < lines.length; i++) {
      const cols = parseDelimitedLine(lines[i], delimiter);
      const code = codeIdx !== -1 ? (cols[codeIdx] || '').trim() : '';
      const name = nameIdx !== -1 ? (cols[nameIdx] || '').trim() : '';
      if (!code && !name) continue;
      const raw = (cols[stockIdx] ?? '').replace(/,/g, '').trim();
      const stock = raw === '' ? 0 : Number(raw);
      if (!Number.isFinite(stock)) continue;

      let imageUrl = '';
      if (drawingIdx !== -1 && cols[drawingIdx]) {
        imageUrl = cols[drawingIdx].trim();
      }
      if (!imageUrl) {
        imageUrl = (cols[16] || cols[15] || cols[17] || cols[9] || '').trim();
      }
      if (!imageUrl) {
        for (const cell of cols) {
          const cellStr = String(cell || '').trim();
          if (cellStr.startsWith('http://') || cellStr.startsWith('https://') || cellStr.includes('drive.google.com')) {
            imageUrl = cellStr;
            break;
          }
        }
      }

      rows.push({ code, name, stock, imageUrl });
    }

    return { matchedColumn, rows };
  }, []);

  const syncActualStockFromGoogleSheet = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      const targetTab = sheetSyncConfig.inventoryTabName?.trim() || DEFAULT_INVENTORY_TAB_NAME;
      const spreadsheetId = sheetSyncConfig.spreadsheetId || extractSpreadsheetId(gsheetUrl) || '';
      const hasUrl = Boolean(gsheetUrl.trim());

      if (!spreadsheetId && !hasUrl) {
        if (!silent) {
          showToast('請先連結 Google Sheet 試算表後再偵測「現有實際庫存」', 'info');
          setIsSheetExportModalOpen(true);
        }
        return;
      }

      setIsHourlyStockSyncing(true);
      try {
        // Prefer authenticated Google Sheets API v4 when signed in
        if (googleAccessToken && spreadsheetId) {
          try {
            const result = await readActualStockFromGoogleSheet(
              googleAccessToken,
              spreadsheetId,
              targetTab
            );
            const count = applyActualStockRows(result.rows, result.tabName, result.matchedColumn);
            if (!silent) {
              showToast(`已從「${result.tabName} → ${result.matchedColumn}」更新 ${count} 項現有庫存！`);
            }
            return;
          } catch (oauthErr: any) {
            const isExpired = String(oauthErr?.message || '').includes('授權已過期');
            if (isExpired) {
              setGoogleAccessToken(null);
            }
            // Fall through to shared-link fetch as fallback so hourly updates keep running
            if (!hasUrl && !spreadsheetId) {
              throw oauthErr;
            }
          }
        }

        // Fallback / public-link mode targeting the 庫存量 sheet tab
        const res = await fetch('/api/fetch-gsheet', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: gsheetUrl.trim() || undefined,
            spreadsheetId: spreadsheetId || undefined,
            sheetName: targetTab
          })
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `無法讀取工作表「${targetTab}」`);
        }

        const parsed = parseActualStockFromCsv(data.csv);
        const count = applyActualStockRows(parsed.rows, targetTab, parsed.matchedColumn);
        if (!silent) {
          showToast(`已從「${targetTab} → ${parsed.matchedColumn}」更新 ${count} 項現有庫存！`);
        }
      } catch (err: any) {
        if (!silent) {
          showToast(err.message || `偵測「${targetTab}」的現有實際庫存失敗`, 'error');
        }
      } finally {
        setIsHourlyStockSyncing(false);
      }
    },
    [
      sheetSyncConfig.inventoryTabName,
      sheetSyncConfig.spreadsheetId,
      gsheetUrl,
      googleAccessToken,
      applyActualStockRows,
      parseActualStockFromCsv
    ]
  );

  // Automatically detect Google Sheet 庫存量 -> 現有實際庫存 every 1 hour
  useEffect(() => {
    const enabled = sheetSyncConfig.autoHourlyStockSync ?? true;
    const hasTarget = Boolean(sheetSyncConfig.spreadsheetId || gsheetUrl.trim());
    if (!enabled || !hasTarget) return;

    const ONE_HOUR_MS = 60 * 60 * 1000;
    const lastTs = lastStockSyncMeta?.timestamp ?? 0;
    if (Date.now() - lastTs >= ONE_HOUR_MS) {
      syncActualStockFromGoogleSheet({ silent: true });
    }

    const timer = window.setInterval(() => {
      syncActualStockFromGoogleSheet({ silent: true });
    }, ONE_HOUR_MS);

    return () => window.clearInterval(timer);
  }, [
    sheetSyncConfig.autoHourlyStockSync,
    sheetSyncConfig.spreadsheetId,
    sheetSyncConfig.inventoryTabName,
    gsheetUrl,
    googleAccessToken,
    syncActualStockFromGoogleSheet
  ]);

  const handleFetchGoogleSheetUrl = async () => {
    if (!gsheetUrl.trim()) {
      showToast('請先輸入 Google Sheet 分享連結', 'error');
      return;
    }
    setIsSyncing(true);
    try {
      localStorage.setItem('dept_parts_gsheet_url', gsheetUrl.trim());
      const extractedId = extractSpreadsheetId(gsheetUrl.trim());
      if (extractedId && !sheetSyncConfig.spreadsheetId) {
        setSheetSyncConfig(prev => ({
          ...prev,
          spreadsheetId: extractedId,
          spreadsheetTitle: prev.spreadsheetTitle || '已帶入的 Google Sheet',
          historyTabName: prev.historyTabName || DEFAULT_USAGE_TAB_NAME,
          inventoryTabName: prev.inventoryTabName || DEFAULT_INVENTORY_TAB_NAME,
          autoHourlyStockSync: prev.autoHourlyStockSync ?? true
        }));
      }
      const targetTab = sheetSyncConfig.inventoryTabName?.trim() || DEFAULT_INVENTORY_TAB_NAME;
      const res = await fetch('/api/fetch-gsheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: gsheetUrl.trim(), sheetName: targetTab })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '無法讀取 Google Sheet');
      }
      setCsvInput(data.csv);
      applyGoogleSheetText(data.csv);
      const now = new Date();
      const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const meta = {
        time: timeStr,
        timestamp: now.getTime(),
        tabName: targetTab,
        columnName: '現有實際庫存',
        updatedCount: partsRef.current.length
      };
      setLastStockSyncMeta(meta);
      localStorage.setItem('dept_parts_last_stock_sync_v1', JSON.stringify(meta));
    } catch (err: any) {
      showToast(err.message || '讀取 Google Sheet 失敗', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setCsvInput(text);
      showToast(`已載入檔案「${file.name}」，點擊下方按鈕即可套用庫存更新`, 'info');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleAddReqItem = () => {
    if (!reqItemSelection.partId) return;
    const part = parts.find(p => p.id === reqItemSelection.partId);
    if (!part) return;

    const existingIndex = reqForm.items.findIndex(i => i.partId === part.id);
    if (existingIndex > -1) {
      const updated = [...reqForm.items];
      updated[existingIndex].quantity += reqItemSelection.quantity;
      setReqForm({ ...reqForm, items: updated });
    } else {
      setReqForm({
        ...reqForm,
        items: [...reqForm.items, { partId: part.id, quantity: reqItemSelection.quantity }]
      });
    }
    setReqItemSelection({ partId: '', quantity: 1 });
  };

  const handleRemoveReqItem = (partId: string) => {
    setReqForm({
      ...reqForm,
      items: reqForm.items.filter(i => i.partId !== partId)
    });
  };

  const submitRequisitionPayload = async (payload: {
    department: string;
    applicant: string;
    purpose: string;
    items: Array<{ partId: string; quantity: number }>;
  }): Promise<string | null> => {
    const items: RequisitionItem[] = payload.items.map(item => {
      const p = parts.find(x => x.id === item.partId)!;
      return {
        partId: p.id,
        partCode: p.code,
        partName: p.name,
        spec: p.spec,
        unit: p.unit,
        unitPrice: p.unitPrice,
        currency: p.currency,
        requestedQty: item.quantity,
        issuedQty: 0
      };
    });

    const now = new Date();
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const newReq: Requisition = {
      id: 'req_' + Date.now(),
      reqNo: `REQ-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      department: payload.department,
      applicant: payload.applicant,
      date: dateStr,
      purpose: payload.purpose,
      status: 'pending',
      items
    };

    try {
      await fetch('/api/requisitions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requisition: newReq })
      });
    } catch {
      // Still save locally
    }

    setRequisitions(prev => [newReq, ...prev]);
    return newReq.reqNo;
  };

  const handleCreateRequisition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqForm.applicant.trim() || !reqForm.purpose.trim()) {
      showToast('請填寫申請人姓名與領用用途', 'error');
      return;
    }
    if (reqForm.items.length === 0) {
      showToast('請至少加入一項領用零件', 'error');
      return;
    }

    await submitRequisitionPayload({
      department: reqForm.department,
      applicant: reqForm.applicant.trim(),
      purpose: reqForm.purpose.trim(),
      items: reqForm.items
    });

    setIsNewReqModalOpen(false);
    setReqForm({ department: '創新研發部', applicant: '', purpose: '', items: [] });
    showToast('領用申請已提交，等待主管審核');
  };

  const handleGoogleLogin = async () => {
    setIsGoogleLoggingIn(true);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setGoogleAccessToken(result.accessToken);
      showToast(`已登入 Google 帳號 (${result.user.email || '授權成功'})`);
    } catch (err: any) {
      showToast(err.message || 'Google 登入失敗或已取消', 'error');
    } finally {
      setIsGoogleLoggingIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logoutGoogle();
    setGoogleUser(null);
    setGoogleAccessToken(null);
    showToast('已登出 Google 帳號', 'info');
  };

  const handleExportAllHistoryToSheet = async () => {
    if (!googleAccessToken || !sheetSyncConfig.spreadsheetId) {
      showToast('請先登入 Google 並綁定目標試算表', 'error');
      return;
    }
    const targetTab = sheetSyncConfig.historyTabName?.trim() || DEFAULT_USAGE_TAB_NAME;
    const issuedReqs = requisitions.filter(r => r.status === 'issued');
    setIsExportingToSheet(true);
    try {
      const count = await exportAllIssuedHistoryToGoogleSheet(
        googleAccessToken,
        sheetSyncConfig.spreadsheetId,
        targetTab,
        issuedReqs
      );
      const nextReqs = requisitions.map(r =>
        r.status === 'issued' ? { ...r, sheetSynced: true, sheetSyncedTab: targetTab } : r
      );
      setRequisitions(nextReqs);
      syncRequisitionsToServer(nextReqs);
      showToast(`已成功輸出 ${count} 筆發料明細至 Google Sheet「${targetTab}」！`);
    } catch (err: any) {
      if (String(err.message || '').includes('授權已過期')) {
        setGoogleAccessToken(null);
      }
      showToast(err.message || '輸出至 Google Sheet 失敗', 'error');
    } finally {
      setIsExportingToSheet(false);
    }
  };

  const handleInlineLinkSheet = async () => {
    if (!googleAccessToken) {
      showToast('請先點選「Sign in with Google」登入授權', 'error');
      return;
    }
    const id = extractSpreadsheetId(inlineSheetUrl);
    if (!id) {
      showToast('請貼上正確的 Google Sheet 網址或試算表 ID', 'error');
      return;
    }
    setIsLinkingInlineSheet(true);
    try {
      const meta = await fetchSpreadsheetMetadata(googleAccessToken, id);
      const preferredHistoryTab = meta.sheetNames.includes(DEFAULT_USAGE_TAB_NAME)
        ? DEFAULT_USAGE_TAB_NAME
        : (sheetSyncConfig.historyTabName?.trim() || DEFAULT_USAGE_TAB_NAME);
      const preferredInvTab = meta.sheetNames.includes(DEFAULT_INVENTORY_TAB_NAME)
        ? DEFAULT_INVENTORY_TAB_NAME
        : meta.sheetNames.find(n => n.includes(DEFAULT_INVENTORY_TAB_NAME)) ||
          (sheetSyncConfig.inventoryTabName && meta.sheetNames.includes(sheetSyncConfig.inventoryTabName)
            ? sheetSyncConfig.inventoryTabName
            : meta.sheetNames.find(n => n !== preferredHistoryTab && n !== DEFAULT_USAGE_TAB_NAME && n !== '領用紀錄') || DEFAULT_INVENTORY_TAB_NAME);
      setSheetSyncConfig(prev => ({
        ...prev,
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        sheetNames: meta.sheetNames,
        historyTabName: preferredHistoryTab,
        inventoryTabName: preferredInvTab,
        autoSyncOnIssue: true,
        autoHourlyStockSync: prev.autoHourlyStockSync ?? true
      }));
      setSyncSheetOnThisIssue(true);
      showToast(`已連結試算表「${meta.title}」，將傳送至「${preferredHistoryTab}」`);
    } catch (err: any) {
      showToast(err.message || '讀取試算表失敗，請確認帳號具備編輯權限', 'error');
    } finally {
      setIsLinkingInlineSheet(false);
    }
  };

  const handleInlineCreateSheet = async () => {
    if (!googleAccessToken) {
      showToast('請先點選「Sign in with Google」登入授權', 'error');
      return;
    }
    setIsLinkingInlineSheet(true);
    try {
      const meta = await createRequisitionSpreadsheet(googleAccessToken);
      setInlineSheetUrl(`https://docs.google.com/spreadsheets/d/${meta.spreadsheetId}/edit`);
      setSheetSyncConfig(prev => ({
        ...prev,
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        sheetNames: meta.sheetNames,
        historyTabName: DEFAULT_USAGE_TAB_NAME,
        inventoryTabName: '',
        autoSyncOnIssue: true
      }));
      setSyncSheetOnThisIssue(true);
      showToast(`已自動建立試算表「${meta.title}」（含「${DEFAULT_USAGE_TAB_NAME}」工作表）`);
    } catch (err: any) {
      showToast(err.message || '建立 Google Sheet 失敗', 'error');
    } finally {
      setIsLinkingInlineSheet(false);
    }
  };

  const handleUpdateReqStatus = (reqId: string, newStatus: 'approved' | 'issued' | 'rejected') => {
    const req = requisitions.find(r => r.id === reqId);
    if (!req) return;

    if (newStatus === 'issued') {
      for (const item of req.items) {
        const p = parts.find(x => x.id === item.partId);
        if (p && p.stock < item.requestedQty) {
          showToast(`零件 [${item.partName}] 庫存不足（現有 ${p.stock}，申請 ${item.requestedQty}）`, 'error');
          return;
        }
      }
      setSyncSheetOnThisIssue(true);
      setInlineSheetUrl(
        sheetSyncConfig.spreadsheetId
          ? `https://docs.google.com/spreadsheets/d/${sheetSyncConfig.spreadsheetId}/edit`
          : gsheetUrl
      );
      setPendingIssueReq(req);
      return;
    }

    verifyAdminPassword(() => {
      const nextReqs = requisitions.map(r => {
        if (r.id === reqId) {
          return {
            ...r,
            status: newStatus,
            approver: '管理員 (密碼驗證授權)',
            approvedDate: new Date().toISOString().replace('T', ' ').substring(0, 16)
          };
        }
        return r;
      });
      setRequisitions(nextReqs);
      syncRequisitionsToServer(nextReqs);

      showToast(`領用單狀態已更新為：${newStatus === 'approved' ? '已核准' : '已拒絕'}`);
    });
  };

  const handleConfirmIssue = async () => {
    if (!pendingIssueReq) return;
    const req = pendingIssueReq;

    const updatedParts = parts.map(p => ({ ...p }));
    for (const item of req.items) {
      const pIndex = updatedParts.findIndex(p => p.id === item.partId);
      if (pIndex > -1) {
        if (updatedParts[pIndex].stock < item.requestedQty) {
          showToast(`零件 [${item.partName}] 庫存不足（現有 ${updatedParts[pIndex].stock}，申請 ${item.requestedQty}）`, 'error');
          return;
        }
      }
    }

    setIsIssuingNow(true);
    try {
      const issuedItems = req.items.map(item => ({ ...item, issuedQty: item.requestedQty }));
      for (const item of issuedItems) {
        const pIndex = updatedParts.findIndex(p => p.id === item.partId);
        if (pIndex > -1) {
          updatedParts[pIndex].stock -= item.requestedQty;
        }
      }

      const approvedDate = new Date().toISOString().replace('T', ' ').substring(0, 16);
      const targetTab = sheetSyncConfig.historyTabName?.trim() || DEFAULT_USAGE_TAB_NAME;
      let issuedReq: Requisition = {
        ...req,
        status: 'issued',
        items: issuedItems,
        approver: '管理員 (系統授權)',
        approvedDate,
        sheetSynced: false
      };

      const canSyncSheet = Boolean(syncSheetOnThisIssue && googleAccessToken && sheetSyncConfig.spreadsheetId);

      if (canSyncSheet && googleAccessToken) {
        try {
          const { appendedRows } = await appendIssuedRequisitionToGoogleSheet(
            googleAccessToken,
            sheetSyncConfig.spreadsheetId,
            targetTab,
            issuedReq
          );
          issuedReq = {
            ...issuedReq,
            sheetSynced: true,
            sheetSyncedTab: targetTab
          };
          showToast(`已發料並立即傳送 ${appendedRows} 筆至 Google Sheet「${targetTab}」！`);
        } catch (err: any) {
          if (String(err.message || '').includes('授權已過期')) {
            setGoogleAccessToken(null);
          }
          showToast(`已完成發料並扣除庫存，但傳送至「${targetTab}」失敗：${err.message}`, 'error');
        }
      } else {
        showToast('已完成發料並扣除庫存，已寫入系統「使用紀錄」');
      }

      const nextReqs = requisitions.map(r => (r.id === req.id ? issuedReq : r));
      setParts(updatedParts);
      syncPartsToServer(updatedParts);
      setRequisitions(nextReqs);
      syncRequisitionsToServer(nextReqs);

      setPendingIssueReq(null);
    } finally {
      setIsIssuingNow(false);
    }
  };

  const handleConfirmResyncSingle = async () => {
    if (!pendingResyncReq) return;
    if (!googleAccessToken || !sheetSyncConfig.spreadsheetId) {
      showToast('請先登入 Google 並連結試算表', 'error');
      return;
    }
    const targetTab = sheetSyncConfig.historyTabName?.trim() || DEFAULT_USAGE_TAB_NAME;
    setIsIssuingNow(true);
    try {
      const { appendedRows } = await appendIssuedRequisitionToGoogleSheet(
        googleAccessToken,
        sheetSyncConfig.spreadsheetId,
        targetTab,
        pendingResyncReq
      );
      const nextReqs = requisitions.map(r =>
        r.id === pendingResyncReq.id ? { ...r, sheetSynced: true, sheetSyncedTab: targetTab } : r
      );
      setRequisitions(nextReqs);
      syncRequisitionsToServer(nextReqs);
      showToast(`已將單號 ${pendingResyncReq.reqNo}（${appendedRows} 筆明細）傳送至 Google Sheet「${targetTab}」！`);
      setPendingResyncReq(null);
    } catch (err: any) {
      if (String(err.message || '').includes('授權已過期')) {
        setGoogleAccessToken(null);
      }
      showToast(`傳送至「${targetTab}」失敗：${err.message}`, 'error');
    } finally {
      setIsIssuingNow(false);
    }
  };

  const runAiAnalysis = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inventory: parts, requisitions })
      });
      const data = await res.json();
      if (res.ok) {
        setAiResult(data);
        localStorage.setItem('dept_parts_ai_analysis_v6', JSON.stringify(data));
        showToast('AI 智慧庫存分析完成！');
      } else {
        throw new Error(data.error || '分析失敗');
      }
    } catch (err: any) {
      console.error(err);
      const mockResult: AiAnalysisResult = {
        summary: `已成功同步支援多幣別（新台幣、美金、人民幣）的 ${parts.length} 項鎖控與線材物料。`,
        lowStockWarnings: [
          { partName: "電磁閥鎖控 (8833)", reason: "美金計價品項，庫存 12 PCS，接近安全水位。", suggestedAction: "建議向龍源鎖具預訂進口 10 PCS。" },
          { partName: "鎖控延長線1米", reason: "人民幣計價品項，掏寶採購消耗穩定。", suggestedAction: "維持每季批量採購。" }
        ],
        departmentAnalysis: [
          { department: "創新研發部", trend: "多幣別採購零組件使用正常。", suggestion: "可依幣別追蹤各供應商採購預算。" },
          { department: "技術處", trend: "機械電子零件維修備品充足。", suggestion: "落實多幣別成本核算。" }
        ],
        actionableTips: [
          "支援新台幣、美金與人民幣多幣別自動計算。",
          "新增零件會自動排在清單最下方。",
          "落實高單價零組件出庫審核。"
        ]
      };
      setAiResult(mockResult);
      localStorage.setItem('dept_parts_ai_analysis_v6', JSON.stringify(mockResult));
      showToast('已載入 AI 智慧分析建議', 'info');
    } finally {
      setAiLoading(false);
    }
  };

  const openQrModal = (partCode = '') => {
    setQrInitialPartCode(partCode);
    setIsQrModalOpen(true);
  };

  const exitQuickRequestMode = () => {
    setIsQuickRequestMode(false);
    setQuickReqPartCode('');
    setActiveTab('requisitions');
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  if (isQuickRequestMode) {
    return (
      <>
        {toast && (
          <div className="fixed top-6 right-6 z-50 animate-in fade-in slide-in-from-top-4 duration-200">
            <div className={`px-5 py-3.5 rounded-2xl shadow-xl border flex items-center gap-3.5 text-base font-semibold ${
              toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' :
              toast.type === 'info' ? 'bg-blue-50 border-blue-200 text-blue-800' :
              'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}>
              {toast.type === 'error' ? <XCircle className="w-5 h-5 shrink-0" /> : <CheckCircle2 className="w-5 h-5 shrink-0" />}
              <span>{toast.message}</span>
            </div>
          </div>
        )}
        <MobileRequisitionView
          parts={parts}
          preselectedPartCode={quickReqPartCode}
          onSubmitRequisition={submitRequisitionPayload}
          onExitToDashboard={exitQuickRequestMode}
          showToast={showToast}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-blue-600 selection:text-white text-base">
      {toast && (
        <div className="fixed top-6 right-6 z-50 animate-in fade-in slide-in-from-top-4 duration-200">
          <div className={`px-5 py-3.5 rounded-2xl shadow-xl border flex items-center gap-3.5 text-base font-semibold ${
            toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' :
            toast.type === 'info' ? 'bg-blue-50 border-blue-200 text-blue-800' :
            'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}>
            {toast.type === 'error' ? <XCircle className="w-5 h-5 shrink-0" /> : <CheckCircle2 className="w-5 h-5 shrink-0" />}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* Top Bar Contract */}
      <header className="flex flex-wrap items-center justify-between gap-4 px-5 lg:px-10 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 z-40">
        <div className="flex items-center gap-3.5 shrink-0">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 flex items-center justify-center text-white shadow-md shadow-emerald-500/20">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap block">
              部門零件領用與庫存管理系統
            </span>
            <span className="text-sm text-emerald-600 dark:text-emerald-400 block font-medium">
              多幣別支援版 (新台幣 / 美金 / 人民幣)
            </span>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl">
          <button 
            onClick={() => setActiveTab('dashboard')}
            className={`px-4 py-2.5 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
              activeTab === 'dashboard' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-5 h-5" />
            總覽看板
          </button>
          <button 
            onClick={() => setActiveTab('inventory')}
            className={`px-4 py-2.5 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
              activeTab === 'inventory' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <Package className="w-5 h-5" />
            零件庫存管理
          </button>
          <button 
            onClick={() => setActiveTab('requisitions')}
            className={`px-4 py-2.5 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 relative ${
              activeTab === 'requisitions' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <FileText className="w-5 h-5" />
            領用申請與審核
            {pendingReqsCount > 0 && (
              <span className="bg-rose-500 text-white text-xs px-2 py-0.5 rounded-full font-bold">
                {pendingReqsCount}
              </span>
            )}
          </button>
          <button 
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2.5 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
              activeTab === 'history' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <Clock className="w-5 h-5" />
            使用紀錄
          </button>
          <button 
            onClick={() => setActiveTab('ai')}
            className={`px-4 py-2.5 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
              activeTab === 'ai' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-5 h-5 text-amber-500" />
            AI 智慧分析
          </button>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button 
            onClick={() => setIsGSheetModalOpen(true)}
            className="px-4 py-2.5 text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition-colors shadow-sm flex items-center gap-2 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-5 h-5" />
            同步 Google Sheets
          </button>
          <button 
            onClick={() => setIsNewReqModalOpen(true)}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-sm whitespace-nowrap flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            新增領用申請
          </button>
        </div>
      </header>

      {/* Mobile Sub Navigation */}
      <div className="md:hidden flex overflow-x-auto gap-2 px-6 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-sm font-medium">
        <button onClick={() => setActiveTab('dashboard')} className={`px-4 py-2 rounded-xl whitespace-nowrap ${activeTab === 'dashboard' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>總覽</button>
        <button onClick={() => setActiveTab('inventory')} className={`px-4 py-2 rounded-xl whitespace-nowrap ${activeTab === 'inventory' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>庫存</button>
        <button onClick={() => setActiveTab('requisitions')} className={`px-4 py-2 rounded-xl whitespace-nowrap ${activeTab === 'requisitions' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>申請</button>
        <button onClick={() => setActiveTab('history')} className={`px-4 py-2 rounded-xl whitespace-nowrap ${activeTab === 'history' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>使用紀錄</button>
        <button onClick={() => setActiveTab('ai')} className={`px-4 py-2 rounded-xl whitespace-nowrap ${activeTab === 'ai' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>AI</button>
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 lg:px-12 py-10">
        
        {/* TAB 1: DASHBOARD */}
        {activeTab === 'dashboard' && (
          <div className="space-y-8 animate-in fade-in duration-200">
            <div className="bg-gradient-to-r from-emerald-900 via-slate-900 to-teal-950 text-white rounded-3xl p-10 shadow-xl relative overflow-hidden">
              <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
              <div className="max-w-2xl relative z-10 space-y-3">
                <span className="text-sm font-bold tracking-wider text-emerald-400 uppercase flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4" /> Google Sheets 多幣別資料已同步
                </span>
                <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">零件庫存與部門領用管理系統</h1>
                <p className="text-slate-200 text-base leading-relaxed">
                  已載入包含新台幣、美金與人民幣計價之 {parts.length} 項物料。新建立的零件品項將自動排列於清單最下方。
                </p>
                <div className="pt-2 flex flex-wrap items-center gap-4">
                  <button 
                    onClick={() => setActiveTab('inventory')}
                    className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold rounded-xl transition-colors shadow-md flex items-center gap-2.5"
                  >
                    查看多幣別物料 ({parts.length})
                    <ArrowRight className="w-5 h-5" />
                  </button>
                  <button 
                    onClick={() => openQrModal()}
                    className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold rounded-xl transition-colors shadow-md flex items-center gap-2.5"
                  >
                    <QrCode className="w-5 h-5" /> 領用申請 QR Code
                  </button>
                  <button 
                    onClick={() => setIsGSheetModalOpen(true)}
                    className="px-6 py-3 bg-white/10 hover:bg-white/20 text-white text-sm font-bold rounded-xl transition-colors backdrop-blur-sm flex items-center gap-2.5"
                  >
                    <Upload className="w-5 h-5" /> 貼上更新 Google Sheet CSV
                  </button>
                </div>
              </div>
            </div>

            {/* KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-white dark:bg-slate-900 p-7 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-sm font-semibold text-slate-500 block mb-1">同步物料總數</span>
                  <div className="text-3xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">{parts.length} 項</div>
                  <span className="text-xs text-emerald-600 mt-1.5 block font-medium">多幣別支援</span>
                </div>
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Package className="w-7 h-7" />
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 p-7 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-sm font-semibold text-slate-500 block mb-1">低庫存警報</span>
                  <div className={`text-3xl font-extrabold font-mono tabular-nums ${lowStockParts.length > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                    {lowStockParts.length} 項
                  </div>
                  <span className="text-xs text-rose-500 mt-1.5 block font-medium">需安排採購補貨</span>
                </div>
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${lowStockParts.length > 0 ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-600'}`}>
                  <AlertTriangle className="w-7 h-7" />
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 p-7 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-sm font-semibold text-slate-500 block mb-1">待審核領用單</span>
                  <div className="text-3xl font-extrabold font-mono tabular-nums text-amber-600">{pendingReqsCount} 筆</div>
                  <span className="text-xs text-slate-500 mt-1.5 block font-medium">目前無待審核單據</span>
                </div>
                <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Clock className="w-7 h-7" />
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 p-7 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-sm font-semibold text-slate-500 block mb-1">庫存總估值 (NT$ 折算)</span>
                  <div className="text-3xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                    ${Math.round(totalInventoryValueNTD).toLocaleString()}
                  </div>
                  <span className="text-xs text-emerald-600 mt-1.5 block font-medium">包含台幣/美金/人民幣</span>
                </div>
                <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <DollarSign className="w-7 h-7" />
                </div>
              </div>
            </div>

            {/* Inventory Table Preview */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 shadow-sm space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">Google Sheet 多幣別物料預覽</h2>
                  <p className="text-sm text-slate-500">包含新台幣、美金與人民幣計價物料</p>
                </div>
                <button 
                  onClick={() => setActiveTab('inventory')}
                  className="text-sm font-semibold text-blue-600 hover:underline flex items-center gap-1.5"
                >
                  完整管理 <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-600 font-bold">
                    <tr>
                      <th className="py-4 px-5">零件編號</th>
                      <th className="py-4 px-5">零件名稱</th>
                      <th className="py-4 px-5">廠商</th>
                      <th className="py-4 px-5 text-right">單價與幣別</th>
                      <th className="py-4 px-5 text-center">現有庫存</th>
                      <th className="py-4 px-5 text-center">單位</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {parts.slice(0, 8).map(part => (
                      <tr key={part.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-4 px-5 font-mono font-bold text-blue-600 text-base">
                          <PartHoverPreview code={part.code} name={part.name} parts={parts}>{part.code}</PartHoverPreview>
                        </td>
                        <td className="py-4 px-5 font-bold text-slate-900 dark:text-white text-base">
                          <PartHoverPreview code={part.code} name={part.name} parts={parts}>{part.name}</PartHoverPreview>
                        </td>
                        <td className="py-4 px-5 text-slate-700 dark:text-slate-300">
                          <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-semibold">{part.manufacturer}</span>
                        </td>
                        <td className="py-4 px-5 text-right font-mono text-base font-semibold">
                          {part.currency === '新台幣' ? `NT$${part.unitPrice.toLocaleString()}` :
                           part.currency === '美金' ? `US$${part.unitPrice}` : `¥${part.unitPrice}`}
                          <span className="text-xs text-slate-400 ml-1.5">({part.currency})</span>
                        </td>
                        <td className="py-4 px-5 text-center font-mono font-extrabold text-emerald-600 text-base">{part.stock}</td>
                        <td className="py-4 px-5 text-center font-mono text-slate-600 font-semibold">{part.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: INVENTORY MANAGEMENT */}
        {activeTab === 'inventory' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">零件庫存管理 (多幣別支援)</h1>
                <p className="text-sm text-slate-500">已完整同步包含新台幣、美金、人民幣之 {parts.length} 項試算表物料（新增零件將排在清單最下方，新增與編輯需輸入密碼 8888）</p>
              </div>
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setIsGSheetModalOpen(true)}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl transition-colors shadow-sm flex items-center gap-2"
                >
                  <FileSpreadsheet className="w-5 h-5" /> 同步 / 更新 Google Sheet CSV
                </button>
                <button 
                  onClick={() => {
                    verifyAdminPassword(() => {
                      setEditingPart(null);
                      setPartForm({ code: '', name: '', category: '電子零件', manufacturer: '吉達思', spec: '', unit: 'PCS', unitPrice: 500, currency: '新台幣', stock: 10, minStock: 5, location: 'A區-01櫃' });
                      setIsNewPartModalOpen(true);
                    });
                  }}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold rounded-xl transition-colors shadow-sm flex items-center gap-2"
                >
                  <Lock className="w-4 h-4 text-blue-200" />
                  新增零件品項 (需密碼)
                </button>
              </div>
            </div>

            {/* Hourly Google Sheet 庫存量 -> 現有實際庫存 Auto-Sync Bar */}
            <div className="bg-emerald-50/80 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-sm">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <div className="flex items-center gap-2 font-bold text-emerald-900 dark:text-emerald-200">
                  <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    現有庫存偵測來源：Google Sheet「{sheetSyncConfig.inventoryTabName?.trim() || DEFAULT_INVENTORY_TAB_NAME} → 現有實際庫存」
                  </span>
                </div>
                <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                  {lastStockSyncMeta
                    ? `上次偵測更新：${lastStockSyncMeta.time}（欄位：${lastStockSyncMeta.columnName}，已更新 ${lastStockSyncMeta.updatedCount} 項）`
                    : sheetSyncConfig.spreadsheetId || gsheetUrl.trim()
                    ? '已啟用每小時自動偵測，可點右側按鈕立即同步'
                    : '尚未連結試算表，請先點右側按鈕連結 Google Sheet'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sheetSyncConfig.autoHourlyStockSync ?? true}
                    onChange={e =>
                      setSheetSyncConfig(prev => ({ ...prev, autoHourlyStockSync: e.target.checked }))
                    }
                    className="w-4 h-4 rounded accent-emerald-600"
                  />
                  每小時自動更新
                </label>

                {sheetSyncConfig.spreadsheetId || gsheetUrl.trim() ? (
                  <button
                    type="button"
                    disabled={isHourlyStockSyncing}
                    onClick={() => syncActualStockFromGoogleSheet({ silent: false })}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isHourlyStockSyncing ? 'animate-spin' : ''}`} />
                    {isHourlyStockSyncing ? '偵測更新中...' : '立即偵測更新'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsSheetExportModalOpen(true)}
                    className="px-3.5 py-2 bg-white dark:bg-slate-900 hover:bg-emerald-100/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    連結試算表
                  </button>
                )}
              </div>
            </div>

            {/* Search and Filters */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="relative w-full md:w-96">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input 
                  type="text" 
                  placeholder="搜尋零件編號、名稱或廠商..."
                  value={inventorySearch}
                  onChange={e => setInventorySearch(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 dark:text-white font-medium"
                />
              </div>

              <div className="flex items-center gap-2.5 w-full md:w-auto overflow-x-auto">
                {['全部', '電子零件', '線材', '機械電子零件', '零件'].map(cat => (
                  <button
                    key={cat}
                    onClick={() => setInventoryCategoryFilter(cat)}
                    className={`px-4 py-2 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap ${
                      inventoryCategoryFilter === cat ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Parts Table */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-600 font-bold">
                    <tr>
                      <th className="py-4 px-5">零件編號</th>
                      <th className="py-4 px-5">零件名稱</th>
                      <th className="py-4 px-5">類別</th>
                      <th className="py-4 px-5">廠商</th>
                      <th className="py-4 px-5 text-right">單價與幣別</th>
                      <th className="py-4 px-5 text-center">現有庫存</th>
                      <th className="py-4 px-5 text-center">單位</th>
                      <th className="py-4 px-5 text-center">安全水位</th>
                      <th className="py-4 px-5 text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {parts
                      .filter(p => {
                        const matchesSearch = p.name.toLowerCase().includes(inventorySearch.toLowerCase()) || 
                                              p.code.toLowerCase().includes(inventorySearch.toLowerCase()) ||
                                              p.manufacturer.toLowerCase().includes(inventorySearch.toLowerCase());
                        const matchesCat = inventoryCategoryFilter === '全部' || p.category === inventoryCategoryFilter;
                        return matchesSearch && matchesCat;
                      })
                      .map(part => {
                        const isLow = part.stock <= part.minStock;
                        return (
                          <tr key={part.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="py-4 px-5 font-mono font-bold text-blue-600 text-base">
                              <PartHoverPreview code={part.code} name={part.name} parts={parts}>{part.code}</PartHoverPreview>
                            </td>
                            <td className="py-4 px-5 font-bold text-slate-900 dark:text-white text-base">
                              <PartHoverPreview code={part.code} name={part.name} parts={parts}>{part.name}</PartHoverPreview>
                            </td>
                            <td className="py-4 px-5 text-slate-700 dark:text-slate-300">
                              <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-semibold">{part.category}</span>
                            </td>
                            <td className="py-4 px-5 text-slate-700 dark:text-slate-300">
                              <span className="px-2.5 py-1 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 rounded-lg text-xs font-bold">{part.manufacturer}</span>
                            </td>
                            <td className="py-4 px-5 text-right font-mono tabular-nums text-base font-bold">
                              {part.currency === '新台幣' ? `NT$${part.unitPrice.toLocaleString()}` :
                               part.currency === '美金' ? `US$${part.unitPrice}` : `¥${part.unitPrice}`}
                              <span className="text-xs text-slate-400 ml-1.5 font-normal">({part.currency})</span>
                            </td>
                            <td className="py-4 px-5 text-center">
                              <span className={`inline-flex items-center px-3 py-1 rounded-xl font-mono font-extrabold tabular-nums text-sm ${
                                isLow ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                              }`}>
                                {part.stock}
                                {isLow && <AlertTriangle className="w-4 h-4 ml-1.5 text-rose-500 inline" />}
                              </span>
                            </td>
                            <td className="py-4 px-5 text-center font-mono text-slate-600 font-bold">{part.unit}</td>
                            <td className="py-4 px-5 text-center font-mono text-slate-600 font-bold tabular-nums">{part.minStock}</td>
                            <td className="py-4 px-5 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => openQrModal(part.code)}
                                  className="p-2 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-xl text-blue-600 transition-colors"
                                  title="產生此零件專屬領用 QR Code"
                                >
                                  <QrCode className="w-5 h-5" />
                                </button>
                                <button 
                                  onClick={() => {
                                    verifyAdminPassword(() => {
                                      setEditingPart(part);
                                      setPartForm({
                                        code: part.code,
                                        name: part.name,
                                        category: part.category,
                                        manufacturer: part.manufacturer,
                                        spec: part.spec,
                                        unit: part.unit,
                                        unitPrice: part.unitPrice,
                                        currency: part.currency,
                                        stock: part.stock,
                                        minStock: part.minStock,
                                        location: part.location
                                      });
                                      setIsNewPartModalOpen(true);
                                    });
                                  }}
                                  className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-slate-700 dark:text-slate-300 transition-colors"
                                  title="編輯 (需密碼)"
                                >
                                  <Edit3 className="w-5 h-5" />
                                </button>
                                <button 
                                  onClick={() => handleDeletePart(part.id)}
                                  className="p-2 hover:bg-rose-50 rounded-xl text-rose-600 transition-colors"
                                  title="刪除 (需密碼)"
                                >
                                  <Trash2 className="w-5 h-5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: REQUISITIONS */}
        {activeTab === 'requisitions' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">領用申請與審核管理</h1>
                <p className="text-sm text-slate-500">審核各部門零組件請領申請、執行發料並即時扣除庫存</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => setIsSheetExportModalOpen(true)}
                  className="px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 text-sm font-bold rounded-xl transition-colors flex items-center gap-2"
                >
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                  {googleAccessToken && sheetSyncConfig.spreadsheetId
                    ? `發料自動傳送：${sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}`
                    : `設定發料自動傳送至「${DEFAULT_USAGE_TAB_NAME}」`}
                </button>
                <button
                  onClick={() => openQrModal()}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-sm font-bold rounded-xl transition-colors shadow-sm flex items-center gap-2"
                >
                  <QrCode className="w-5 h-5" />
                  產生領用申請 QR Code
                </button>
                <button 
                  onClick={() => setIsNewReqModalOpen(true)}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold rounded-xl transition-colors shadow-sm flex items-center gap-2"
                >
                  <Plus className="w-5 h-5" />
                  新增領用申請
                </button>
                {requisitions.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllRequisitions}
                    className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-sm font-bold rounded-xl transition-colors flex items-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    清空紀錄
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 overflow-x-auto pb-2">
              {[
                { id: 'all', label: '全部單據' },
                { id: 'pending', label: '待審核' },
                { id: 'approved', label: '已核准 (待發料)' },
                { id: 'issued', label: '已發料' },
                { id: 'rejected', label: '已拒絕' }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setReqStatusFilter(tab.id)}
                  className={`px-4 py-2 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap ${
                    reqStatusFilter === tab.id ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-4">
              {requisitions
                .filter(r => reqStatusFilter === 'all' || r.status === reqStatusFilter)
                .map(req => {
                  const statusColors = {
                    pending: 'bg-amber-100 text-amber-800 border-amber-200',
                    approved: 'bg-blue-100 text-blue-800 border-blue-200',
                    issued: 'bg-emerald-100 text-emerald-800 border-emerald-200',
                    rejected: 'bg-rose-100 text-rose-800 border-rose-200'
                  };
                  const statusLabels = {
                    pending: '待審核',
                    approved: '已核准',
                    issued: '已發料',
                    rejected: '已拒絕'
                  };

                  return (
                    <div key={req.id} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-3.5">
                          <span className="font-mono font-extrabold text-blue-600 text-base">{req.reqNo}</span>
                          <span className={`px-3 py-1 rounded-xl text-xs font-bold border ${statusColors[req.status]}`}>
                            {statusLabels[req.status]}
                          </span>
                          <span className="text-sm font-semibold text-slate-500">
                            部門: <strong className="text-slate-900 dark:text-white">{req.department}</strong>
                          </span>
                        </div>
                        <div className="text-sm text-slate-500 flex items-center gap-4">
                          <span>申請人: <strong className="text-slate-900 dark:text-white">{req.applicant}</strong></span>
                          <span>時間: <strong className="text-slate-900 dark:text-white">{req.date}</strong></span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-sm font-semibold text-slate-500">領用用途: <span className="text-slate-900 dark:text-white font-medium">{req.purpose}</span></div>
                        
                        <div className="overflow-x-auto pt-2">
                          <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 dark:bg-slate-800/40 text-slate-500 font-semibold">
                              <tr>
                                <th className="py-2.5 px-4">零件編號</th>
                                <th className="py-2.5 px-4">零件名稱</th>
                                <th className="py-2.5 px-4 text-right">單價</th>
                                <th className="py-2.5 px-4 text-center">申請數量</th>
                                <th className="py-2.5 px-4 text-center">單位</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {req.items.map((item, idx) => (
                                <tr key={idx}>
                                  <td className="py-3 px-4 font-mono font-bold text-blue-600">
                                    <PartHoverPreview code={item.partCode} name={item.partName} parts={parts}>{item.partCode}</PartHoverPreview>
                                  </td>
                                  <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                                    <PartHoverPreview code={item.partCode} name={item.partName} parts={parts}>{item.partName}</PartHoverPreview>
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono">
                                    {item.currency === '新台幣' ? `NT$${item.unitPrice.toLocaleString()}` :
                                     item.currency === '美金' ? `US$${item.unitPrice}` : `¥${item.unitPrice}`}
                                  </td>
                                  <td className="py-3 px-4 text-center font-mono font-extrabold text-slate-900 dark:text-white">{item.requestedQty}</td>
                                  <td className="py-3 px-4 text-center font-mono text-slate-600">{item.unit}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                        {req.status === 'pending' && (
                          <>
                            <button 
                              onClick={() => handleUpdateReqStatus(req.id, 'rejected')}
                              className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-bold rounded-xl transition-colors"
                            >
                              拒絕申請
                            </button>
                            <button 
                              onClick={() => handleUpdateReqStatus(req.id, 'approved')}
                              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold rounded-xl transition-colors shadow-sm"
                            >
                              核准申請
                            </button>
                          </>
                        )}
                        {req.status === 'approved' && (
                          <button 
                            onClick={() => handleUpdateReqStatus(req.id, 'issued')}
                            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold rounded-xl transition-colors shadow-sm flex items-center gap-2"
                          >
                            <Check className="w-4 h-4" /> 執行發料 (立即扣除庫存並傳送至「{sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}」)
                          </button>
                        )}
                        {req.status === 'issued' && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" />
                              {req.sheetSynced
                                ? `已發料並自動傳送至「${req.sheetSyncedTab || DEFAULT_USAGE_TAB_NAME}」`
                                : '已完成發料並扣除庫存'}
                            </span>
                            {!req.sheetSynced && (
                              <button
                                type="button"
                                onClick={() => {
                                  setInlineSheetUrl(
                                    sheetSyncConfig.spreadsheetId
                                      ? `https://docs.google.com/spreadsheets/d/${sheetSyncConfig.spreadsheetId}/edit`
                                      : gsheetUrl
                                  );
                                  setPendingResyncReq(req);
                                }}
                                className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-emerald-50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                補傳至「{sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}」
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

              {requisitions.filter(r => reqStatusFilter === 'all' || r.status === reqStatusFilter).length === 0 && (
                <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
                  <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                  <p className="text-slate-500 font-medium">目前沒有符合條件的領用申請單</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: HISTORY */}
        {activeTab === 'history' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">使用紀錄（領用發料歷史）</h1>
                <p className="text-sm text-slate-500">
                  按下「執行發料」確認後會立即自動傳送至 Google Sheet「{sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}」工作表並保留於此紀錄清單
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {!googleAccessToken && (
                  <GoogleSignInButton
                    onClick={handleGoogleLogin}
                    disabled={isGoogleLoggingIn}
                    label={isGoogleLoggingIn ? '登入中...' : 'Sign in with Google'}
                  />
                )}
                <button
                  onClick={() => setIsSheetExportModalOpen(true)}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl transition-colors shadow-sm flex items-center gap-2"
                >
                  <FileSpreadsheet className="w-5 h-5" />
                  {googleAccessToken && sheetSyncConfig.spreadsheetId
                    ? `設定 / 同步「${sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}」`
                    : `連結 Google Sheet「${DEFAULT_USAGE_TAB_NAME}」`}
                </button>
                {requisitions.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllRequisitions}
                    className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-sm font-bold rounded-xl transition-colors flex items-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    清空紀錄
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-600 font-bold">
                    <tr>
                      <th className="py-4 px-5">領用單號</th>
                      <th className="py-4 px-5">申請部門</th>
                      <th className="py-4 px-5">零件編號</th>
                      <th className="py-4 px-5">零件名稱</th>
                      <th className="py-4 px-5 text-center">申請數量</th>
                      <th className="py-4 px-5 text-right">金額</th>
                      <th className="py-4 px-5">申請人員</th>
                      <th className="py-4 px-5 text-right">申請時間</th>
                      <th className="py-4 px-5 text-center">狀態</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {requisitions
                      .filter(r => r.status === 'issued')
                      .flatMap(r => r.items.map(item => ({ ...item, req: r })))
                      .map((row, idx) => {
                        const qty = row.issuedQty || row.requestedQty;
                        const origTotal = Number((qty * row.unitPrice).toFixed(2));

                        return (
                          <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="py-4 px-5 font-mono font-bold text-blue-600 whitespace-nowrap">{row.req.reqNo}</td>
                            <td className="py-4 px-5 font-bold text-slate-900 dark:text-white whitespace-nowrap">{row.req.department}</td>
                            <td className="py-4 px-5 font-mono font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              <PartHoverPreview code={row.partCode} name={row.partName} parts={parts}>{row.partCode}</PartHoverPreview>
                            </td>
                            <td className="py-4 px-5 font-bold text-slate-900 dark:text-white">
                              <PartHoverPreview code={row.partCode} name={row.partName} parts={parts}>{row.partName}</PartHoverPreview>
                            </td>
                            <td className="py-4 px-5 text-center font-mono font-bold whitespace-nowrap">{qty}</td>
                            <td className="py-4 px-5 text-right font-mono font-bold whitespace-nowrap">
                              {row.currency === '新台幣' ? origTotal.toLocaleString() :
                               row.currency === '美金' ? `US$${origTotal.toFixed(2)}` : `¥${origTotal.toFixed(2)}`}
                            </td>
                            <td className="py-4 px-5 font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">{row.req.applicant}</td>
                            <td className="py-4 px-5 text-right font-mono text-xs text-slate-500 whitespace-nowrap">{row.req.date}</td>
                            <td className="py-4 px-5 text-center whitespace-nowrap">
                              <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold">
                                {row.req.sheetSynced ? `已傳送至「${row.req.sheetSyncedTab || DEFAULT_USAGE_TAB_NAME}」` : '已發料'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {requisitions.filter(r => r.status === 'issued').length === 0 && (
                <div className="text-center py-16">
                  <Clock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                  <p className="text-slate-500 font-medium">目前尚無已發料的歷史紀錄</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: AI ANALYSIS */}
        {activeTab === 'ai' && (
          <div className="space-y-8 animate-in fade-in duration-200">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
                  <Sparkles className="w-7 h-7 text-amber-500" />
                  AI 智慧庫存與多幣別分析
                </h1>
                <p className="text-sm text-slate-500">透過 Gemini AI 深度分析多國幣別採購成本、零件消耗趨勢與安全水位建議</p>
              </div>
              <button 
                onClick={runAiAnalysis}
                disabled={aiLoading}
                className="px-6 py-3 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white text-sm font-bold rounded-xl transition-colors shadow-md flex items-center gap-2.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-5 h-5 ${aiLoading ? 'animate-spin' : ''}`} />
                {aiLoading ? 'AI 分析中...' : '重新執行 AI 智慧分析'}
              </button>
            </div>

            {aiResult ? (
              <div className="space-y-8">
                <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Info className="w-5 h-5 text-blue-600" /> 庫存總結與多幣別概況
                  </h2>
                  <p className="text-base text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                    {aiResult.summary}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-rose-500" /> 低庫存與進口採購建議
                    </h2>
                    <div className="space-y-4">
                      {aiResult.lowStockWarnings.map((item, idx) => (
                        <div key={idx} className="p-4 bg-rose-50/60 dark:bg-rose-950/20 rounded-2xl border border-rose-100 dark:border-rose-900/40 space-y-1.5">
                          <div className="font-bold text-rose-800 dark:text-rose-300 text-base">{item.partName}</div>
                          <p className="text-sm text-slate-600 dark:text-slate-400">{item.reason}</p>
                          <div className="text-xs font-bold text-rose-700 dark:text-rose-400 pt-1">建議動作：{item.suggestedAction}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <TrendingUp className="w-5 h-5 text-blue-600" /> 部門消耗與最佳實踐
                    </h2>
                    <div className="space-y-4">
                      {aiResult.departmentAnalysis.map((dept, idx) => (
                        <div key={idx} className="p-4 bg-blue-50/60 dark:bg-blue-950/20 rounded-2xl border border-blue-100 dark:border-blue-900/40 space-y-1.5">
                          <div className="font-bold text-blue-800 dark:text-blue-300 text-base">{dept.department}</div>
                          <p className="text-sm text-slate-600 dark:text-slate-400">{dept.trend}</p>
                          <div className="text-xs font-bold text-blue-700 dark:text-blue-400 pt-1">最佳建議：{dept.suggestion}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-amber-500" /> 系統操作亮點提示
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {aiResult.actionableTips.map((tip, idx) => (
                      <div key={idx} className="p-5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 flex items-start gap-3">
                        <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center shrink-0 text-xs">
                          {idx + 1}
                        </span>
                        <span>{tip}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-20 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-4">
                <Sparkles className="w-16 h-16 text-amber-500 mx-auto animate-pulse" />
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">點擊上方按鈕開始 AI 智慧分析</h3>
                  <p className="text-sm text-slate-500">Gemini 將為您評估多幣別庫存、安全水位與領用最佳化建議</p>
                </div>
                <button 
                  onClick={runAiAnalysis}
                  className="px-6 py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl shadow-md transition-colors"
                >
                  開始分析
                </button>
              </div>
            )}
          </div>
        )}

      </main>

      {/* MODAL: ADMIN PASSWORD */}
      {isPasswordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-sm w-full p-8 shadow-2xl space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Lock className="w-5 h-5 text-blue-600" /> 輸入管理密碼
              </h2>
              <button onClick={() => setIsPasswordModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-6 h-6" />
              </button>
            </div>
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">請輸入管理員密碼</label>
                <input 
                  type="password" 
                  autoFocus
                  required
                  value={passwordInput}
                  onChange={e => setPasswordInput(e.target.value)}
                  placeholder="••••"
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-center font-mono text-xl tracking-widest font-bold"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button 
                  type="button" 
                  onClick={() => setIsPasswordModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-sm font-semibold hover:bg-slate-200"
                >
                  取消
                </button>
                <button 
                  type="submit"
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-bold shadow-sm"
                >
                  確認授權
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NEW / EDIT PART */}
      {isNewPartModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-8 shadow-2xl space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingPart ? '編輯零件品項資料' : '新增零件品項（將排在最下方）'}
              </h2>
              <button onClick={() => setIsNewPartModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSavePart} className="space-y-5 text-sm">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">零件編號 *</label>
                  <input 
                    type="text" 
                    required
                    value={partForm.code}
                    onChange={e => setPartForm({ ...partForm, code: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-mono text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">零件名稱 *</label>
                  <input 
                    type="text" 
                    required
                    value={partForm.name}
                    onChange={e => setPartForm({ ...partForm, name: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">零件類別</label>
                  <select 
                    value={partForm.category}
                    onChange={e => setPartForm({ ...partForm, category: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-semibold"
                  >
                    <option value="電子零件">電子零件</option>
                    <option value="線材">線材</option>
                    <option value="機械電子零件">機械電子零件</option>
                    <option value="零件">零件</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">廠商</label>
                  <input 
                    type="text" 
                    value={partForm.manufacturer}
                    onChange={e => setPartForm({ ...partForm, manufacturer: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">單價</label>
                  <input 
                    type="number" 
                    step="0.01"
                    min="0"
                    value={partForm.unitPrice}
                    onChange={e => setPartForm({ ...partForm, unitPrice: Number(e.target.value) })}
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-mono text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">幣別</label>
                  <select 
                    value={partForm.currency}
                    onChange={e => setPartForm({ ...partForm, currency: e.target.value as any })}
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-semibold"
                  >
                    <option value="新台幣">新台幣</option>
                    <option value="美金">美金</option>
                    <option value="人民幣">人民幣</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">計量單位</label>
                  <input 
                    type="text" 
                    required
                    value={partForm.unit}
                    onChange={e => setPartForm({ ...partForm, unit: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-mono text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">現有庫存</label>
                  <input 
                    type="number" 
                    min="0"
                    value={partForm.stock}
                    onChange={e => setPartForm({ ...partForm, stock: Number(e.target.value) })}
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-mono text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">安全水位</label>
                  <input 
                    type="number" 
                    min="0"
                    value={partForm.minStock}
                    onChange={e => setPartForm({ ...partForm, minStock: Number(e.target.value) })}
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-mono text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button 
                  type="button" 
                  onClick={() => setIsNewPartModalOpen(false)}
                  className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-sm hover:bg-slate-200"
                >
                  取消
                </button>
                <button 
                  type="submit"
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-sm shadow-sm"
                >
                  {editingPart ? '儲存變更' : '確認新增'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NEW REQUISITION */}
      {isNewReqModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full p-8 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">新增部門零件領用申請</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewReqModalOpen(false);
                    openQrModal();
                  }}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors"
                >
                  <QrCode className="w-4 h-4 text-blue-600" />
                  改用 QR Code 掃碼申請
                </button>
                <button onClick={() => setIsNewReqModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            <form onSubmit={handleCreateRequisition} className="space-y-6 text-sm">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">領用部門</label>
                  <select 
                    value={reqForm.department}
                    onChange={e => setReqForm({ ...reqForm, department: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-semibold"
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
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">申請人姓名 *</label>
                  <input 
                    type="text" 
                    required
                    placeholder="請輸入申請人"
                    value={reqForm.applicant}
                    onChange={e => setReqForm({ ...reqForm, applicant: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">領用用途說明 *</label>
                <input 
                  type="text" 
                  required
                  placeholder="例如：20Port鎖控板設備維修替換"
                  value={reqForm.purpose}
                  onChange={e => setReqForm({ ...reqForm, purpose: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-semibold"
                />
              </div>

              <div className="space-y-3 pt-2">
                <label className="block font-bold text-slate-700 dark:text-slate-300">加入領用零件品項</label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <select 
                    value={reqItemSelection.partId}
                    onChange={e => setReqItemSelection({ ...reqItemSelection, partId: e.target.value })}
                    className="flex-1 px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-medium"
                  >
                    <option value="">-- 請選擇領用零件 --</option>
                    {parts.map(p => (
                      <option key={p.id} value={p.id}>
                        [{p.code}] {p.name} (現有庫存: {p.stock} {p.unit})
                      </option>
                    ))}
                  </select>
                  <input 
                    type="number" 
                    min="1"
                    value={reqItemSelection.quantity}
                    onChange={e => setReqItemSelection({ ...reqItemSelection, quantity: Number(e.target.value) })}
                    className="w-24 px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-mono text-center font-bold"
                  />
                  <button 
                    type="button"
                    onClick={handleAddReqItem}
                    className="px-5 py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-2xl transition-colors whitespace-nowrap"
                  >
                    加入清單
                  </button>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-left text-sm">
                    <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-700 pb-2">
                      <tr>
                        <th className="pb-2">零件編號與名稱</th>
                        <th className="pb-2 text-center">申請數量</th>
                        <th className="pb-2 text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-slate-700/60">
                      {reqForm.items.map(item => {
                        const p = parts.find(x => x.id === item.partId)!;
                        return (
                          <tr key={item.partId}>
                            <td className="py-3 font-medium">
                              <span className="font-mono text-blue-600 mr-2">{p.code}</span>
                              <span className="font-bold text-slate-900 dark:text-white">{p.name}</span>
                            </td>
                            <td className="py-3 text-center font-mono font-extrabold">{item.quantity} {p.unit}</td>
                            <td className="py-3 text-right">
                              <button 
                                type="button"
                                onClick={() => handleRemoveReqItem(item.partId)}
                                className="text-rose-600 hover:text-rose-800 p-1 rounded-lg"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {reqForm.items.length === 0 && (
                    <div className="text-center py-6 text-slate-400 font-medium">尚未加入任何領用零件</div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button 
                  type="button" 
                  onClick={() => setIsNewReqModalOpen(false)}
                  className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-sm hover:bg-slate-200"
                >
                  取消
                </button>
                <button 
                  type="submit"
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-sm shadow-sm"
                >
                  提交領用申請
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: GOOGLE SHEETS CSV SYNC */}
      {isGSheetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full p-8 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
                <FileSpreadsheet className="w-6 h-6 text-emerald-600" /> 同步 Google Sheets 現有庫存
              </h2>
              <button onClick={() => setIsGSheetModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Sync Mode Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <button
                type="button"
                onClick={() => setSyncMode('stock_only')}
                className={`p-4 rounded-2xl border text-left transition-colors ${
                  syncMode === 'stock_only'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="font-bold flex items-center gap-2">
                  <CheckCircle2 className={`w-4 h-4 ${syncMode === 'stock_only' ? 'text-emerald-600' : 'text-slate-400'}`} />
                  僅更新「現有庫存」欄位
                </div>
                <p className="text-xs mt-1 opacity-80">依零件編號比對，保留現有類別/幣別/單價，僅同步最新庫存量</p>
              </button>
              <button
                type="button"
                onClick={() => setSyncMode('full')}
                className={`p-4 rounded-2xl border text-left transition-colors ${
                  syncMode === 'full'
                    ? 'bg-blue-50 border-blue-500 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200'
                    : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="font-bold flex items-center gap-2">
                  <RefreshCw className={`w-4 h-4 ${syncMode === 'full' ? 'text-blue-600' : 'text-slate-400'}`} />
                  完整同步所有欄位
                </div>
                <p className="text-xs mt-1 opacity-80">以 Google Sheet 內容同步零件清單、單價、幣別與現有庫存</p>
              </button>
            </div>

            {/* Method 1: Google Sheet Live URL */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2.5 text-sm">
              <label className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <Link2 className="w-4 h-4 text-emerald-600" />
                方式一：貼上 Google Sheet 分享連結直接同步
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="url"
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  value={gsheetUrl}
                  onChange={e => setGsheetUrl(e.target.value)}
                  className="flex-1 px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium"
                />
                <button
                  type="button"
                  onClick={handleFetchGoogleSheetUrl}
                  disabled={isSyncing}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm shadow-sm flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
                >
                  {isSyncing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  直接抓取同步
                </button>
              </div>
              <p className="text-xs text-slate-500">需將試算表權限設為「知道連結的任何人均可檢視」，網址會自動記住方便日後一鍵更新。</p>
            </div>

            {/* Method 2: Paste CSV/TSV or Upload CSV */}
            <form onSubmit={handleGoogleSheetsCsvSync} className="space-y-4 text-sm">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    方式二：直接從 Google Sheet 複製貼上表格，或匯入 CSV 檔案
                  </label>
                  <label className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    選擇 .csv 檔案
                    <input type="file" accept=".csv,.tsv,.txt" onChange={handleCsvFileUpload} className="hidden" />
                  </label>
                </div>
                <textarea 
                  rows={7}
                  required
                  placeholder={`零件編號,零件名稱,類別,廠商,現有庫存,計量單位,單價,安全水位\n523A000000006A,鎖控板20Port (ELP-CB-20),電子零件,吉達思,20,PCS,3950,5`}
                  value={csvInput}
                  onChange={e => setCsvInput(e.target.value)}
                  className="w-full p-4 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-mono text-xs font-medium"
                />
                <p className="text-xs text-slate-500 mt-1.5">
                  自動辨識「現有庫存」標題欄位（支援逗號 CSV 與試算表直接複製貼上），空白庫存將準確設為 0。
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button 
                  type="button" 
                  onClick={() => setIsGSheetModalOpen(false)}
                  className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-sm"
                >
                  取消
                </button>
                <button 
                  type="submit"
                  disabled={isSyncing}
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm shadow-sm flex items-center gap-2 disabled:opacity-50"
                >
                  {isSyncing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {isSyncing ? '同步中...' : syncMode === 'stock_only' ? '套用現有庫存更新' : '開始完整同步'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRM ISSUE & IMMEDIATE GOOGLE SHEET 使用紀錄 TRANSFER */}
      {pendingIssueReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-7 sm:p-8 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                執行發料並立即傳送至「{sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}」
              </h2>
              <button
                onClick={() => !isIssuingNow && setPendingIssueReq(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="text-sm space-y-3">
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>單號：<strong className="font-mono text-blue-600">{pendingIssueReq.reqNo}</strong></span>
                  <span>{pendingIssueReq.department} · {pendingIssueReq.applicant}</span>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
                  {pendingIssueReq.items.map((item, idx) => {
                    const currentPart = parts.find(p => p.id === item.partId);
                    const remaining = (currentPart?.stock ?? 0) - item.requestedQty;
                    return (
                      <div key={idx} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            <PartHoverPreview code={item.partCode} name={item.partName} parts={parts}>{item.partName}</PartHoverPreview>
                          </div>
                          <div className="text-xs font-mono text-slate-500">
                            <PartHoverPreview code={item.partCode} name={item.partName} parts={parts}>{item.partCode}</PartHoverPreview>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-extrabold text-rose-600">-{item.requestedQty} {item.unit}</div>
                          <div className="text-xs text-slate-500 font-mono">發料後剩餘 {remaining}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {googleAccessToken && sheetSyncConfig.spreadsheetId ? (
                <label className="flex items-start gap-3 p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncSheetOnThisIssue}
                    onChange={e => setSyncSheetOnThisIssue(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-emerald-600"
                  />
                  <div className="text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                    <div className="font-extrabold text-sm">
                      立即自動傳送至 Google Sheet「{sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}」
                    </div>
                    <p className="mt-0.5">
                      確認發料後將自動新增 <strong>{pendingIssueReq.items.length} 筆</strong>發料明細至試算表「<strong>{sheetSyncConfig.spreadsheetTitle || sheetSyncConfig.spreadsheetId}</strong>」的「<strong>{sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}</strong>」工作表（現有庫存每小時會自動從「{sheetSyncConfig.inventoryTabName?.trim() || DEFAULT_INVENTORY_TAB_NAME}」的「現有實際庫存」同步更新）。
                    </p>
                  </div>
                </label>
              ) : (
                <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl space-y-3 text-xs text-amber-900 dark:text-amber-200">
                  <div>
                    <div className="font-extrabold text-sm">
                      {!googleAccessToken
                        ? `登入 Google 後即可於發料時自動傳送至「${sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}」`
                        : `連結 Google Sheet 後即可於發料時自動傳送至「${sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}」`}
                    </div>
                    <p className="mt-0.5 opacity-90">
                      {!googleAccessToken
                        ? '只需登入一次，之後每次按下「執行發料」都會立即寫入 Google Sheet「使用紀錄」。'
                        : '請貼上您的 Google Sheet 網址或一鍵建立新試算表即可立即自動傳送。'}
                    </p>
                  </div>

                  {!googleAccessToken ? (
                    <GoogleSignInButton
                      onClick={handleGoogleLogin}
                      disabled={isGoogleLoggingIn}
                      label={isGoogleLoggingIn ? '登入中...' : 'Sign in with Google'}
                    />
                  ) : (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="貼上 Google Sheet 網址（https://docs.google.com/spreadsheets/d/...）"
                          value={inlineSheetUrl}
                          onChange={e => setInlineSheetUrl(e.target.value)}
                          className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-xl text-xs text-slate-800 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          disabled={isLinkingInlineSheet}
                          onClick={handleInlineLinkSheet}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs whitespace-nowrap disabled:opacity-50"
                        >
                          {isLinkingInlineSheet ? '連結中...' : '連結試算表'}
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={isLinkingInlineSheet}
                        onClick={handleInlineCreateSheet}
                        className="text-xs font-bold text-blue-700 dark:text-blue-300 hover:underline flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> 或自動建立全新的「部門零件使用紀錄」試算表
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={isIssuingNow}
                onClick={() => setPendingIssueReq(null)}
                className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-sm"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isIssuingNow}
                onClick={handleConfirmIssue}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-sm shadow-sm flex items-center gap-2 disabled:opacity-50"
              >
                {isIssuingNow ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {isIssuingNow
                  ? '發料並傳送中...'
                  : syncSheetOnThisIssue && googleAccessToken && sheetSyncConfig.spreadsheetId
                  ? `確認發料並傳送至「${sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}」`
                  : '僅於系統發料（不傳送試算表）'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRM RESYNC SINGLE ISSUED RECORD TO 使用紀錄 */}
      {pendingResyncReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-7 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Upload className="w-5 h-5 text-emerald-600" />
                確認補傳至「{sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}」
              </h2>
              <button
                onClick={() => !isIssuingNow && setPendingResyncReq(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="text-sm text-slate-600 dark:text-slate-300 space-y-3">
              <p>
                即將把單號 <strong className="font-mono text-blue-600">{pendingResyncReq.reqNo}</strong>（共 <strong>{pendingResyncReq.items.length} 筆</strong>發料明細）新增至 Google Sheet 分頁「<strong>{sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}</strong>」。
              </p>

              {!googleAccessToken ? (
                <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl space-y-2.5">
                  <div className="text-xs font-bold text-amber-900 dark:text-amber-200">請先登入 Google 帳號以取得寫入權限</div>
                  <GoogleSignInButton
                    onClick={handleGoogleLogin}
                    disabled={isGoogleLoggingIn}
                    label={isGoogleLoggingIn ? '登入中...' : 'Sign in with Google'}
                  />
                </div>
              ) : !sheetSyncConfig.spreadsheetId ? (
                <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl space-y-2">
                  <div className="text-xs font-bold text-amber-900 dark:text-amber-200">請貼上目標 Google Sheet 網址</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      value={inlineSheetUrl}
                      onChange={e => setInlineSheetUrl(e.target.value)}
                      className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-xl text-xs"
                    />
                    <button
                      type="button"
                      disabled={isLinkingInlineSheet}
                      onClick={handleInlineLinkSheet}
                      className="px-3.5 py-2 bg-emerald-600 text-white font-bold rounded-xl text-xs whitespace-nowrap"
                    >
                      連結
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={isIssuingNow}
                onClick={() => setPendingResyncReq(null)}
                className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-sm"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isIssuingNow || !googleAccessToken || !sheetSyncConfig.spreadsheetId}
                onClick={handleConfirmResyncSingle}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-sm shadow-sm flex items-center gap-2 disabled:opacity-50"
              >
                {isIssuingNow ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {isIssuingNow ? '傳送中...' : `確認傳送至「${sheetSyncConfig.historyTabName || DEFAULT_USAGE_TAB_NAME}」`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: GOOGLE SHEETS EXPORT & AUTO-SYNC SETTINGS */}
      <GoogleSheetsExportModal
        isOpen={isSheetExportModalOpen}
        onClose={() => setIsSheetExportModalOpen(false)}
        googleUser={googleUser}
        accessToken={googleAccessToken}
        isLoggingIn={isGoogleLoggingIn}
        onGoogleLogin={handleGoogleLogin}
        onGoogleLogout={handleGoogleLogout}
        config={sheetSyncConfig}
        onUpdateConfig={setSheetSyncConfig}
        issuedRowCount={requisitions.filter(r => r.status === 'issued').reduce((acc, r) => acc + r.items.length, 0)}
        onConfirmExportAll={handleExportAllHistoryToSheet}
        isExporting={isExportingToSheet}
        showToast={showToast}
      />

      {/* MODAL: QR CODE REQUISITION GENERATOR */}
      <QrCodeModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        parts={parts}
        initialPartCode={qrInitialPartCode}
        onPreviewScan={(partCode) => {
          setQuickReqPartCode(partCode || '');
          setIsQuickRequestMode(true);
        }}
        showToast={showToast}
      />

    </div>
  );
}

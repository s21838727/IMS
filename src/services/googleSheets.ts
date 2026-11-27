export interface SheetMetadata {
  spreadsheetId: string;
  title: string;
  sheetNames: string[];
}

export interface SheetRequisitionItem {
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

export interface SheetRequisition {
  id: string;
  reqNo: string;
  department: string;
  applicant: string;
  date: string;
  purpose: string;
  status: 'pending' | 'approved' | 'issued' | 'rejected';
  items: SheetRequisitionItem[];
  approver?: string;
  approvedDate?: string;
}

export interface SheetPartStock {
  id: string;
  code: string;
  name: string;
  stock: number;
}

export const DEFAULT_USAGE_TAB_NAME = '使用紀錄';
export const DEFAULT_INVENTORY_TAB_NAME = '庫存量';

export const HISTORY_HEADERS = [
  '領用單號',
  '申請部門',
  '零件編號',
  '零件名稱',
  '申請數量',
  '金額',
  '申請人員',
  '申請時間'
];

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

function escapeSheetTitle(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

function colIndexToLetter(index: number): string {
  let letter = '';
  let n = index;
  while (n >= 0) {
    letter = String.fromCharCode((n % 26) + 65) + letter;
    n = Math.floor(n / 26) - 1;
  }
  return letter;
}

function isLegacyHeaderRow(headers: string[]): boolean {
  const normalized = headers.map(h => String(h || '').replace(/\s+/g, ''));
  return normalized.includes('原幣總額') || normalized.includes('折算台幣(NT$)');
}

function mapHeaderToCellValue(
  header: string,
  req: SheetRequisition,
  item: SheetRequisitionItem
): string | number {
  const h = String(header || '').replace(/\s+/g, '');
  const qty = item.issuedQty || item.requestedQty;
  const origTotal = Number((qty * item.unitPrice).toFixed(2));
  const formattedAmount: string | number =
    item.currency === '新台幣'
      ? origTotal
      : item.currency === '美金'
      ? `US$${origTotal.toFixed(2)}`
      : `¥${origTotal.toFixed(2)}`;

  if (h.includes('領用單號') || h.includes('單號')) return req.reqNo;
  if (h.includes('申請部門') || h.includes('領用部門') || h.includes('部門')) return req.department;
  if (h.includes('零件編號') || h.includes('料號')) return item.partCode;
  if (h.includes('零件名稱') || h.includes('品名')) return item.partName;
  if (h.includes('申請數量') || h.includes('領用數量') || h.includes('數量')) return qty;
  if (h.includes('金額') || h.includes('總額')) return formattedAmount;
  if (h.includes('申請人員') || h.includes('申請人')) return req.applicant;
  if (h.includes('申請時間') || h.includes('發料時間') || h.includes('時間')) return req.date;
  return '';
}

function formatRequisitionRows(
  req: SheetRequisition,
  headers: string[] = HISTORY_HEADERS
): (string | number)[][] {
  return req.items.map(item => headers.map(h => mapHeaderToCellValue(h, req, item)));
}

async function sheetsFetch(url: string, accessToken: string, options: RequestInit = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMsg = data?.error?.message || `Google Sheets API 錯誤 (${res.status})`;
    if (res.status === 401) {
      throw new Error('Google 登入授權已過期，請重新點選「Sign in with Google」登入授權');
    }
    throw new Error(apiMsg);
  }
  return data;
}

export async function fetchSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SheetMetadata> {
  const data = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,properties.title,sheets.properties.title`,
    accessToken
  );
  const sheetNames: string[] = (data.sheets || [])
    .map((s: any) => s?.properties?.title)
    .filter(Boolean);
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || '未命名試算表',
    sheetNames
  };
}

export async function createRequisitionSpreadsheet(
  accessToken: string
): Promise<SheetMetadata> {
  const tabTitle = DEFAULT_USAGE_TAB_NAME;
  const data = await sheetsFetch('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: '部門零件使用紀錄' },
      sheets: [{ properties: { title: tabTitle } }]
    })
  });

  const spreadsheetId = data.spreadsheetId as string;
  const lastCol = colIndexToLetter(HISTORY_HEADERS.length - 1);
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${escapeSheetTitle(tabTitle)}!A1:${lastCol}1`)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [HISTORY_HEADERS] })
    }
  );

  return {
    spreadsheetId,
    title: data.properties?.title || '部門零件使用紀錄',
    sheetNames: [tabTitle]
  };
}

export async function ensureHistoryTabReady(
  accessToken: string,
  spreadsheetId: string,
  historyTabName: string
): Promise<string[]> {
  const meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  const exists = meta.sheetNames.includes(historyTabName);

  if (!exists) {
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [{ addSheet: { properties: { title: historyTabName } } }]
        })
      }
    );
  }

  // Inspect row 1 (and row 2) so we match the user's exact existing header layout
  const inspectRange = `${escapeSheetTitle(historyTabName)}!A1:Z2`;
  const existing = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(inspectRange)}`,
    accessToken
  );

  const row1: string[] = (existing.values?.[0] || []).map((v: any) => String(v || '').trim());
  const hasRow1 = row1.some(v => v !== '');
  const hasRow2 = Boolean(existing.values?.[1]?.some((v: any) => String(v || '').trim() !== ''));

  if (!hasRow1 || (isLegacyHeaderRow(row1) && !hasRow2)) {
    if (hasRow1) {
      const clearRow1 = `${escapeSheetTitle(historyTabName)}!A1:Z1`;
      await sheetsFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(clearRow1)}:clear`,
        accessToken,
        { method: 'POST', body: JSON.stringify({}) }
      );
    }
    const lastCol = colIndexToLetter(HISTORY_HEADERS.length - 1);
    const headerRange = `${escapeSheetTitle(historyTabName)}!A1:${lastCol}1`;
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(headerRange)}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({ values: [HISTORY_HEADERS] })
      }
    );
    return HISTORY_HEADERS;
  }

  // Trim trailing empty cells in Row 1 and align output columns to user's existing header row
  let lastNonEmpty = row1.length - 1;
  while (lastNonEmpty > 0 && !row1[lastNonEmpty]) {
    lastNonEmpty--;
  }
  const activeHeaders = row1.slice(0, lastNonEmpty + 1);
  return isLegacyHeaderRow(activeHeaders) ? HISTORY_HEADERS : activeHeaders;
}

export interface ActualStockReadResult {
  tabName: string;
  matchedColumn: string;
  rows: Array<{ code: string; name: string; stock: number; imageUrl?: string }>;
}

function findHeaderByPriority(headers: string[], keywords: string[]): number {
  const normalized = headers.map(h => String(h || '').replace(/\s+/g, ''));
  for (const kw of keywords) {
    const exact = normalized.findIndex(h => h === kw);
    if (exact !== -1) return exact;
  }
  for (const kw of keywords) {
    const partial = normalized.findIndex(h => h.includes(kw));
    if (partial !== -1) return partial;
  }
  return -1;
}

export async function readActualStockFromGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  inventoryTabName: string = DEFAULT_INVENTORY_TAB_NAME
): Promise<ActualStockReadResult> {
  const meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  let targetTab = inventoryTabName.trim() || DEFAULT_INVENTORY_TAB_NAME;
  if (!meta.sheetNames.includes(targetTab)) {
    const fallbackTab =
      meta.sheetNames.find(n => n.includes(DEFAULT_INVENTORY_TAB_NAME)) ||
      meta.sheetNames.find(n => n !== DEFAULT_USAGE_TAB_NAME && n !== '領用紀錄') ||
      meta.sheetNames[0];
    if (!fallbackTab) {
      throw new Error('此試算表內沒有可讀取的工作表');
    }
    targetTab = fallbackTab;
  }

  const invRange = `${escapeSheetTitle(targetTab)}!A1:Z500`;
  const invData = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(invRange)}`,
    accessToken
  );

  const grid: string[][] = invData.values || [];
  if (grid.length === 0) {
    throw new Error(`工作表「${targetTab}」內沒有資料`);
  }

  // Locate header row (check first 5 rows in case there is a title row above headers)
  let headerRowIdx = 0;
  let codeIdx = -1;
  let nameIdx = -1;
  let stockIdx = -1;

  for (let r = 0; r < Math.min(grid.length, 5); r++) {
    const rowHeaders = grid[r] || [];
    const sIdx = findHeaderByPriority(rowHeaders, ['現有實際庫存', '實際庫存', '現有庫存', '庫存量', '庫存']);
    const cIdx = findHeaderByPriority(rowHeaders, ['零件編號', '料號', '編號']);
    const nIdx = findHeaderByPriority(rowHeaders, ['零件名稱', '品名', '名稱']);
    if (sIdx !== -1 && (cIdx !== -1 || nIdx !== -1)) {
      headerRowIdx = r;
      codeIdx = cIdx;
      nameIdx = nIdx;
      stockIdx = sIdx;
      break;
    }
  }

  if (stockIdx === -1) {
    throw new Error(`在工作表「${targetTab}」找不到「現有實際庫存」或庫存欄位`);
  }

  const matchedColumn = String(grid[headerRowIdx]?.[stockIdx] || '現有實際庫存').trim();
  const drawingIdx = findHeaderByPriority(grid[headerRowIdx] || [], ['圖面網域', '圖面', '圖片', '網域', 'URL', '連結']);
  const rows: Array<{ code: string; name: string; stock: number; imageUrl?: string }> = [];

  for (let r = headerRowIdx + 1; r < grid.length; r++) {
    const row = grid[r] || [];
    const code = codeIdx !== -1 ? String(row[codeIdx] || '').trim() : '';
    const name = nameIdx !== -1 ? String(row[nameIdx] || '').trim() : '';
    if (!code && !name) continue;

    const rawStock = String(row[stockIdx] ?? '').replace(/,/g, '').trim();
    const parsedStock = rawStock === '' ? 0 : Number(rawStock);
    if (!Number.isFinite(parsedStock)) continue;

    let imageUrl = '';
    if (drawingIdx !== -1 && row[drawingIdx]) {
      imageUrl = String(row[drawingIdx]).trim();
    }
    if (!imageUrl) {
      imageUrl = String(row[16] || row[15] || row[17] || row[9] || '').trim();
    }
    if (!imageUrl) {
      for (const cell of row) {
        const cellStr = String(cell || '').trim();
        if (cellStr.startsWith('http://') || cellStr.startsWith('https://') || cellStr.includes('drive.google.com')) {
          imageUrl = cellStr;
          break;
        }
      }
    }

    rows.push({
      code,
      name,
      stock: parsedStock,
      imageUrl
    });
  }

  return {
    tabName: targetTab,
    matchedColumn,
    rows
  };
}

export async function appendIssuedRequisitionToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  historyTabName: string,
  req: SheetRequisition
): Promise<{ appendedRows: number }> {
  const activeHeaders = await ensureHistoryTabReady(accessToken, spreadsheetId, historyTabName);

  const rows = formatRequisitionRows(req, activeHeaders);
  const lastCol = colIndexToLetter(activeHeaders.length - 1);
  const appendRange = `${escapeSheetTitle(historyTabName)}!A:${lastCol}`;
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(appendRange)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values: rows })
    }
  );

  return { appendedRows: rows.length };
}

export async function exportAllIssuedHistoryToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  historyTabName: string,
  issuedRequisitions: SheetRequisition[]
): Promise<number> {
  const activeHeaders = await ensureHistoryTabReady(accessToken, spreadsheetId, historyTabName);

  const allRows = issuedRequisitions.flatMap(req => formatRequisitionRows(req, activeHeaders));
  const fullValues = [activeHeaders, ...allRows];

  // Clear existing range A:N so no leftover columns remain, then write cleanly
  const clearEndCol = colIndexToLetter(Math.max(activeHeaders.length - 1, 13));
  const clearRange = `${escapeSheetTitle(historyTabName)}!A:${clearEndCol}`;
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(clearRange)}:clear`,
    accessToken,
    { method: 'POST', body: JSON.stringify({}) }
  );

  const lastCol = colIndexToLetter(activeHeaders.length - 1);
  const writeRange = `${escapeSheetTitle(historyTabName)}!A1:${lastCol}${fullValues.length}`;
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(writeRange)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values: fullValues })
    }
  );

  return allRows.length;
}

export const DEFAULT_NEW_PART_TAB_NAME = '增加物料申請資料';

export const NEW_PART_HEADERS = [
  '零件編號',
  '零件名稱',
  '類別',
  '廠商',
  '現有實際庫存',
  '計量單位',
  '單價',
  '幣別',
  '安全水位',
  '存放位置',
  '圖面網域'
];

function mapPartHeaderToCellValue(header: string, part: any): string | number {
  const h = String(header || '').replace(/\s+/g, '');
  if (h.includes('零件編號') || h.includes('料號') || h.includes('編號')) return part.code;
  if (h.includes('零件名稱') || h.includes('品名') || h.includes('名稱')) return part.name;
  if (h.includes('類別') || h.includes('分類')) return part.category;
  if (h.includes('廠商') || h.includes('供應商')) return part.manufacturer;
  if (h.includes('現有實際庫存') || h.includes('實際庫存') || h.includes('現有庫存') || h.includes('庫存')) return part.stock;
  if (h.includes('計量單位') || h.includes('單位')) return part.unit;
  if (h.includes('單價')) return part.unitPrice;
  if (h.includes('幣別')) return part.currency;
  if (h.includes('安全水位')) return part.minStock;
  if (h.includes('存放位置') || h.includes('位置')) return part.location;
  if (h.includes('圖面網域') || h.includes('圖面') || h.includes('圖片')) return part.imageUrl || '';
  if (h.includes('規格')) return part.spec;
  return '';
}

export async function ensureNewPartTabReady(
  accessToken: string,
  spreadsheetId: string,
  tabName: string = DEFAULT_NEW_PART_TAB_NAME
): Promise<string[]> {
  const meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  const exists = meta.sheetNames.includes(tabName);

  if (!exists) {
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [{ addSheet: { properties: { title: tabName } } }]
        })
      }
    );
  }

  const inspectRange = `${escapeSheetTitle(tabName)}!A1:Z2`;
  const existing = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(inspectRange)}`,
    accessToken
  );

  const row1: string[] = (existing.values?.[0] || []).map((v: any) => String(v || '').trim());
  const hasRow1 = row1.some(v => v !== '');

  if (!hasRow1) {
    const lastCol = colIndexToLetter(NEW_PART_HEADERS.length - 1);
    const headerRange = `${escapeSheetTitle(tabName)}!A1:${lastCol}1`;
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(headerRange)}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({ values: [NEW_PART_HEADERS] })
      }
    );
    return NEW_PART_HEADERS;
  }

  let lastNonEmpty = row1.length - 1;
  while (lastNonEmpty > 0 && !row1[lastNonEmpty]) {
    lastNonEmpty--;
  }
  return row1.slice(0, lastNonEmpty + 1);
}

export async function appendNewPartToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  tabName: string = DEFAULT_NEW_PART_TAB_NAME,
  part: any
): Promise<{ appendedRows: number }> {
  const activeHeaders = await ensureNewPartTabReady(accessToken, spreadsheetId, tabName);
  const rowValues = activeHeaders.map(h => mapPartHeaderToCellValue(h, part));
  const lastCol = colIndexToLetter(activeHeaders.length - 1);
  const appendRange = `${escapeSheetTitle(tabName)}!A:${lastCol}`;

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(appendRange)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values: [rowValues] })
    }
  );

  return { appendedRows: 1 };
}


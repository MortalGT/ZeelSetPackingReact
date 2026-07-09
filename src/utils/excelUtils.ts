/**
 * Excel helpers: parse the uploaded workbook, download the sample template,
 * and generate the result workbook with row highlighting.
 *
 * - Reading/template use SheetJS (xlsx).
 * - The result file uses xlsx-js-style (a SheetJS fork with the same API)
 *   so successful rows can be highlighted green and failed rows red.
 */
import * as XLSX from 'xlsx';
import * as XLSXStyle from 'xlsx-js-style';
import { EXCEL_COLUMNS, ExcelRow, ParsedRow, RowResult } from '../types';
import { validateRow } from './validation';

/**
 * Normalize an Excel cell to a YYYY-MM-DD string.
 * Handles JS Dates (cellDates), Excel serial numbers, and plain strings.
 */
function toIsoDate(value: unknown): string {
  if (value instanceof Date && !isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof value === 'number') {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  return String(value ?? '').trim();
}

function toTrimmedString(value: unknown): string {
  return String(value ?? '').trim();
}

function toNumber(value: unknown): number {
  const num = Number(String(value ?? '').trim());
  return isNaN(num) ? 0 : num;
}

/**
 * Parse the uploaded Excel file into rows and run validation on each row.
 * SalesOrderItem and ProductionOrder are zero-padded because Excel strips
 * leading zeros from numeric cells (SAP expects "000010", not "10").
 */
export async function parseExcelFile(file: File): Promise<ParsedRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) {
    throw new Error('The Excel file contains no sheets.');
  }

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  if (rawRows.length === 0) {
    throw new Error('The Excel file contains no data rows.');
  }

  return rawRows.map((raw, index) => {
    const data: ExcelRow = {
      Counter: toTrimmedString(raw['Counter']),
      PostingDate: toIsoDate(raw['PostingDate']),
      DocumentDate: toIsoDate(raw['DocumentDate']),
      HeaderText: toTrimmedString(raw['HeaderText']),
      Plant: toTrimmedString(raw['Plant']),
      SalesOrder: toTrimmedString(raw['SalesOrder']),
      SalesOrderItem: toTrimmedString(raw['SalesOrderItem']).padStart(6, '0'),
      PackingRatio: toNumber(raw['PackingRatio']),
      BarcodeNumber: toTrimmedString(raw['BarcodeNumber']),
      Batch: toTrimmedString(raw['Batch']),
      ProductionOrder: toTrimmedString(raw['ProductionOrder']).padStart(12, '0'),
      LotNumber: toTrimmedString(raw['LotNumber']),
      StyleName: toTrimmedString(raw['StyleName']),
      Uom: toTrimmedString(raw['Uom']),
      Quantity: toNumber(raw['Quantity']),
      Zsize: toTrimmedString(raw['Zsize']),
      Color: toTrimmedString(raw['Color']),
    };

    return {
      rowNumber: index + 2, // +2: Excel is 1-based and row 1 is the header
      data,
      validationErrors: validateRow(data),
    };
  });
}

/**
 * Download a sample template with the expected columns.
 * Rows sharing a Counter value are combined into one SAP document,
 * so the sample shows two rows for Counter 1 and one for Counter 2.
 */
export function downloadTemplate(): void {
  const sampleRows = [
    {
      Counter: 1,
      PostingDate: '2026-07-09',
      DocumentDate: '2026-07-09',
      HeaderText: 'Set Packing',
      Plant: '2101',
      SalesOrder: '20000045',
      SalesOrderItem: '000010',
      PackingRatio: 6,
      BarcodeNumber: '100000017692',
      Batch: 'N.BLUE4XL',
      ProductionOrder: '210100000325',
      LotNumber: 'BD26400081',
      StyleName: 'WF211',
      Uom: 'PC',
      Quantity: 1,
      Zsize: '4XL',
      Color: 'N.BLUE',
    },
    {
      Counter: 1,
      PostingDate: '2026-07-09',
      DocumentDate: '2026-07-09',
      HeaderText: 'Set Packing',
      Plant: '2101',
      SalesOrder: '20000045',
      SalesOrderItem: '000010',
      PackingRatio: 6,
      BarcodeNumber: '100000017693',
      Batch: 'N.BLUE4XL',
      ProductionOrder: '210100000325',
      LotNumber: 'BD26400081',
      StyleName: 'WF211',
      Uom: 'PC',
      Quantity: 1,
      Zsize: '4XL',
      Color: 'N.BLUE',
    },
    {
      Counter: 2,
      PostingDate: '2026-07-09',
      DocumentDate: '2026-07-09',
      HeaderText: 'Set Packing',
      Plant: '2101',
      SalesOrder: '20000045',
      SalesOrderItem: '000020',
      PackingRatio: 6,
      BarcodeNumber: '100000017698',
      Batch: 'N.BLUE4XL',
      ProductionOrder: '210100000325',
      LotNumber: 'BD26400081',
      StyleName: 'WF211',
      Uom: 'PC',
      Quantity: 1,
      Zsize: '4XL',
      Color: 'N.BLUE',
    },
  ];

  const sheet = XLSX.utils.json_to_sheet(sampleRows, { header: [...EXCEL_COLUMNS] });
  sheet['!cols'] = EXCEL_COLUMNS.map((col) => ({ wch: Math.max(col.length + 2, 14) }));

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Template');
  XLSX.writeFile(workbook, 'Set_Packing_Upload_Template.xlsx');
}

/** Timestamp for the result file name: YYYYMMDD_HHMMSS */
function timestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  );
}

const RESULT_COLUMNS = [...EXCEL_COLUMNS, 'Status', 'SAP Message', 'Material Document Number'];

const GREEN_FILL = { fill: { patternType: 'solid', fgColor: { rgb: 'C6EFCE' } } };
const RED_FILL = { fill: { patternType: 'solid', fgColor: { rgb: 'FFC7CE' } } };
const HEADER_STYLE = {
  font: { bold: true, color: { rgb: 'FFFFFF' } },
  fill: { patternType: 'solid', fgColor: { rgb: '4472C4' } },
};

/**
 * Generate and download the result Excel: original columns + Status,
 * SAP Message and Material Document Number. Successful rows are green,
 * failed rows red.
 */
export function downloadResultExcel(results: RowResult[]): void {
  const rows = results.map((result) => ({
    ...result.row,
    Status: result.status,
    'SAP Message': result.sapMessage,
    'Material Document Number': result.materialDocument,
  }));

  const sheet = XLSXStyle.utils.json_to_sheet(rows, { header: RESULT_COLUMNS });
  sheet['!cols'] = RESULT_COLUMNS.map((col) => ({ wch: Math.max(col.length + 2, 14) }));

  // Apply styles cell by cell (xlsx-js-style reads the "s" property).
  RESULT_COLUMNS.forEach((_, colIndex) => {
    const headerCell = sheet[XLSXStyle.utils.encode_cell({ r: 0, c: colIndex })];
    if (headerCell) headerCell.s = HEADER_STYLE;

    results.forEach((result, rowIndex) => {
      const cell = sheet[XLSXStyle.utils.encode_cell({ r: rowIndex + 1, c: colIndex })];
      if (cell) cell.s = result.status === 'Success' ? GREEN_FILL : RED_FILL;
    });
  });

  const workbook = XLSXStyle.utils.book_new();
  XLSXStyle.utils.book_append_sheet(workbook, sheet, 'Result');
  XLSXStyle.writeFile(workbook, `Upload_Result_${timestamp()}.xlsx`);
}

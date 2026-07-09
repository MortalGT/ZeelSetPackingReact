/** Shared types for the upload utility. */

/** The 17 columns of the upload Excel, in template order. */
export const EXCEL_COLUMNS = [
  'Counter',
  'PostingDate',
  'DocumentDate',
  'HeaderText',
  'Plant',
  'SalesOrder',
  'SalesOrderItem',
  'PackingRatio',
  'BarcodeNumber',
  'Batch',
  'ProductionOrder',
  'LotNumber',
  'StyleName',
  'Uom',
  'Quantity',
  'Zsize',
  'Color',
] as const;

export interface ExcelRow {
  /** Identifies which rows belong to the same SAP transaction. */
  Counter: string;
  PostingDate: string;
  DocumentDate: string;
  HeaderText: string;
  Plant: string;
  SalesOrder: string;
  SalesOrderItem: string;
  PackingRatio: number;
  BarcodeNumber: string;
  Batch: string;
  ProductionOrder: string;
  LotNumber: string;
  StyleName: string;
  Uom: string;
  Quantity: number;
  Zsize: string;
  Color: string;
}

/** One parsed Excel row plus its validation state. */
export interface ParsedRow {
  /** Excel row number (header = row 1, first data row = 2). */
  rowNumber: number;
  data: ExcelRow;
  /** Empty when the row is valid. */
  validationErrors: string[];
}

/**
 * Item as sent to SAP inside "_Item". Counter and the header fields are
 * excluded; PackingRatio and Quantity are sent as strings ("6.000")
 * because the SAP service expects decimal values in string form.
 */
export type SapItem = Omit<
  ExcelRow,
  'Counter' | 'PostingDate' | 'DocumentDate' | 'HeaderText' | 'PackingRatio' | 'Quantity'
> & {
  PackingRatio: string;
  Quantity: string;
};

/** One grouped SAP payload (deep insert: header + items). */
export interface SapPayload {
  PostingDate: string;
  DocumentDate: string;
  HeaderText: string;
  _Item: SapItem[];
}

/** A group of rows sharing PostingDate + DocumentDate + HeaderText. */
export interface UploadGroup {
  payload: SapPayload;
  /** The parsed rows this group was built from (for result reporting). */
  rows: ParsedRow[];
}

/** Response from /api/upload. */
export interface UploadResponse {
  success: boolean;
  message: string;
  materialDocument: string;
}

/** Final per-row outcome, used to build the result Excel. */
export interface RowResult {
  row: ExcelRow;
  status: 'Success' | 'Failed';
  sapMessage: string;
  materialDocument: string;
}

export interface UploadSummary {
  total: number;
  success: number;
  failed: number;
}

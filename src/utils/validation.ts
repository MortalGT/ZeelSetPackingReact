/**
 * Basic row validation. Invalid rows are excluded from the upload and
 * reported in the result Excel with their validation errors.
 */
import { ExcelRow } from '../types';

const REQUIRED_FIELDS: (keyof ExcelRow)[] = [
  'PostingDate',
  'DocumentDate',
  'HeaderText',
  'Plant',
  'SalesOrder',
  'SalesOrderItem',
  'BarcodeNumber',
  'Batch',
  'ProductionOrder',
];

/** Returns a list of validation errors; empty when the row is valid. */
export function validateRow(row: ExcelRow): string[] {
  const errors: string[] = [];

  for (const field of REQUIRED_FIELDS) {
    const value = String(row[field] ?? '').trim();
    // Padded fields end up as all zeros when the cell was empty.
    if (value === '' || /^0+$/.test(value)) {
      errors.push(`${field} is required`);
    }
  }

  if (!(row.Quantity > 0)) {
    errors.push('Quantity must be greater than 0');
  }
  if (!(row.PackingRatio > 0)) {
    errors.push('PackingRatio must be greater than 0');
  }

  return errors;
}

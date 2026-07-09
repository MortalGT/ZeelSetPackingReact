/**
 * Groups valid rows by their Counter value.
 * All rows sharing one Counter become one SAP deep-insert payload
 * (header + _Item array) and therefore one SAP document.
 * The header fields (PostingDate, DocumentDate, HeaderText) are taken
 * from the first row of each Counter group.
 */
import { ParsedRow, SapItem, UploadGroup } from '../types';

export function groupRows(rows: ParsedRow[]): UploadGroup[] {
  // Map preserves insertion order, so Counters upload in file order.
  const groups = new Map<string, UploadGroup>();

  for (const row of rows) {
    if (row.validationErrors.length > 0) continue; // invalid rows are not uploaded

    const { Counter, PostingDate, DocumentDate, HeaderText, PackingRatio, Quantity, ...itemFields } =
      row.data;

    let group = groups.get(Counter);
    if (!group) {
      group = {
        payload: { PostingDate, DocumentDate, HeaderText, _Item: [] },
        rows: [],
      };
      groups.set(Counter, group);
    }

    // SAP expects the decimal fields as strings, e.g. "6.000".
    group.payload._Item.push({
      ...itemFields,
      PackingRatio: PackingRatio.toFixed(3),
      Quantity: Quantity.toFixed(3),
    } satisfies SapItem);
    group.rows.push(row);
  }

  return [...groups.values()];
}

/**
 * Groups valid rows by PostingDate + DocumentDate + HeaderText.
 * Each group becomes one SAP deep-insert payload (header + _Item array).
 */
import { ParsedRow, SapItem, UploadGroup } from '../types';

export function groupRows(rows: ParsedRow[]): UploadGroup[] {
  // Map preserves insertion order, so groups upload in file order.
  const groups = new Map<string, UploadGroup>();

  for (const row of rows) {
    if (row.validationErrors.length > 0) continue; // invalid rows are not uploaded

    const { PostingDate, DocumentDate, HeaderText, ...itemFields } = row.data;
    const key = `${PostingDate}|${DocumentDate}|${HeaderText}`;

    let group = groups.get(key);
    if (!group) {
      group = {
        payload: { PostingDate, DocumentDate, HeaderText, _Item: [] },
        rows: [],
      };
      groups.set(key, group);
    }

    group.payload._Item.push(itemFields satisfies SapItem);
    group.rows.push(row);
  }

  return [...groups.values()];
}

export type Row = Record<string, string>;

/** Reads CSV text with a header line, one row at a time. */
export function* parseCsv(text: string): Generator<Row> {
  let header: string[] | undefined;
  let row: string[] = [];
  let i = 0;
  while (i < text.length) {
    let value: string;
    if (text[i] === '"') {
      let end = i + 1;
      while (true) {
        end = text.indexOf('"', end);
        if (end < 0) throw new Error('CSV: unterminated quote');
        if (text[end + 1] !== '"') break;
        end += 2;
      }
      value = text.slice(i + 1, end).replaceAll('""', '"');
      i = end + 1;
    } else {
      let end = i;
      while (end < text.length && text[end] !== ',' && text[end] !== '\n') end++;
      value = text.slice(i, end).replace(/\r$/, '');
      i = end;
    }
    row.push(value);
    if (text[i] === '\r') i++;
    if (text[i] === ',') {
      i++;
      if (i === text.length) row.push('');
      continue;
    }
    i++; // newline or end of file
    if (!header) header = row;
    else yield Object.fromEntries(header.map((h, n) => [h, row[n] ?? '']));
    row = [];
  }
}

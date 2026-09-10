interface ParsedPreview {
  header: string[];
  body: Array<Record<string, unknown>>;
}

const pickDelimiter = (sample: string): string => {
  const delimiters = [',', '\t', ';'];
  let best = ',';
  let bestScore = -1;
  for (const delimiter of delimiters) {
    const score = sample
      .split(/\r?\n/)
      .slice(0, 5)
      .reduce((sum, line) => sum + line.split(delimiter).length, 0);
    if (score > bestScore) {
      best = delimiter;
      bestScore = score;
    }
  }
  return best;
};

export const parseDelimitedPreview = (text: string): ParsedPreview | null => {
  const delimiter = pickDelimiter(text);
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return null;
  const header = lines[0].split(delimiter).map((value) => value.trim());
  const body = lines.slice(1, 501).map((line) => {
    const cells = line.split(delimiter);
    const record: Record<string, unknown> = {};
    header.forEach((column, index) => {
      const raw = (cells[index] ?? '').trim();
      const numeric = Number(raw);
      record[column] = raw !== '' && Number.isFinite(numeric) ? numeric : raw;
    });
    return record;
  });
  return { header, body };
};

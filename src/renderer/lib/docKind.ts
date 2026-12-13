const EXT_KIND: Record<string, DocKind> = {
  pdf: 'pdf',
  docx: 'docx',
  xlsx: 'xlsx',
  xls: 'xlsx',
  pptx: 'pptx',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  bmp: 'image',
  svg: 'image',
};

export function docKindOfPath(file: string): DocKind | null {
  const ext = file.split('.').pop()?.toLowerCase() ?? '';
  return EXT_KIND[ext] ?? null;
}

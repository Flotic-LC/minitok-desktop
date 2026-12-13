import JSZip from 'jszip';

export interface PptxSlide {
  index: number;
  texts: string[];
}

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, '&')
    .trim();
}

export async function extractPptxSlides(data: ArrayBuffer): Promise<PptxSlide[]> {
  const zip = await JSZip.loadAsync(data);
  const names = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number(/(\d+)\.xml$/i.exec(a)?.[1] ?? 0);
      const nb = Number(/(\d+)\.xml$/i.exec(b)?.[1] ?? 0);
      return na - nb;
    });

  const slides: PptxSlide[] = [];
  for (const name of names.slice(0, 100)) {
    const xml = await zip.files[name].async('string');
    const texts: string[] = [];
    for (const match of xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)) {
      const text = decodeXml(match[1]);
      if (text) texts.push(text);
    }
    slides.push({ index: slides.length + 1, texts: texts.slice(0, 80) });
  }
  return slides;
}

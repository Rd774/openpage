import * as FileSystem from 'expo-file-system/legacy';
import JSZip from 'jszip';

/**
 * Checks whether the book or file path is a PDF document.
 */
export function isPdfDocument(book) {
  if (!book) return false;
  const p = (book.localPath || book.localEpubPath || book.fileUri || book.fileName || '').toLowerCase();
  return (book.fileType || '').toLowerCase() === 'pdf' || p.endsWith('.pdf');
}

/**
 * Strips HTML tags and decodes common entities into readable book text.
 */
export function cleanHtmlToText(html = '') {
  if (!html) return '';

  // Extract chapter title from h1-h3 or title before stripping
  let title = '';
  const headingMatch = html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i) || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (headingMatch) {
    title = headingMatch[1].replace(/<[^>]+>/g, '').trim();
  }

  const cleaned = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<head\b[^<]*(?:(?!<\/head>)<[^<]*)*<\/head>/gi, '')
    .replace(/<\/p>|<\/div>|<br\s*\/?>|<\/tr>|<\/li>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();

  return { title, text: cleaned };
}

/**
 * Parses an EPUB file (base64 or file path) using JSZip.
 * Extracts ordered chapters according to the OPF package manifest & spine.
 */
export async function parseEpubFromBase64(base64Data) {
  try {
    const zip = await JSZip.loadAsync(base64Data, { base64: true });

    // 1. Locate rootfile from META-INF/container.xml
    let opfPath = '';
    const containerFile = zip.file('META-INF/container.xml');
    if (containerFile) {
      const containerXml = await containerFile.async('string');
      const rootfileMatch = containerXml.match(/full-path\s*=\s*["']([^"']+)["']/i);
      if (rootfileMatch) {
        opfPath = rootfileMatch[1];
      }
    }

    // Fallback: search for any .opf file in the archive
    if (!opfPath) {
      const opfFiles = Object.keys(zip.files).filter((name) => name.toLowerCase().endsWith('.opf'));
      if (opfFiles.length > 0) {
        opfPath = opfFiles[0];
      }
    }

    const chapters = [];
    const opfDir = opfPath.includes('/') ? opfPath.substring(0, opfPath.lastIndexOf('/') + 1) : '';

    if (opfPath && zip.file(opfPath)) {
      const opfXml = await zip.file(opfPath).async('string');

      // Build manifest map (id -> href)
      const manifest = {};
      const itemRegex = /<item\s+[^>]*>/gi;
      let tagMatch;
      while ((tagMatch = itemRegex.exec(opfXml)) !== null) {
        const tag = tagMatch[0];
        const idMatch = tag.match(/id\s*=\s*["']([^"']+)["']/i);
        const hrefMatch = tag.match(/href\s*=\s*["']([^"']+)["']/i);
        if (idMatch && hrefMatch) {
          manifest[idMatch[1]] = hrefMatch[1];
        }
      }

      // Read spine itemrefs in reading order
      const spineIds = [];
      const itemrefRegex = /<itemref\s+[^>]*idref\s*=\s*["']([^"']+)["'][^>]*\/?>/gi;
      while ((tagMatch = itemrefRegex.exec(opfXml)) !== null) {
        spineIds.push(tagMatch[1]);
      }

      // Extract chapter contents in spine order
      for (const idref of spineIds) {
        let href = manifest[idref];
        if (!href) continue;

        // Strip anchor hash if present
        href = href.split('#')[0];
        const fullPath = opfDir + href;

        // Try exact path or decoded path
        let file = zip.file(fullPath) || zip.file(decodeURIComponent(fullPath));
        if (!file) {
          file = zip.file(href);
        }

        if (file) {
          const htmlContent = await file.async('string');
          const { title, text } = cleanHtmlToText(htmlContent);
          if (text.length > 40) {
            chapters.push({
              title: title || `Chapter ${chapters.length + 1}`,
              content: text,
            });
          }
        }
      }
    }

    // Fallback: If no spine chapters extracted, load all HTML/XHTML files in order
    if (chapters.length === 0) {
      const htmlFiles = Object.keys(zip.files)
        .filter((k) => /\.(xhtml|html|htm)$/i.test(k) && !k.toLowerCase().includes('nav') && !k.toLowerCase().includes('toc'))
        .sort();

      for (const filePath of htmlFiles) {
        const htmlContent = await zip.file(filePath).async('string');
        const { title, text } = cleanHtmlToText(htmlContent);
        if (text.length > 50) {
          chapters.push({
            title: title || `Section ${chapters.length + 1}`,
            content: text,
          });
        }
      }
    }

    return chapters;
  } catch (err) {
    console.warn('[bookParser] parseEpubFromBase64 error:', err.message);
    return [];
  }
}

/**
 * Splits plain text into structured chapters.
 */
export function parseTextContent(rawText = '', defaultTitle = 'Chapter') {
  if (!rawText || rawText.trim().length === 0) return [];

  let body = rawText;

  // Strip Gutenberg header if present
  const startMarker = body.match(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[\s\S]*?\*\*\*/i);
  if (startMarker) {
    body = body.substring(startMarker.index + startMarker[0].length);
  }

  // Strip Gutenberg footer if present
  const endMarker = body.match(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK/i);
  if (endMarker) {
    body = body.substring(0, endMarker.index);
  }

  body = body.trim();

  // Regex to detect chapter headings
  const chapterRegex = /\n\s*(?:CHAPTER|Chapter|BOOK|Book|SECTION|Section|ACT|Act|PART|Part)\s+([0-9IVXLCDMivxlcdm]+|[A-Za-z]+)[\.\:\s\-—]*(.*?)(?:\n|$)/g;
  const chapters = [];
  let lastIndex = 0;
  let lastTitle = 'Opening / Preface';
  let match;

  while ((match = chapterRegex.exec(body)) !== null) {
    if (match.index > lastIndex) {
      const content = body.substring(lastIndex, match.index).trim();
      if (content.length > 80) {
        chapters.push({ title: lastTitle, content });
      }
    }
    const chapNum = match[1] || '';
    const chapSubtitle = (match[2] || '').trim();
    lastTitle = `Chapter ${chapNum}${chapSubtitle ? ': ' + chapSubtitle : ''}`;
    lastIndex = match.index + match[0].length;
  }

  const remaining = body.substring(lastIndex).trim();
  if (remaining.length > 80) {
    chapters.push({ title: lastTitle, content: remaining });
  }

  // Fallback if no chapter markers detected: chunk into ~2,500 word sections
  if (chapters.length <= 1 && body.length > 4000) {
    const paragraphs = body.split('\n\n');
    let chunk = '';
    let chunkIndex = 1;
    const chunkedChapters = [];

    paragraphs.forEach((p) => {
      chunk += p + '\n\n';
      if (chunk.length > 8000) {
        chunkedChapters.push({
          title: `Section ${chunkIndex}`,
          content: chunk.trim(),
        });
        chunkIndex += 1;
        chunk = '';
      }
    });

    if (chunk.trim().length > 0) {
      chunkedChapters.push({
        title: `Section ${chunkIndex}`,
        content: chunk.trim(),
      });
    }

    if (chunkedChapters.length > 0) {
      return chunkedChapters;
    }
  }

  return chapters.length > 0 ? chapters : [{ title: defaultTitle, content: body }];
}

/**
 * Dynamic Local File Content Loader.
 * Strictly verifies local file exists on device filesystem.
 */
export async function loadDynamicBookChapters(book) {
  if (!book) {
    throw new Error('No book details provided.');
  }

  const localPath = book.localPath || book.localEpubPath || book.fileUri;

  if (!localPath || typeof localPath !== 'string') {
    throw new Error(`"${book.title || 'This document'}" has not been saved to local storage yet.`);
  }

  try {
    const fileInfo = await FileSystem.getInfoAsync(localPath);
    if (!fileInfo.exists) {
      throw new Error(`Local file not found on device storage (${localPath}). Please re-import the document.`);
    }

    const lowerPath = localPath.toLowerCase();

    // 1. Local EPUB parsing via JSZip
    if (lowerPath.endsWith('.epub') || book.fileType === 'epub') {
      const b64 = await FileSystem.readAsStringAsync(localPath, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const epubChapters = await parseEpubFromBase64(b64);
      if (epubChapters && epubChapters.length > 0) {
        return epubChapters;
      }
    }

    // 2. Local TXT / HTML parsing
    if (lowerPath.endsWith('.txt') || lowerPath.endsWith('.html') || lowerPath.endsWith('.htm') || book.fileType === 'txt' || book.fileType === 'html') {
      const rawFileContent = await FileSystem.readAsStringAsync(localPath, {
        encoding: FileSystem.EncodingType.UTF8,
      });

      if (lowerPath.endsWith('.html') || lowerPath.endsWith('.htm') || book.fileType === 'html') {
        const { title, text } = cleanHtmlToText(rawFileContent);
        const htmlChapters = parseTextContent(text, title || book.title || 'Chapter');
        if (htmlChapters && htmlChapters.length > 0) {
          return htmlChapters;
        }
      } else {
        const textChapters = parseTextContent(rawFileContent, book.title || 'Chapter');
        if (textChapters && textChapters.length > 0) {
          return textChapters;
        }
      }
    }

    // 3. Local PDF handling: flag for reader
    if (lowerPath.endsWith('.pdf') || book.fileType === 'pdf') {
      return [
        {
          title: book.title || 'PDF Document',
          isPdf: true,
          content: '',
        },
      ];
    }
  } catch (fsErr) {
    console.warn('[bookParser] Local file read error:', fsErr.message);
    throw fsErr;
  }

  if (book.chapters && Array.isArray(book.chapters) && book.chapters.length > 0) {
    return book.chapters;
  }

  throw new Error('Unable to extract content from local file.');
}

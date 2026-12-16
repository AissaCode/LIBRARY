import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { findBookByHash, saveBook } from './db';
import type { BookFormat, BookRecord } from './model';

export const MAX_BOOK_BYTES = 150 * 1024 * 1024;

export type ImportErrorCode = 'empty' | 'too-large' | 'unsupported' | 'unreadable' | 'duplicate';
export type ImportResult =
  | { ok: true; book: BookRecord; duplicate: false }
  | { ok: true; book: BookRecord; duplicate: true }
  | { ok: false; code: ImportErrorCode; message: string };

type ExtractedMetadata = { title: string; author: string; pageCount: number | null };

export function validateFile(file: File): { ok: true; format: BookFormat } | { ok: false; code: ImportErrorCode; message: string } {
  if (file.size === 0) return { ok: false, code: 'empty', message: 'الملف فارغ.' };
  if (file.size > MAX_BOOK_BYTES) return { ok: false, code: 'too-large', message: 'الملف أكبر من الحد الحالي (150 ميغابايت).' };
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension !== 'pdf' && extension !== 'epub') {
    return { ok: false, code: 'unsupported', message: 'الملفات المدعومة هنا هي PDF وEPUB فقط.' };
  }
  return { ok: true, format: extension };
}

function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => reader.result instanceof ArrayBuffer ? resolve(reader.result) : reject(new Error('Unexpected file data'));
    reader.onerror = () => reject(reader.error || new Error('Could not read file'));
    reader.readAsArrayBuffer(blob);
  });
}

export async function hashFile(file: File): Promise<string> {
  const hasher = sha256.create();
  if (typeof file.stream !== 'function') {
    hasher.update(new Uint8Array(await readBlobAsArrayBuffer(file)));
    return bytesToHex(hasher.digest());
  }
  const reader = file.stream().getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) hasher.update(value);
    }
  } finally {
    reader.releaseLock();
  }
  return bytesToHex(hasher.digest());
}

function cleanMetadata(value: unknown): string {
  if (typeof value !== 'string') return '';
  return Array.from(value).filter((character) => {
    const code = character.charCodeAt(0);
    return code >= 32 && code !== 127;
  }).join('').trim().slice(0, 300);
}

async function readPdfMetadata(file: File): Promise<ExtractedMetadata> {
  const objectUrlsAvailable = typeof URL.createObjectURL === 'function';
  const url = objectUrlsAvailable ? URL.createObjectURL(file) : '';
  const source = objectUrlsAvailable ? { url } : { data: new Uint8Array(await readBlobAsArrayBuffer(file)) };
  const pdfjs = objectUrlsAvailable ? await import('pdfjs-dist') : await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (objectUrlsAvailable) pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;
  const task = pdfjs.getDocument({ ...source, isEvalSupported: false, useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const metadata = await pdf.getMetadata().catch(() => null);
    const info = metadata?.info as { Title?: unknown; Author?: unknown } | undefined;
    const title = cleanMetadata(info?.Title);
    const author = cleanMetadata(info?.Author);
    const pageCount = pdf.numPages;
    await pdf.destroy();
    return { title: title || file.name.replace(/\.pdf$/i, ''), author, pageCount };
  } catch (error) {
    await task.destroy().catch(() => undefined);
    throw error;
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}

async function readEpubMetadata(file: File): Promise<ExtractedMetadata> {
  const signature = new Uint8Array(await readBlobAsArrayBuffer(file.slice(0, 4)));
  if (signature.length !== 4 || signature[0] !== 0x50 || signature[1] !== 0x4b || signature[2] !== 0x03 || signature[3] !== 0x04) {
    throw new Error('EPUB is not a ZIP archive');
  }
  const input = await readBlobAsArrayBuffer(file);
  const { default: ePub } = await import('epubjs');
  const createEpubBook = ePub as unknown as (source: ArrayBuffer) => ReturnType<typeof ePub>;
  const book = createEpubBook(input);
  try {
    await book.opened;
    const metadata = await book.loaded.metadata;
    return {
      title: cleanMetadata(metadata.title) || file.name.replace(/\.epub$/i, ''),
      author: cleanMetadata(metadata.creator),
      pageCount: null,
    };
  } finally {
    await book.destroy();
  }
}

export async function importBook(file: File): Promise<ImportResult> {
  const validation = validateFile(file);
  if (!validation.ok) return validation;
  try {
    const hash = await hashFile(file);
    const existing = await findBookByHash(hash);
    if (existing) return { ok: true, book: existing, duplicate: true };

    const metadata = validation.format === 'pdf'
      ? await readPdfMetadata(file)
      : await readEpubMetadata(file);
    const book: BookRecord = {
      id: crypto.randomUUID(),
      title: metadata.title || file.name,
      author: metadata.author,
      format: validation.format,
      size: file.size,
      sha256: hash,
      blob: file.slice(0, file.size, validation.format === 'pdf' ? 'application/pdf' : 'application/epub+zip'),
      addedAt: new Date().toISOString(),
      lastOpenedAt: null,
      status: 'shelf',
      progress: 0,
      position: null,
      pageCount: metadata.pageCount,
    };
    await saveBook(book);
    return { ok: true, book, duplicate: false };
  } catch {
    return { ok: false, code: 'unreadable', message: 'تعذر قراءة بيانات الملف. قد يكون تالفًا أو محميًا أو غير صالح.' };
  }
}

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { hashFile, validateFile, MAX_BOOK_BYTES, importBook } from './book-import';
import { closeDbForTests } from './db';

beforeEach(async () => {
  await closeDbForTests();
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('library-local-v1');
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
});

describe('file validation and import boundary', () => {
  it('accepts PDF and EPUB extensions and rejects unsupported, empty and oversized files', () => {
    expect(validateFile(new File(['%PDF-1.4'], 'كتاب.pdf')).ok).toBe(true);
    expect(validateFile(new File(['mimetype'], 'كتاب.epub')).ok).toBe(true);
    expect(validateFile(new File(['data'], 'كتاب.docx'))).toMatchObject({ ok: false, code: 'unsupported' });
    expect(validateFile(new File([], 'فارغ.pdf'))).toMatchObject({ ok: false, code: 'empty' });
    const oversized = { name: 'large.pdf', size: MAX_BOOK_BYTES + 1 } as File;
    expect(validateFile(oversized)).toMatchObject({ ok: false, code: 'too-large' });
  });

  it('calculates a stable content hash across equal files with different names', async () => {
    const first = new File(['identical content'], 'first.pdf');
    const second = new File(['identical content'], 'second.pdf');
    expect(await hashFile(first)).toBe(await hashFile(second));
    expect(await hashFile(first)).toHaveLength(64);
  });

  it('imports a valid PDF and reads its actual title, author and page count', async () => {
    const bytes = await readFile(join(process.cwd(), 'src', 'fixtures', 'valid-metadata.pdf'));
    const file = new File([new Uint8Array(bytes)], 'valid-metadata.pdf', { type: 'application/pdf' });
    const result = await importBook(file);
    expect(result).toMatchObject({ ok: true, duplicate: false, book: { format: 'pdf', title: 'LIBRARY PDF fixture', author: 'Fixture author', pageCount: 1 } });
    const duplicate = await importBook(new File([new Uint8Array(bytes)], 'renamed.pdf', { type: 'application/pdf' }));
    expect(duplicate).toMatchObject({ ok: true, duplicate: true, book: { sha256: result.ok ? result.book.sha256 : '' } });
  });

  it('imports a valid EPUB and extracts Arabic and mixed-language metadata', async () => {
    const bytes = await readFile(join(process.cwd(), 'src', 'fixtures', 'valid-metadata.epub'));
    const file = new File([new Uint8Array(bytes)], 'valid-metadata.epub', { type: 'application/epub+zip' });
    const result = await importBook(file);
    expect(result).toMatchObject({ ok: true, duplicate: false, book: { format: 'epub', title: 'اختبار عربي / Mixed EPUB', author: 'مؤلف تجريبي / Fixture Author', pageCount: null } });
  });

  it('reports a malformed PDF as unreadable instead of saving it as a valid book', async () => {
    const result = await importBook(new File(['not a pdf'], 'broken.pdf', { type: 'application/pdf' }));
    expect(result).toMatchObject({ ok: false, code: 'unreadable' });
  });

  it('reports a malformed EPUB as unreadable instead of saving it as a valid book', async () => {
    const result = await importBook(new File(['not a zip archive'], 'broken.epub', { type: 'application/epub+zip' }));
    expect(result).toMatchObject({ ok: false, code: 'unreadable' });
  });
});

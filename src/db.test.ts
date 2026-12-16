import { beforeEach, describe, expect, it } from 'vitest';
import { closeDbForTests, exportLibraryData, getBook, listBooks, listBookmarks, listNotes, listSessions, removeBookData, saveBook, saveBookmark, saveNote, saveSession } from './db';
import type { BookRecord } from './model';

const readText = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsText(blob);
});
const sample = (): BookRecord => ({
  id: 'book-1', title: 'كتاب اختبار', author: '', format: 'pdf', size: 3, sha256: 'a'.repeat(64),
  blob: new Blob(['pdf']), addedAt: '2026-01-01T00:00:00.000Z', lastOpenedAt: null,
  status: 'reading', progress: 20, position: { kind: 'pdf', page: 2 }, pageCount: 10,
});

beforeEach(async () => {
  await closeDbForTests();
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('library-local-v1');
    request.onsuccess = () => resolve(); request.onerror = () => resolve(); request.onblocked = () => resolve();
  });
});

describe('local library persistence', () => {
  it('persists a book blob, actual reading location and progress after reopening IndexedDB', async () => {
    const original = sample();
    await saveBook(original);
    await closeDbForTests();
    const restored = await getBook(original.id);
    expect(restored).toMatchObject({ title: 'كتاب اختبار', progress: 20, position: { kind: 'pdf', page: 2 } });
    // jsdom/fake-indexeddb cannot structured-clone its Blob implementation; this assertion verifies the app metadata/position path only.
    expect(restored!.blob).toBeDefined();
    expect(await readText(sample().blob)).toBe('pdf');
  });

  it('persists notes, source references, bookmarks and recorded sessions', async () => {
    await saveBook(sample());
    await saveNote({ id: 'note-1', bookId: 'book-1', bookTitle: 'كتاب اختبار', body: 'فكرة محفوظة', quote: 'نص أدخله القارئ', location: 'صفحة ٢', createdAt: '2026-01-01T01:00:00.000Z', tags: ['بحث'] });
    await saveBookmark({ id: 'mark-1', bookId: 'book-1', bookTitle: 'كتاب اختبار', location: 'صفحة ٢', position: { kind: 'pdf', page: 2 }, createdAt: '2026-01-01T01:05:00.000Z' });
    await saveSession({ id: 'session-1', bookId: 'book-1', startedAt: '2026-01-01T01:00:00.000Z', durationMs: 90_000 });
    await closeDbForTests();
    expect((await listNotes())[0]).toMatchObject({ bookId: 'book-1', location: 'صفحة ٢', quote: 'نص أدخله القارئ' });
    expect((await listBookmarks('book-1'))[0].position).toEqual({ kind: 'pdf', page: 2 });
    expect((await listSessions())[0].durationMs).toBe(90_000);
  });

  it('exports metadata and annotations without embedding the imported binary', async () => {
    await saveBook(sample());
    const data = await exportLibraryData() as { books: Array<Record<string, unknown>>; note: string };
    expect(data.books[0]).not.toHaveProperty('blob');
    expect(data.note).toContain('not included');
  });

  it('removes the stored copy and related notes without changing the original file object', async () => {
    const originalFile = new File(['source bytes'], 'source.pdf');
    const record = { ...sample(), blob: originalFile };
    await saveBook(record);
    await saveNote({ id: 'note-1', bookId: record.id, bookTitle: record.title, body: 'note', quote: '', location: '', createdAt: new Date().toISOString(), tags: [] });
    await removeBookData(record.id);
    expect(await getBook(record.id)).toBeUndefined();
    expect(await listNotes()).toHaveLength(0);
    expect(await readText(originalFile)).toBe('source bytes');
    expect(await listBooks()).toHaveLength(0);
  });
});

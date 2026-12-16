import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { BookRecord, BookmarkRecord, NoteRecord, ReadingSessionRecord } from './model';

interface LibrarySchema extends DBSchema {
  books: { key: string; value: BookRecord; indexes: { 'by-sha256': string; 'by-status': string; 'by-added': string } };
  notes: { key: string; value: NoteRecord; indexes: { 'by-book': string; 'by-created': string } };
  bookmarks: { key: string; value: BookmarkRecord; indexes: { 'by-book': string } };
  sessions: { key: string; value: ReadingSessionRecord; indexes: { 'by-book': string } };
}

let dbPromise: Promise<IDBPDatabase<LibrarySchema>> | undefined;

export function getDb(): Promise<IDBPDatabase<LibrarySchema>> {
  dbPromise ??= openDB<LibrarySchema>('library-local-v1', 1, {
    upgrade(db) {
      const books = db.createObjectStore('books', { keyPath: 'id' });
      books.createIndex('by-sha256', 'sha256');
      books.createIndex('by-status', 'status');
      books.createIndex('by-added', 'addedAt');
      const notes = db.createObjectStore('notes', { keyPath: 'id' });
      notes.createIndex('by-book', 'bookId');
      notes.createIndex('by-created', 'createdAt');
      const bookmarks = db.createObjectStore('bookmarks', { keyPath: 'id' });
      bookmarks.createIndex('by-book', 'bookId');
      const sessions = db.createObjectStore('sessions', { keyPath: 'id' });
      sessions.createIndex('by-book', 'bookId');
    },
  });
  return dbPromise;
}

export async function listBooks(): Promise<BookRecord[]> {
  const db = await getDb();
  return db.getAll('books');
}

export async function getBook(id: string): Promise<BookRecord | undefined> {
  return (await getDb()).get('books', id);
}

export async function findBookByHash(hash: string): Promise<BookRecord | undefined> {
  return (await getDb()).getFromIndex('books', 'by-sha256', hash);
}

export async function saveBook(book: BookRecord): Promise<void> {
  await (await getDb()).put('books', book);
}

export async function listNotes(): Promise<NoteRecord[]> {
  return (await getDb()).getAllFromIndex('notes', 'by-created');
}

export async function saveNote(note: NoteRecord): Promise<void> {
  await (await getDb()).put('notes', note);
}

export async function removeNote(id: string): Promise<void> {
  await (await getDb()).delete('notes', id);
}

export async function listBookmarks(bookId?: string): Promise<BookmarkRecord[]> {
  const db = await getDb();
  return bookId ? db.getAllFromIndex('bookmarks', 'by-book', bookId) : db.getAll('bookmarks');
}

export async function saveBookmark(bookmark: BookmarkRecord): Promise<void> {
  await (await getDb()).put('bookmarks', bookmark);
}

export async function removeBookmark(id: string): Promise<void> {
  await (await getDb()).delete('bookmarks', id);
}

export async function saveSession(session: ReadingSessionRecord): Promise<void> {
  if (session.durationMs <= 0) return;
  await (await getDb()).put('sessions', session);
}

export async function listSessions(): Promise<ReadingSessionRecord[]> {
  return (await getDb()).getAll('sessions');
}

export async function removeBookData(bookId: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['books', 'notes', 'bookmarks', 'sessions'], 'readwrite');
  const noteKeys = await tx.objectStore('notes').index('by-book').getAllKeys(bookId);
  const bookmarkKeys = await tx.objectStore('bookmarks').index('by-book').getAllKeys(bookId);
  const sessionKeys = await tx.objectStore('sessions').index('by-book').getAllKeys(bookId);
  await Promise.all([
    ...noteKeys.map((key) => tx.objectStore('notes').delete(key)),
    ...bookmarkKeys.map((key) => tx.objectStore('bookmarks').delete(key)),
    ...sessionKeys.map((key) => tx.objectStore('sessions').delete(key)),
    tx.objectStore('books').delete(bookId),
  ]);
  await tx.done;
}

export async function exportLibraryData(): Promise<object> {
  const [books, notes, bookmarks, sessions] = await Promise.all([
    listBooks(), listNotes(), listBookmarks(), listSessions(),
  ]);
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    note: 'This export contains metadata and annotations only; original book files are not included.',
    books: books.map((book) => {
      const { blob, ...metadata } = book;
      void blob;
      return metadata;
    }),
    notes,
    bookmarks,
    sessions,
  };
}

export async function closeDbForTests(): Promise<void> {
  if (dbPromise) {
    (await dbPromise).close();
    dbPromise = undefined;
  }
}

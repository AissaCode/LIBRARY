export type BookFormat = 'pdf' | 'epub';
export type ReadingPosition = { kind: 'pdf'; page: number } | { kind: 'epub'; cfi: string } | null;
export type BookStatus = 'shelf' | 'reading' | 'finished';

export interface BookRecord {
  id: string;
  title: string;
  author: string;
  format: BookFormat;
  size: number;
  sha256: string;
  blob: Blob;
  addedAt: string;
  lastOpenedAt: string | null;
  status: BookStatus;
  progress: number;
  position: ReadingPosition;
  pageCount: number | null;
}

export interface NoteRecord {
  id: string;
  bookId: string;
  bookTitle: string;
  body: string;
  quote: string;
  location: string;
  createdAt: string;
  tags: string[];
}

export interface BookmarkRecord {
  id: string;
  bookId: string;
  bookTitle: string;
  location: string;
  position: ReadingPosition;
  createdAt: string;
}

export interface ReadingSessionRecord {
  id: string;
  bookId: string;
  startedAt: string;
  durationMs: number;
}

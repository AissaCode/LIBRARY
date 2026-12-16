import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ArrowDownToLine, BookMarked, BookOpen, Check, ChevronDown, Clock3, FilePlus2, FileText, HardDrive, Languages, LibraryBig, LoaderCircle, LockKeyhole, MessageSquareText, MoreHorizontal, NotebookPen, Plus, Search, Settings2, ShieldCheck, Sparkles, Trash2, Upload, X } from 'lucide-react';
const Reader = lazy(() => import('./Reader'));
import { exportLibraryData, getBook, listBookmarks, listBooks, listNotes, listSessions, removeBookData, removeBookmark, removeNote, saveBook, saveNote } from './db';
import { importBook } from './book-import';
import type { BookRecord, BookmarkRecord, NoteRecord, ReadingSessionRecord } from './model';
import './styles.css';

type Language = 'ar' | 'en';
type Section = 'library' | 'reading' | 'notes' | 'bookmarks' | 'stats' | 'settings';
type Draft = { bookId: string; bookTitle: string; location: string; note?: NoteRecord };
interface BeforeInstallPromptEvent extends Event { prompt: () => Promise<void>; }

const words = {
  ar: {
    library: 'المكتبة', reading: 'أواصل القراءة', notes: 'دفتر الملاحظات', bookmarks: 'الإشارات', stats: 'سجل القراءة', settings: 'الإعدادات', search: 'ابحث في كتبك…', add: 'أضف كتابًا', import: 'استيراد كتب', welcome: 'رفوفك، كما تحبها.', intro: 'مساحة هادئة للكتب والأفكار التي تستحق أن تبقى قريبة.', total: 'كتاب في مكتبتك', active: 'قيد القراءة', finished: 'أتممتها', shelf: 'كل الكتب', emptyTitle: 'ابدأ بتكوين مكتبتك', emptyBody: 'أضف كتاب PDF أو EPUB من جهازك. ستبقى نسخته داخل مساحة هذا المتصفح.', first: 'اختر ملفاتك', recently: 'آخر ما قرأت', noRecent: 'ما زالت هذه الرفوف تنتظر أول كتاب.', continue: 'متابعة القراءة', all: 'الكل', pdf: 'PDF', epub: 'EPUB', title: 'العنوان', author: 'المؤلف', edit: 'تعديل البيانات', save: 'حفظ', cancel: 'إلغاء', close: 'إغلاق', remove: 'إزالة من المكتبة', removeConfirm: 'إزالة هذا الكتاب وبياناته من LIBRARY؟ لن يُحذف الملف الأصلي من جهازك.', noAuthor: 'مؤلف غير محدد', notesIntro: 'أفكارك واقتباساتك وملاحظاتك، مرتبطة دائمًا بمصدرها.', addNote: 'ملاحظة جديدة', noteTitle: 'ملاحظتك', quote: 'اقتباس اختياري (أدخله بنفسك)', location: 'الصفحة أو الموقع', saveNote: 'حفظ الملاحظة', noNotes: 'لم تحفظ ملاحظات بعد.', source: 'المصدر', created: 'أُنشئت', delete: 'حذف', noBookmarks: 'لا توجد إشارات مرجعية حتى الآن.', goBook: 'فتح الموضع', actualTime: 'وقت القراءة المسجّل', sessions: 'جلسات القراءة', current: 'تقرأ الآن', storage: 'تُحفظ كتبك محليًا في هذا المتصفح فقط.', export: 'تصدير بيانات المكتبة', exportNote: 'يشمل التصدير البيانات الوصفية والملاحظات والإشارات؛ ولا يحتوي ملفات الكتب.', privacy: 'الخصوصية', privacyTitle: 'كتبك تبقى على جهازك.', privacyBody: 'لا حساب ولا مزامنة سحابية ولا إرسال كتب إلى خدمة AI في هذا الإصدار. تخزين المتصفح قد يُمسح؛ احتفظ بنسخ من ملفاتك الأصلية.', ai: 'مساعد الكتب الذكي', aiBody: 'غير متاح في الإصدار الأول. لا يُرسل أي كتاب إلى خدمة خارجية. سنعرض إعداد مزود وموافقة صريحة قبل إضافة هذه الميزة.', language: 'English', theme: 'مظهر الواجهة', light: 'فاتح', sepia: 'ورقي', dark: 'داكن', read: 'قراءة', imported: 'أُضيف إلى مكتبتك', duplicate: 'هذا الملف موجود بالفعل في المكتبة.', error: 'تعذر استيراد الملف', adding: 'جارٍ الاستيراد…', drag: 'أفلت ملفات PDF أو EPUB هنا', progress: 'التقدم', size: 'الحجم', open: 'فتح الكتاب', loading: 'جارٍ تجهيز مكتبتك…', nothingFound: 'لا توجد نتائج مطابقة.', install: 'تثبيت التطبيق', installHint: 'يمكن تثبيت LIBRARY كتطبيق ويب على الأجهزة والمتصفحات المدعومة، وليس كتطبيق Android أصلي.', usage: 'تعمل هذه النسخة دون حساب أو مزامنة.', idb: 'مساحة التخزين المحلية', storageHint: 'قد يزيل المتصفح بيانات الموقع عند نفاد المساحة أو حذف بيانات التصفح.', aiConfigure: 'ميزة اختيارية مستقبلية', finish: 'وضع علامة «مكتمل»', sort: 'ترتيب', originalFile: 'إزالة النسخة المحفوظة فقط', editing: 'تحرير بيانات الكتاب', pages: 'صفحات', noSessions: 'ستظهر الإحصاءات عندما تقرأ كتبًا من هنا.', lastOpened: 'آخر فتح', bookplate: 'بطاقة عنوان من LIBRARY', selectBook: 'اختر كتابًا', fieldRequired: 'أضف نص الملاحظة أولًا.', external: 'لا توجد اتصالات لتحليل كتبك.'
  },
  en: {
    library: 'Library', reading: 'Continue reading', notes: 'Notes', bookmarks: 'Bookmarks', stats: 'Reading log', settings: 'Settings', search: 'Search your books…', add: 'Add a book', import: 'Import books', welcome: 'Your shelves, your way.', intro: 'A quiet place for books and ideas worth keeping close.', total: 'books in your library', active: 'reading', finished: 'finished', shelf: 'All books', emptyTitle: 'Begin your library', emptyBody: 'Add a PDF or EPUB from your device. Its copy stays in this browser’s storage.', first: 'Choose files', recently: 'Recently opened', noRecent: 'Your shelves are waiting for their first book.', continue: 'Continue reading', all: 'All', pdf: 'PDF', epub: 'EPUB', title: 'Title', author: 'Author', edit: 'Edit details', save: 'Save', cancel: 'Cancel', close: 'Close', remove: 'Remove from library', removeConfirm: 'Remove this book and its data from LIBRARY? The original file on your device will not be deleted.', noAuthor: 'Author not specified', notesIntro: 'Ideas, quotations and notes, always linked to their source.', addNote: 'New note', noteTitle: 'Your note', quote: 'Optional quotation (enter it yourself)', location: 'Page or location', saveNote: 'Save note', noNotes: 'No notes saved yet.', source: 'Source', created: 'Created', delete: 'Delete', noBookmarks: 'No bookmarks yet.', goBook: 'Open location', actualTime: 'Recorded reading time', sessions: 'Reading sessions', current: 'Reading now', storage: 'Your books are stored only in this browser.', export: 'Export library data', exportNote: 'The export includes metadata, notes and bookmarks; book files are not included.', privacy: 'Privacy', privacyTitle: 'Your books stay on your device.', privacyBody: 'No account, cloud sync or AI book uploads in this release. Browser storage can be cleared; keep your original files backed up.', ai: 'AI book assistant', aiBody: 'Not available in the first release. No books are sent to an external service. Provider setup and explicit consent will be required before this feature is added.', language: 'العربية', theme: 'Appearance', light: 'Light', sepia: 'Paper', dark: 'Dark', read: 'Read', imported: 'Added to your library', duplicate: 'This file is already in your library.', error: 'Could not import file', adding: 'Importing…', drag: 'Drop PDF or EPUB files here', progress: 'Progress', size: 'Size', open: 'Open book', loading: 'Preparing your library…', nothingFound: 'No matching results.', install: 'Install app', installHint: 'LIBRARY can be installed as a web app on supported devices and browsers; it is not a native Android app.', idb: 'Local browser storage', storageHint: 'The browser may clear site data when storage is low or browsing data is deleted.', sort: 'Sort', usage: 'This version works without an account or sync.', aiConfigure: 'Optional future capability', finish: 'Mark as finished', originalFile: 'Remove only the stored copy', editing: 'Edit book details', pages: 'pages', noSessions: 'Statistics will appear as you read books here.', lastOpened: 'Last opened', bookplate: 'LIBRARY title card', selectBook: 'Choose a book', fieldRequired: 'Enter a note first.', external: 'No external connections are used to analyze your books.'
  }
} as const;
type UiWords = { [Key in keyof typeof words.ar]: string };
const wordsByLanguage: Record<Language, UiWords> = words;

const menuItems: Array<{ id: Section; icon: typeof LibraryBig; key: keyof typeof words.ar }> = [
  { id: 'library', icon: LibraryBig, key: 'library' },
  { id: 'reading', icon: BookOpen, key: 'reading' },
  { id: 'notes', icon: NotebookPen, key: 'notes' },
  { id: 'bookmarks', icon: BookMarked, key: 'bookmarks' },
  { id: 'stats', icon: Clock3, key: 'stats' },
  { id: 'settings', icon: Settings2, key: 'settings' },
];

const bookTones = ['tone-amber', 'tone-olive', 'tone-ink', 'tone-rose', 'tone-sand', 'tone-blue'];
function bookTone(id: string): string { return bookTones[[...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % bookTones.length]; }
function formatSize(bytes: number, language: Language): string {
  const units = language === 'ar' ? ['بايت', 'ك.ب', 'م.ب', 'ج.ب'] : ['B', 'KB', 'MB', 'GB'];
  let value = bytes; let index = 0;
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index += 1; }
  return `${value.toLocaleString(language === 'ar' ? 'ar' : 'en', { maximumFractionDigits: 1 })} ${units[index]}`;
}

export default function App() {
  const [language, setLanguage] = useState<Language>('ar');
  const [section, setSection] = useState<Section>('library');
  const [filter, setFilter] = useState<'all' | 'pdf' | 'epub'>('all');
  const [query, setQuery] = useState('');
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [sessions, setSessions] = useState<ReadingSessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentBook, setCurrentBook] = useState<BookRecord | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editBook, setEditBook] = useState<BookRecord | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [importing, setImporting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [theme, setTheme] = useState<'light' | 'sepia' | 'dark'>(() => (localStorage.getItem('library-theme') as 'light' | 'sepia' | 'dark') || 'light');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [storageEstimate, setStorageEstimate] = useState<{ usage?: number; quota?: number } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const t = wordsByLanguage[language];
  const direction = language === 'ar' ? 'rtl' : 'ltr';

  const refresh = useCallback(async () => {
    const [allBooks, allNotes, allBookmarks, allSessions] = await Promise.all([listBooks(), listNotes(), listBookmarks(), listSessions()]);
    setBooks(allBooks.sort((a, b) => (b.lastOpenedAt || b.addedAt).localeCompare(a.lastOpenedAt || a.addedAt)));
    setNotes(allNotes.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setBookmarks(allBookmarks.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setSessions(allSessions.sort((a, b) => b.startedAt.localeCompare(a.startedAt)));
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh().catch(() => { setLoading(false); setNotice({ text: language === 'ar' ? 'تعذر فتح التخزين المحلي في هذا المتصفح.' : 'Local storage is unavailable in this browser.', error: true }); });
    if ('serviceWorker' in navigator && import.meta.env.PROD) void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    void navigator.storage?.estimate?.().then((estimate) => setStorageEstimate(estimate)).catch(() => undefined);
    const handler = (event: Event) => { event.preventDefault(); setInstallPrompt(event as BeforeInstallPromptEvent); };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, [refresh, language]);

  useEffect(() => { document.documentElement.lang = language; document.documentElement.dir = direction; }, [language, direction]);
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('library-theme', theme); }, [theme]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(null), 4200); return () => window.clearTimeout(timer); }, [notice]);

  const filteredBooks = useMemo(() => books.filter((book) => {
    if (section === 'reading' && book.status !== 'reading') return false;
    if (section === 'library' && filter !== 'all' && book.format !== filter) return false;
    if (section !== 'library' && section !== 'reading') return false;
    const term = query.trim().toLocaleLowerCase();
    return !term || `${book.title} ${book.author}`.toLocaleLowerCase().includes(term);
  }), [books, filter, query, section]);

  const openBook = async (book: BookRecord) => {
    const updated = { ...book, status: book.status === 'finished' ? 'finished' as const : 'reading' as const, lastOpenedAt: new Date().toISOString() };
    await saveBook(updated);
    setCurrentBook(updated);
    setSection('library');
  };

  const onFiles = async (files: FileList | File[]) => {
    if (!files.length) return;
    setImporting(true);
    let added = 0;
    try {
      for (const file of Array.from(files)) {
        setNotice({ text: `${t.adding} ${file.name}` });
        const result = await importBook(file);
        if (!result.ok) setNotice({ text: `${t.error}: ${result.message}`, error: true });
        else if (result.duplicate) setNotice({ text: `${file.name}: ${t.duplicate}` });
        else { added += 1; setNotice({ text: `${t.imported}: ${result.book.title}` }); }
      }
      await refresh();
      if (added && files.length > 1) setNotice({ text: `${added} ${language === 'ar' ? 'كتب أُضيفت.' : 'books added.'}` });
    } finally {
      setImporting(false);
    }
  };

  const openComposer = (book?: BookRecord, location = '') => setDraft({ bookId: book?.id || '', bookTitle: book?.title || '', location });
  const submitNote = async (body: string, quote: string, tagsText: string, location: string) => {
    if (!draft || !body.trim()) { setNotice({ text: t.fieldRequired, error: true }); return; }
    const book = books.find((item) => item.id === draft.bookId);
    if (!book) { setNotice({ text: t.selectBook, error: true }); return; }
    const note: NoteRecord = {
      id: draft.note?.id || crypto.randomUUID(), bookId: book.id, bookTitle: book.title,
      body: body.trim(), quote: quote.trim(), location: location.trim(),
      createdAt: draft.note?.createdAt || new Date().toISOString(),
      tags: tagsText.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 12),
    };
    await saveNote(note);
    await refresh();
    setDraft(null);
    setNotice({ text: language === 'ar' ? 'حُفظت ملاحظتك محليًا.' : 'Your note was saved locally.' });
  };

  const saveEditedBook = async (title: string, author: string) => {
    if (!editBook) return;
    await saveBook({ ...editBook, title: title.trim() || editBook.title, author: author.trim() });
    setEditBook(null);
    await refresh();
  };

  const deleteBook = async (book: BookRecord) => {
    if (!window.confirm(t.removeConfirm)) return;
    await removeBookData(book.id);
    await refresh();
    setNotice({ text: `${t.originalFile}: ${book.title}` });
  };

  const exportData = async () => {
    const data = await exportLibraryData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'library-notes-export.json'; anchor.click(); URL.revokeObjectURL(url);
  };

  const goToBookmark = async (bookmark: BookmarkRecord) => {
    const book = await getBook(bookmark.bookId);
    if (!book) { setNotice({ text: language === 'ar' ? 'لم يعد هذا الكتاب في المكتبة.' : 'This book is no longer in your library.', error: true }); return; }
    await openBook({ ...book, position: bookmark.position });
  };

  const requestInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  const totalMinutes = Math.floor(sessions.reduce((sum, session) => sum + session.durationMs, 0) / 60_000);
  const heading = section === 'library' ? t.library : section === 'reading' ? t.reading : section === 'notes' ? t.notes : section === 'bookmarks' ? t.bookmarks : section === 'stats' ? t.stats : t.settings;

  const beginDrag = (event: React.DragEvent) => { event.preventDefault(); setDragging(true); };
  const dropFiles = (event: React.DragEvent) => { event.preventDefault(); setDragging(false); if (event.dataTransfer.files.length) void onFiles(event.dataTransfer.files); };

  return (
    <div className="app-shell" dir={direction} data-theme={theme} onDragEnter={beginDrag} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (event.currentTarget === event.target) setDragging(false); }} onDrop={dropFiles}>
      <aside className="sidebar">
        <button className="brand-lockup" onClick={() => setSection('library')} aria-label="LIBRARY home"><span className="brand-mark"><BookOpen size={22} strokeWidth={1.6} /></span><span><strong>LIBRARY</strong><small>{language === 'ar' ? 'مكتبتك الشخصية' : 'Personal library'}</small></span></button>
        <div className="sidebar-divider" />
        <nav className="main-nav" aria-label={language === 'ar' ? 'القائمة الرئيسية' : 'Main navigation'}>
          {menuItems.map(({ id, icon: Icon, key }) => <button key={id} className={`nav-item ${section === id ? 'active' : ''}`} onClick={() => setSection(id)}><Icon size={18} strokeWidth={1.8} /><span>{t[key]}</span>{id === 'notes' && notes.length > 0 && <small>{notes.length}</small>}</button>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-card"><span className="local-icon"><LockKeyhole size={16} /></span><span><strong>{t.storage}</strong><small>{t.usage}</small></span></div>
          <button className="language-toggle" onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}><Languages size={16} /><span>{t.language}</span></button>
          <span className="version-label">LIBRARY · v0.1.0-beta</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumbs"><span>{language === 'ar' ? 'مساحتي' : 'My space'}</span><span className="crumb-sep">/</span><strong>{heading}</strong></div>
          <div className="top-actions">
            {section !== 'settings' && <label className="global-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.search} aria-label={t.search} />{query && <button onClick={() => setQuery('')} aria-label={t.close}><X size={15} /></button>}</label>}
            <button className="button-primary add-book-button" onClick={() => fileInput.current?.click()} disabled={importing}><Plus size={17} />{t.add}</button>
            <input ref={fileInput} type="file" accept=".pdf,.epub,application/pdf,application/epub+zip" multiple hidden onChange={(event) => { if (event.target.files) void onFiles(event.target.files); event.target.value = ''; }} />
          </div>
        </header>

        <div className="content-scroll">
          {loading ? <div className="loading-library"><LoaderCircle size={25} className="spin" /><span>{t.loading}</span></div> : <>
            {(section === 'library' || section === 'reading') && <section className="library-view">
              {section === 'library' && <div className="library-hero"><div className="hero-copy"><span className="eyebrow">{language === 'ar' ? 'مكتبة شخصية · محلية أولًا' : 'PERSONAL LIBRARY · LOCAL FIRST'}</span><h1>{t.welcome}</h1><p>{t.intro}</p><div className="library-counts"><div><strong>{books.length.toLocaleString(language === 'ar' ? 'ar' : 'en')}</strong><span>{t.total}</span></div><i /><div><strong>{books.filter((book) => book.status === 'reading').length.toLocaleString(language === 'ar' ? 'ar' : 'en')}</strong><span>{t.active}</span></div><i /><div><strong>{books.filter((book) => book.status === 'finished').length.toLocaleString(language === 'ar' ? 'ar' : 'en')}</strong><span>{t.finished}</span></div></div></div><div className="hero-illustration" aria-hidden="true"><div className="line-sun" /><div className="line-book line-book-one" /><div className="line-book line-book-two" /><div className="line-book line-book-three" /><div className="line-shadow" /><span className="hero-spark">✦</span></div></div>}
              <div className="section-heading"><div><span className="eyebrow">{section === 'reading' ? t.current : t.shelf}</span><h2>{section === 'reading' ? t.reading : t.library}</h2></div>{section === 'library' && <div className="filter-pills" aria-label={language === 'ar' ? 'التصفية حسب نوع الملف' : 'Filter by file type'}><button className={filter === 'all' ? 'selected' : ''} onClick={() => setFilter('all')}>{t.all}</button><button className={filter === 'pdf' ? 'selected' : ''} onClick={() => setFilter('pdf')}>PDF</button><button className={filter === 'epub' ? 'selected' : ''} onClick={() => setFilter('epub')}>EPUB</button></div>}</div>
              {filteredBooks.length ? <div className="book-grid">{filteredBooks.map((book) => <BookCard key={book.id} book={book} language={language} words={t} onOpen={() => void openBook(book)} onEdit={() => setEditBook(book)} onDelete={() => void deleteBook(book)} />)}</div> : books.length === 0 && section === 'library' ? <div className="empty-library"><div className="empty-mark"><BookOpen size={33} strokeWidth={1.4} /></div><h2>{t.emptyTitle}</h2><p>{t.emptyBody}</p><button className="button-primary" onClick={() => fileInput.current?.click()}><Upload size={17} />{t.first}</button><span>{language === 'ar' ? 'PDF أو EPUB · حتى 150 م.ب للملف' : 'PDF or EPUB · up to 150 MB per file'}</span></div> : <div className="empty-filter"><Search size={21} /><p>{filteredBooks.length ? t.noRecent : t.nothingFound}</p></div>}
              {section === 'library' && books.length > 0 && <div className="privacy-strip"><ShieldCheck size={16} /><span>{t.storage}</span></div>}
            </section>}

            {section === 'notes' && <section className="page-view"><PageIntro eyebrow={language === 'ar' ? 'أفكار تبقى معك' : 'IDEAS TO KEEP'} title={t.notes} description={t.notesIntro} action={<button className="button-secondary" onClick={() => openComposer()} disabled={!books.length}><Plus size={16} />{t.addNote}</button>} />
              {notes.length ? <div className="notes-grid">{notes.map((note) => <article className="note-card" key={note.id}><div className="note-card-top"><span className="note-mark"><MessageSquareText size={16} /></span><button className="icon-button compact subtle-danger" aria-label={t.delete} onClick={async () => { if (window.confirm(t.delete + '?')) { await removeNote(note.id); await refresh(); } }}><Trash2 size={15} /></button></div>{note.quote && <blockquote>{note.quote}</blockquote>}<p className="note-body">{note.body}</p><div className="note-meta"><span>{note.bookTitle}</span>{note.location && <small>{note.location}</small>}{note.tags.map((tag) => <em key={tag}>{tag}</em>)}</div></article>)}</div> : <EmptyPanel icon={<NotebookPen size={23} />} title={t.noNotes} body={t.notesIntro} />}
            </section>}

            {section === 'bookmarks' && <section className="page-view"><PageIntro eyebrow={language === 'ar' ? 'مواضع تستحق العودة' : 'PLACES TO RETURN TO'} title={t.bookmarks} description={language === 'ar' ? 'كل إشارة مرتبطة بكتاب وموضع فعلي حفظته.' : 'Every bookmark points back to a book and a saved location.'} />{bookmarks.length ? <div className="bookmark-list">{bookmarks.map((bookmark) => <article className="bookmark-row" key={bookmark.id}><span className="bookmark-glyph"><BookMarked size={18} /></span><div className="bookmark-detail"><strong>{bookmark.bookTitle}</strong><span>{bookmark.location}</span><small>{new Date(bookmark.createdAt).toLocaleDateString(language)}</small></div><button className="button-secondary" onClick={() => void goToBookmark(bookmark)}>{t.goBook}<ChevronDown size={15} /></button><button className="icon-button compact" aria-label={t.delete} onClick={async () => { await removeBookmark(bookmark.id); await refresh(); }}><Trash2 size={15} /></button></article>)}</div> : <EmptyPanel icon={<BookMarked size={23} />} title={t.noBookmarks} body={language === 'ar' ? 'أضف إشارة من أدوات القارئ.' : 'Add a bookmark from the reader toolbar.'} />}</section>}

            {section === 'stats' && <section className="page-view"><PageIntro eyebrow={language === 'ar' ? 'نشاطك الفعلي' : 'YOUR ACTUAL ACTIVITY'} title={t.stats} description={language === 'ar' ? 'ملخص مبني على الكتب والجلسات المسجلة في هذا المتصفح.' : 'A summary based on books and sessions recorded in this browser.'} /><div className="stats-grid"><StatCard icon={<LibraryBig size={19} />} label={t.total} value={books.length.toLocaleString(language)} /><StatCard icon={<BookOpen size={19} />} label={t.current} value={books.filter((book) => book.status === 'reading').length.toLocaleString(language)} /><StatCard icon={<Check size={19} />} label={t.finished} value={books.filter((book) => book.status === 'finished').length.toLocaleString(language)} /><StatCard icon={<Clock3 size={19} />} label={t.actualTime} value={`${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`} /></div><div className="sessions-panel"><h3>{t.sessions}</h3>{sessions.length ? sessions.slice(0, 12).map((session) => { const book = books.find((item) => item.id === session.bookId); return <div className="session-row" key={session.id}><span>{book?.title || (language === 'ar' ? 'كتاب أزيل من المكتبة' : 'Book removed')}</span><small>{new Date(session.startedAt).toLocaleDateString(language)}</small><strong>{Math.round(session.durationMs / 60_000)} min</strong></div>; }) : <p>{t.noSessions}</p>}</div></section>}

            {section === 'settings' && <section className="page-view settings-view"><PageIntro eyebrow={language === 'ar' ? 'تفضيلات المكتبة' : 'LIBRARY PREFERENCES'} title={t.settings} description={t.usage} />
              <div className="settings-card"><div className="settings-icon"><Settings2 size={19} /></div><div className="settings-copy"><strong>{t.theme}</strong><p>{language === 'ar' ? 'اختر المظهر الذي يريح عينيك.' : 'Choose an appearance that feels comfortable.'}</p></div><select value={theme} onChange={(event) => setTheme(event.target.value as typeof theme)} aria-label={t.theme}><option value="light">{t.light}</option><option value="sepia">{t.sepia}</option><option value="dark">{t.dark}</option></select></div>
              <div className="settings-card"><div className="settings-icon"><Languages size={19} /></div><div className="settings-copy"><strong>{language === 'ar' ? 'لغة الواجهة' : 'Interface language'}</strong><p>{language === 'ar' ? 'العربية مع اتجاه من اليمين إلى اليسار، أو الإنجليزية.' : 'Arabic with right-to-left layout, or English.'}</p></div><button className="button-secondary" onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}>{t.language}</button></div>
              <div className="settings-card"><div className="settings-icon"><Archive size={19} /></div><div className="settings-copy"><strong>{t.export}</strong><p>{t.exportNote}</p></div><button className="button-secondary" onClick={() => void exportData()}><ArrowDownToLine size={15} />{t.export}</button></div>
              <div className="settings-card"><div className="settings-icon"><HardDrive size={19} /></div><div className="settings-copy"><strong>{language === 'ar' ? 'مساحة التخزين المحلية' : 'Local storage'}</strong><p>{language === 'ar' ? 'قد يزيل المتصفح بيانات الموقع عند نفاد المساحة أو حذف بيانات التصفح.' : 'The browser may clear site data when storage is low or browsing data is deleted.'}</p></div><span className="storage-badge">{storageEstimate?.usage ? formatSize(storageEstimate.usage, language) : language === 'ar' ? 'محلي' : 'Local'}</span></div>
              <div className="settings-card settings-card--ai"><div className="settings-icon"><Sparkles size={19} /></div><div className="settings-copy"><strong>{t.ai}</strong><p>{t.aiBody}</p></div><span className="future-badge">{t.aiConfigure}</span></div>
              {installPrompt && <div className="settings-card"><div className="settings-icon"><FilePlus2 size={19} /></div><div className="settings-copy"><strong>{t.install}</strong><p>{t.installHint}</p></div><button className="button-secondary" onClick={() => void requestInstall()}>{t.install}</button></div>}
              <div className="privacy-page-card"><span><ShieldCheck size={19} />{t.privacy}</span><h2>{t.privacyTitle}</h2><p>{t.privacyBody}</p><small>{t.external}</small></div>
            </section>}
          </>}
        </div>
      </main>

      {dragging && <div className="drop-overlay" onDragOver={(event) => event.preventDefault()} onDragLeave={() => setDragging(false)} onDrop={dropFiles}><div><Upload size={28} /><strong>{t.drag}</strong><span>PDF · EPUB</span></div></div>}
      {notice && <div role={notice.error ? 'alert' : 'status'} className={`toast ${notice.error ? 'toast-error' : ''}`}><span>{notice.text}</span><button className="icon-button compact" onClick={() => setNotice(null)} aria-label={t.close}><X size={15} /></button></div>}
      {importing && <div className="import-progress" role="status"><LoaderCircle className="spin" size={17} />{t.adding}</div>}
      {currentBook && <Suspense fallback={<div className="reader-booting" role="status">{t.loading}</div>}><Reader book={currentBook} language={language} onClose={() => { setCurrentBook(null); void refresh(); }} onNote={(location) => openComposer(currentBook, location)} /></Suspense>}
      {draft && <NoteDialog draft={draft} books={books} language={language} words={t} onClose={() => setDraft(null)} onSave={submitNote} />}
      {editBook && <EditDialog book={editBook} words={t} onClose={() => setEditBook(null)} onSave={saveEditedBook} />}
    </div>
  );
}

function BookCard({ book, language, words: t, onOpen, onEdit, onDelete }: { book: BookRecord; language: Language; words: UiWords; onOpen: () => void; onEdit: () => void; onDelete: () => void }) {
  const [menu, setMenu] = useState(false);
  const percentage = Math.max(0, Math.min(100, book.progress));
  return <article className="book-card">
    <button className={`book-cover ${bookTone(book.id)}`} onClick={onOpen} aria-label={`${t.open}: ${book.title}`}><span className="cover-ornament" /><span className="cover-format">{book.format.toUpperCase()}</span><span className="cover-title">{book.title}</span><span className="cover-author">{book.author || t.noAuthor}</span><span className="cover-maker">LIBRARY · {t.bookplate}</span></button>
    <div className="book-card-info"><div className="book-main-line"><button className="book-title-button" onClick={onOpen}>{book.title}</button><div className="book-menu-wrap"><button className="icon-button compact" aria-label={language === 'ar' ? 'خيارات الكتاب' : 'Book options'} onClick={() => setMenu((value) => !value)}><MoreHorizontal size={17} /></button>{menu && <div className="book-menu"><button onClick={() => { setMenu(false); onEdit(); }}><FileText size={14} />{t.edit}</button><button className="danger-item" onClick={() => { setMenu(false); onDelete(); }}><Trash2 size={14} />{t.remove}</button></div>}</div></div><span className="book-author-line">{book.author || t.noAuthor}</span><div className="book-card-meta"><span className={`format-badge ${book.format}`}>{book.format.toUpperCase()}</span><span>{formatSize(book.size, language)}</span>{book.pageCount && <span>{book.pageCount} {t.pages}</span>}</div><div className="book-progress-caption"><span>{book.status === 'finished' ? t.finished : t.progress}</span><span>{Math.round(percentage)}%</span></div><div className="book-progress-track"><span style={{ width: `${percentage}%` }} /></div><div className="book-card-footer"><span>{book.lastOpenedAt ? `${t.lastOpened}: ${new Date(book.lastOpenedAt).toLocaleDateString(language)}` : new Date(book.addedAt).toLocaleDateString(language)}</span><button onClick={onOpen}>{book.status === 'reading' ? t.continue : t.read}<span>↗</span></button></div></div>
  </article>;
}

function PageIntro({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="page-intro"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}
function EmptyPanel({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return <div className="empty-panel"><span>{icon}</span><h3>{title}</h3><p>{body}</p></div>;
}
function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return <article className="stat-card"><span className="stat-icon">{icon}</span><span>{label}</span><strong>{value}</strong></article>;
}

function NoteDialog({ draft, books, language, words: t, onClose, onSave }: { draft: Draft; books: BookRecord[]; language: Language; words: UiWords; onClose: () => void; onSave: (body: string, quote: string, tags: string, location: string) => void }) {
  const [bookId, setBookId] = useState(draft.bookId || books[0]?.id || '');
  const [body, setBody] = useState(draft.note?.body || '');
  const [quote, setQuote] = useState(draft.note?.quote || '');
  const [location, setLocation] = useState(draft.note?.location || draft.location || '');
  const [tags, setTags] = useState(draft.note?.tags.join(', ') || '');
  const chosenBook = books.find((book) => book.id === bookId);
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><form className="modal-card" dir={language === 'ar' ? 'rtl' : 'ltr'} onSubmit={(event) => { event.preventDefault(); onSave(body, quote, tags, location); }}><div className="modal-heading"><div><span className="eyebrow">{language === 'ar' ? 'دفتر المعرفة' : 'KNOWLEDGE NOTEBOOK'}</span><h2>{t.addNote}</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label={t.close}><X size={18} /></button></div><label>{t.selectBook}<select required value={bookId} onChange={(event) => setBookId(event.target.value)}><option value="">—</option>{books.map((book) => <option key={book.id} value={book.id}>{book.title}</option>)}</select></label><label>{t.noteTitle}<textarea required rows={4} value={body} onChange={(event) => setBody(event.target.value)} autoFocus /></label><label>{t.quote}<textarea rows={2} value={quote} onChange={(event) => setQuote(event.target.value)} /></label><div className="form-row"><label>{t.location}<input value={location} onChange={(event) => setLocation(event.target.value)} placeholder={language === 'ar' ? 'مثال: صفحة ١٢' : 'e.g. page 12'} /></label><label>{language === 'ar' ? 'وسوم (افصل بينها بفاصلة)' : 'Tags (comma-separated)'}<input value={tags} onChange={(event) => setTags(event.target.value)} /></label></div><div className="source-reminder"><ShieldCheck size={15} /><span>{language === 'ar' ? `المصدر: ${chosenBook?.title || '—'}${location ? ` · ${location}` : ''}. لن ينشئ التطبيق اقتباسًا من تلقاء نفسه.` : `Source: ${chosenBook?.title || '—'}${location ? ` · ${location}` : ''}. Quotes are never invented by the app.`}</span></div><div className="modal-actions"><button type="button" className="button-secondary" onClick={onClose}>{t.cancel}</button><button type="submit" className="button-primary">{t.saveNote}</button></div></form></div>;
}

function EditDialog({ book, words: t, onClose, onSave }: { book: BookRecord; words: UiWords; onClose: () => void; onSave: (title: string, author: string) => void }) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><form className="modal-card edit-modal" onSubmit={(event) => { event.preventDefault(); onSave(title, author); }}><div className="modal-heading"><div><span className="eyebrow">{book.format.toUpperCase()}</span><h2>{t.editing}</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label={t.close}><X size={18} /></button></div><label>{t.title}<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={300} /></label><label>{t.author}<input value={author} onChange={(event) => setAuthor(event.target.value)} maxLength={300} /></label><div className="modal-actions"><button className="button-secondary" type="button" onClick={onClose}>{t.cancel}</button><button className="button-primary" type="submit">{t.save}</button></div></form></div>;
}

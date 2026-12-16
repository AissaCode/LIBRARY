import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Check, ChevronDown, ChevronLeft, ChevronRight, LoaderCircle, Minus, Plus, Search, X } from 'lucide-react';
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import ePub from 'epubjs';
import type { BookRecord, ReadingPosition } from './model';
import { saveBook, saveBookmark, saveSession } from './db';

GlobalWorkerOptions.workerSrc = pdfWorker;

type Language = 'ar' | 'en';
type Theme = 'light' | 'sepia' | 'dark';
interface Props {
  book: BookRecord;
  language: Language;
  onClose: () => void;
  onNote: (location: string) => void;
}

const copy = {
  ar: { close: 'العودة للمكتبة', page: 'صفحة', previous: 'السابق', next: 'التالي', fit: 'ملاءمة العرض', note: 'ملاحظة', bookmark: 'إشارة مرجعية', themes: 'مظهر القراءة', light: 'فاتح', sepia: 'ورقي', dark: 'داكن', search: 'ابحث داخل الكتاب', searchGo: 'بحث', searching: 'جارٍ البحث…', noMatch: 'لم يُعثر على النص في الصفحات المفحوصة.', error: 'تعذر فتح هذا الكتاب. قد يكون تالفًا أو محميًا.', loading: 'جارٍ تجهيز الكتاب…', saved: 'حُفظ موضع القراءة تلقائيًا', font: 'حجم الخط', toc: 'فهرس المحتويات', result: 'نتيجة البحث' },
  en: { close: 'Back to library', page: 'Page', previous: 'Previous', next: 'Next', fit: 'Fit to view', note: 'Note', bookmark: 'Bookmark', themes: 'Reading theme', light: 'Light', sepia: 'Paper', dark: 'Dark', search: 'Search inside book', searchGo: 'Search', searching: 'Searching…', noMatch: 'No match found in the pages scanned.', error: 'This book could not be opened. It may be damaged or protected.', loading: 'Preparing book…', saved: 'Reading position saves automatically', font: 'Font size', toc: 'Contents', result: 'Search result' },
};


export default function Reader({ book: initialBook, language, onClose, onNote }: Props) {
  const t = copy[language];
  const rtl = language === 'ar';
  const epubHost = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfHost = useRef<HTMLDivElement>(null);
  const renditionRef = useRef<ReturnType<ReturnType<typeof ePub>['renderTo']> | null>(null);
  const epubBookRef = useRef<ReturnType<typeof ePub> | null>(null);
  const searchToken = useRef(0);
  const [theme, setTheme] = useState<Theme>('sepia');
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(initialBook.position?.kind === 'pdf' ? initialBook.position.page : 1);
  const [pageCount, setPageCount] = useState(initialBook.pageCount ?? 0);
  const [progress, setProgress] = useState(initialBook.progress);
  const [cfi, setCfi] = useState(initialBook.position?.kind === 'epub' ? initialBook.position.cfi : '');
  const [fontSize, setFontSize] = useState(100);
  const [toc, setToc] = useState<Array<{ label: string; href: string }>>([]);
  const [tocOpen, setTocOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [scale, setScale] = useState(1);
  const [searchValue, setSearchValue] = useState('');
  const [searchState, setSearchState] = useState('');
  const [searching, setSearching] = useState(false);
  const startedAt = useRef(Date.now());
  const activeTime = useRef(0);
  const visibleSince = useRef(document.visibilityState === 'visible' ? performance.now() : null);
  const currentPosition = useRef<ReadingPosition>(initialBook.position);

  const persistPosition = useCallback(async (position: ReadingPosition, ratio: number) => {
    currentPosition.current = position;
    setProgress(ratio);
    await saveBook({ ...initialBook, position, progress: Math.max(0, Math.min(100, ratio)), status: ratio >= 99.5 ? 'finished' : 'reading', lastOpenedAt: new Date().toISOString() });
  }, [initialBook]);

  useEffect(() => {
    const changeVisibility = () => {
      if (document.visibilityState === 'hidden' && visibleSince.current !== null) {
        activeTime.current += Math.max(0, performance.now() - visibleSince.current);
        visibleSince.current = null;
      } else if (document.visibilityState === 'visible' && visibleSince.current === null) {
        visibleSince.current = performance.now();
      }
    };
    document.addEventListener('visibilitychange', changeVisibility);
    return () => document.removeEventListener('visibilitychange', changeVisibility);
  }, []);

  useEffect(() => {
    let disposed = false;
    let objectUrl = '';
    setLoading(true);
    setError('');
    if (initialBook.format === 'pdf') {
      objectUrl = URL.createObjectURL(initialBook.blob);
      const task = getDocument({ url: objectUrl, isEvalSupported: false, useSystemFonts: true });
      task.promise.then((documentProxy) => {
        if (disposed) { void documentProxy.destroy(); return; }
        setPdf(documentProxy);
        setPageCount(documentProxy.numPages);
        setPage(Math.max(1, Math.min(documentProxy.numPages, initialBook.position?.kind === 'pdf' ? initialBook.position.page : 1)));
        setLoading(false);
      }).catch(() => { if (!disposed) { setError(t.error); setLoading(false); } });
      return () => {
        disposed = true;
        setPdf(null);
        void task.destroy().catch(() => undefined);
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      };
    }

    void (async () => {
      try {
        const epubBytes = await initialBook.blob.arrayBuffer();
        if (disposed) return;
        const epubBook = ePub(epubBytes);
        epubBookRef.current = epubBook;
        await epubBook.opened;
        const navigation = await epubBook.loaded.navigation;
        if (disposed) return;
        const flatten = (items: Array<{ label?: string; href?: string; subitems?: typeof items }>): Array<{ label: string; href: string }> => items.flatMap((item) => [
          ...(item.href ? [{ label: item.label || 'فصل', href: item.href }] : []),
          ...(item.subitems ? flatten(item.subitems) : []),
        ]);
        setToc(flatten(navigation.toc));
        const host = epubHost.current;
        if (!host) return;
        const rendition = epubBook.renderTo(host, { width: Math.max(1, host.clientWidth), height: Math.max(1, host.clientHeight), flow: 'paginated', spread: 'none', allowScriptedContent: false });
        renditionRef.current = rendition;
        rendition.themes.default({ body: { 'font-size': `${fontSize}%`, 'line-height': '1.85', 'padding': '0 1rem', 'font-family': 'Georgia, serif' } });
        rendition.on('relocated', (value: unknown) => {
          const location = value as { start?: { cfi?: unknown; percentage?: unknown } };
          const nextCfi = location?.start?.cfi;
          if (typeof nextCfi === 'string') {
            setCfi(nextCfi);
            const ratio = Number(location?.start?.percentage || 0) * 100;
            void persistPosition({ kind: 'epub', cfi: nextCfi }, ratio);
          }
        });
        await rendition.display(initialBook.position?.kind === 'epub' ? initialBook.position.cfi : undefined);
        if (!disposed) setLoading(false);
      } catch {
        if (!disposed) { setError(t.error); setLoading(false); }
      }
    })();
    return () => {
      disposed = true;
      renditionRef.current?.destroy();
      renditionRef.current = null;
      epubBookRef.current?.destroy?.();
      epubBookRef.current = null;
      URL.revokeObjectURL(objectUrl);
    };
  // The viewer is mounted once for a selected book; font changes are applied by a separate effect.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBook.id]);

  useEffect(() => {
    if (!pdf || !canvasRef.current || !pdfHost.current) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | undefined;
    void (async () => {
      try {
        const pdfPage = await pdf.getPage(page);
        if (cancelled || !canvasRef.current || !pdfHost.current) return;
        const base = pdfPage.getViewport({ scale: 1 });
        const available = Math.max(280, pdfHost.current.clientWidth - 48);
        const fit = Math.min(available / base.width, 1.6);
        const viewport = pdfPage.getViewport({ scale: fit * scale });
        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        if (!context) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        renderTask = pdfPage.render({ canvasContext: context, viewport, transform: dpr === 1 ? undefined : [dpr, 0, 0, dpr, 0, 0] });
        await renderTask.promise;
        if (!cancelled) {
          const ratio = pageCount > 0 ? (page / pageCount) * 100 : 0;
          await persistPosition({ kind: 'pdf', page }, ratio);
        }
      } catch (cause) {
        if (!cancelled && !(cause instanceof Error && cause.name === 'RenderingCancelledException')) setError(t.error);
      }
    })();
    return () => { cancelled = true; renderTask?.cancel(); };
  }, [pdf, page, pageCount, scale, persistPosition, t.error]);

  useEffect(() => {
    renditionRef.current?.themes.fontSize(`${fontSize}%`);
  }, [fontSize]);

  const close = useCallback(async () => {
    if (document.visibilityState === 'visible' && visibleSince.current !== null) {
      activeTime.current += Math.max(0, performance.now() - visibleSince.current);
      visibleSince.current = null;
    }
    const position = currentPosition.current;
    if (position) {
      await saveBook({ ...initialBook, position, progress, status: progress >= 99.5 ? 'finished' : 'reading', lastOpenedAt: new Date().toISOString() });
    }
    const durationMs = Math.floor(activeTime.current);
    await saveSession({ id: crypto.randomUUID(), bookId: initialBook.id, startedAt: new Date(startedAt.current).toISOString(), durationMs });
    await pdf?.destroy().catch(() => undefined);
    onClose();
  }, [initialBook, onClose, pdf, progress]);

  const changePage = useCallback((direction: -1 | 1) => {
    if (initialBook.format === 'pdf') setPage((current) => Math.max(1, Math.min(pageCount, current + direction)));
    else if (direction < 0) void renditionRef.current?.prev();
    else void renditionRef.current?.next();
  }, [initialBook.format, pageCount]);

  const openToc = (href: string) => {
    setTocOpen(false);
    void renditionRef.current?.display(href);
  };

  const searchPdf = async () => {
    const query = searchValue.trim();
    if (!query || !pdf) return;
    const token = ++searchToken.current;
    setSearching(true);
    setSearchState('');
    try {
      for (let index = 1; index <= pageCount; index += 1) {
        if (token !== searchToken.current) return;
        const pdfPage = await pdf.getPage(index);
        const content = await pdfPage.getTextContent();
        const text = content.items.map((item) => 'str' in item ? item.str : '').join(' ');
        if (text.toLocaleLowerCase().includes(query.toLocaleLowerCase())) {
          setPage(index);
          setSearchState(`${t.result}: ${index} / ${pageCount}`);
          return;
        }
      }
      setSearchState(t.noMatch);
    } catch {
      setSearchState(t.noMatch);
    } finally {
      if (token === searchToken.current) setSearching(false);
    }
  };

  const locationLabel = useMemo(() => initialBook.format === 'pdf' ? `${t.page} ${page} / ${pageCount || '—'}` : `EPUB · ${Math.round(progress)}%`, [initialBook.format, page, pageCount, progress, t.page]);
  const bookmark = async () => {
    const location = initialBook.format === 'pdf' ? `${t.page} ${page}` : (cfi ? `CFI ${cfi}` : 'موضع غير متاح');
    await saveBookmark({ id: crypto.randomUUID(), bookId: initialBook.id, bookTitle: initialBook.title, location, position: currentPosition.current, createdAt: new Date().toISOString() });
  };

  return (
    <main className={`reader reader--${theme}`} dir={rtl ? 'rtl' : 'ltr'}>
      <header className="reader-topbar">
        <button className="icon-button reader-back" onClick={() => void close()} aria-label={t.close}><X size={19} /><span>{t.close}</span></button>
        <div className="reader-book-title"><strong>{initialBook.title}</strong><span>{initialBook.author || (language === 'ar' ? 'مؤلف غير محدد' : 'Author not specified')}</span></div>
        <span className="reader-saved"><Check size={15} />{t.saved}</span>
      </header>
      <div className="reader-toolbar">
        <div className="reader-toolbar-group">
          {initialBook.format === 'epub' && <button className="soft-button" onClick={() => setTocOpen((v) => !v)}><ChevronDown size={15} />{t.toc}</button>}
          <button className="soft-button" onClick={() => onNote(locationLabel)}>{t.note}</button>
          <button className="soft-button" onClick={() => void bookmark()}><BookmarkPlus size={16} />{t.bookmark}</button>
        </div>
        {initialBook.format === 'pdf' ? (
          <div className="reader-search">
            <Search size={16} />
            <input value={searchValue} onChange={(event) => setSearchValue(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void searchPdf(); }} placeholder={t.search} aria-label={t.search} />
            <button onClick={() => void searchPdf()} disabled={searching}>{searching ? t.searching : t.searchGo}</button>
          </div>
        ) : (
          <div className="reader-type-controls"><span>{t.font}</span><button className="icon-button compact" aria-label="تصغير الخط" onClick={() => setFontSize((value) => Math.max(80, value - 10))}><Minus size={15} /></button><span>{fontSize}%</span><button className="icon-button compact" aria-label="تكبير الخط" onClick={() => setFontSize((value) => Math.min(180, value + 10))}><Plus size={15} /></button></div>
        )}
        <label className="theme-control"><span>{t.themes}</span><select value={theme} onChange={(event) => setTheme(event.target.value as Theme)} aria-label={t.themes}><option value="light">{t.light}</option><option value="sepia">{t.sepia}</option><option value="dark">{t.dark}</option></select></label>
      </div>
      {searchState && <div className="reader-search-result" role="status">{searchState}</div>}
      {tocOpen && <aside className="reader-toc"><h3>{t.toc}</h3>{toc.length ? toc.map((item) => <button key={item.href} onClick={() => openToc(item.href)}>{item.label}</button>) : <p>{language === 'ar' ? 'لم يتوفر فهرس في هذا الملف.' : 'No table of contents was found in this file.'}</p>}</aside>}
      <section className="reader-stage" aria-label={initialBook.title}>
        {loading && <div className="reader-state"><LoaderCircle className="spin" size={26} /><span>{t.loading}</span></div>}
        {error && <div className="reader-state reader-error" role="alert">{error}</div>}
        {initialBook.format === 'pdf' ? <div className="pdf-host" ref={pdfHost} hidden={!!error || loading}>
          <canvas ref={canvasRef} aria-label={`${t.page} ${page}`} />
        </div> : <div className="epub-host" ref={epubHost} hidden={!!error} />}
      </section>
      <footer className="reader-bottombar">
        <button className="soft-button" onClick={() => changePage(-1)} disabled={initialBook.format === 'pdf' && page <= 1} aria-label={t.previous}>{rtl ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}{t.previous}</button>
        {initialBook.format === 'pdf' && <div className="pdf-page-input"><input aria-label={t.page} type="number" min="1" max={pageCount || undefined} value={page} onChange={(event) => setPage(Math.max(1, Math.min(pageCount || 1, Number(event.target.value) || 1)))} /><span>/ {pageCount || '—'}</span><button className="icon-button compact" onClick={() => setScale((value) => Math.max(0.7, +(value - 0.1).toFixed(1)))} aria-label="تصغير"><Minus size={14} /></button><button className="icon-button compact" onClick={() => setScale((value) => Math.min(2.2, +(value + 0.1).toFixed(1)))} aria-label="تكبير"><Plus size={14} /></button></div>}
        <div className="progress-area"><span>{locationLabel}</span><div className="progress-track"><span style={{ width: `${progress}%` }} /></div></div>
        <button className="soft-button" onClick={() => changePage(1)} disabled={initialBook.format === 'pdf' && page >= pageCount} aria-label={t.next}>{t.next}{rtl ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}</button>
      </footer>
    </main>
  );
}

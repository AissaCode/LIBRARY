declare module 'epubjs' {
  interface EpubMetadata {
    title?: string;
    creator?: string;
    language?: string;
    publisher?: string;
  }
  interface EpubNavigationItem {
    label?: string;
    href?: string;
    subitems?: EpubNavigationItem[];
  }
  interface EpubRendition {
    display(target?: string): Promise<unknown>;
    next(): Promise<unknown>;
    prev(): Promise<unknown>;
    on(event: string, callback: (value: unknown) => void): void;
    themes: {
      default(styles: Record<string, Record<string, string>>): void;
      fontSize(size: string): void;
    };
    destroy(): void;
  }
  interface EpubBook {
    opened: Promise<unknown>;
    loaded: { metadata: Promise<EpubMetadata>; navigation: Promise<{ toc: EpubNavigationItem[] }> };
    renderTo(element: HTMLElement, options?: Record<string, unknown>): EpubRendition;
    destroy(): Promise<void>;
  }
  const ePub: (input: string | ArrayBuffer, options?: Record<string, unknown>) => EpubBook;
  export default ePub;
}

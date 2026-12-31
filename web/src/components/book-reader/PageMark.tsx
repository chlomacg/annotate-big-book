import { formatPage } from '@/lib/post-editor/pages';

export function PageMark({ page }: { page: number }) {
  return (
    <span
      data-page={page}
      className="mx-1 scroll-mt-28 rounded bg-muted px-1.5 py-0.5 indent-0 font-sans text-[0.65em] whitespace-nowrap text-muted-foreground not-italic select-none"
    >
      p. {formatPage(page)}
    </span>
  );
}

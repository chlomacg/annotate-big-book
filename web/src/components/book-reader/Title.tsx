import type { ChapterId } from '@/lib/utils';
import { useChapterContext } from '@/lib/hooks/useChapterContext';

export function Title({ title }: { title: string; chapterId: ChapterId }) {
  const { progress } = useChapterContext();

  return (
    <div className="flex flex-col pt-2 mb-8 mt-4 font-bold text-center text-2xl md:sticky md:top-0 z-10 bg-(--color-background) border-b-2 border-taupe-600">
      <h1 className="mb-2">{title}</h1>
      {/* On phones the top bar shows progress instead. */}
      <div className="hidden md:flex w-full h-0.5 flex-row">
        <div style={{ width: `${progress}%` }} className="h-full bg-muted-foreground"></div>
      </div>
    </div>
  );
}

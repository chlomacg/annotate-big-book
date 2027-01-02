import type { ChapterId } from '@/lib/utils';
import { useReadProgress } from '@/lib/hooks/useReadProgress';

export function Title({ title, chapterId }: { title: string; chapterId: ChapterId }) {
  const barRef = useReadProgress(chapterId);

  return (
    <div className="flex flex-col pt-2 mb-8 mt-4 font-bold text-center text-2xl md:sticky md:top-0 z-10 bg-background border-b-2 border-input">
      <h1 className="mb-2">{title}</h1>
      {/* On phones the top bar shows progress instead. */}
      <div
        ref={barRef}
        className="hidden h-0.5 w-full origin-left [transform:scaleX(0)] bg-muted-foreground md:block"
      />
    </div>
  );
}

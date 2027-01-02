import { toGlobalIndex } from '@/lib/bookPositions';
import { useChapterContext } from '@/lib/hooks/useChapterContext';

export function TombstoneDoggerel({ index }: { index: number }) {
  const { chapterId } = useChapterContext();
  const globalIndex = toGlobalIndex(chapterId, index);

  return (
    <div data-global-index={globalIndex} className="w-fit mx-auto my-6 text-lg text-left font-serif">
      <p className="-indent-1.5">
        “Here lies a Hampshire Grenadier
        <br />
        Who caught his death
        <br />
        Drinking cold small beer.
        <br />
        A good soldier is ne’er forgot
        <br />
        Whether he dieth by musket
        <br />
      </p>
      <p className="text-center">Or by pot.”</p>
    </div>
  );
}

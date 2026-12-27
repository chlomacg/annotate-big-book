import { useCallback, useEffect, useRef, useState } from 'react';

type UseChapterRouletteOptions = {
  links: string[];
  onBeforeSpin?: () => void;
  onComplete: () => void;
};

export function useChapterRoulette({ links, onBeforeSpin, onComplete }: UseChapterRouletteOptions) {
  const [activeItem, setActiveItem] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<string | null>(null);
  const [isSpinning, setIsSpinning] = useState(false);

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const itemRefs = useRef(new Map<string, HTMLAnchorElement>());

  useEffect(() => () => clearTimeout(timeoutRef.current), []);

  useEffect(() => {
    if (!activeItem) return;
    itemRefs.current.get(activeItem)?.scrollIntoView({
      behavior: isSpinning ? 'auto' : 'smooth',
      block: 'center',
    });
  }, [activeItem, isSpinning]);

  const registerItemRef = useCallback(
    (link: string) => (el: HTMLAnchorElement | null) => {
      if (el) itemRefs.current.set(link, el);
      else itemRefs.current.delete(link);
    },
    [],
  );

  const spin = useCallback(() => {
    if (!links.length || isSpinning) return;

    onBeforeSpin?.();
    clearTimeout(timeoutRef.current);
    setIsSpinning(true);
    setSelectedItem(null);

    const winnerIndex = Math.floor(Math.random() * links.length);
    const totalSteps = links.length + winnerIndex;

    const tick = (totalTime: number) => {
      const step = Math.floor((totalSteps / 88) * (105 - 800 / (totalTime + 7.5)));
      const currentLink = links[step % links.length];
      setActiveItem(currentLink);

      if (step >= totalSteps) {
        const winnerLink = links[winnerIndex];
        setActiveItem(winnerLink);
        setSelectedItem(winnerLink);
        setIsSpinning(false);

        timeoutRef.current = setTimeout(() => {
          itemRefs.current.get(winnerLink)?.click();
          onComplete();
        }, 1500);
        return;
      }

      timeoutRef.current = setTimeout(() => tick(totalTime + 0.1), 10);
    };

    tick(0);
  }, [links, isSpinning, onBeforeSpin, onComplete]);

  return { activeItem, selectedItem, isSpinning, spin, registerItemRef };
}

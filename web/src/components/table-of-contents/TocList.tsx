import { ChevronDown } from 'lucide-react';
import { type ChapterId, type TitlesAndLinks } from '@/lib/utils';
import { ChapterProgressBadge } from './ChapterProgressBadge';

type TocListProps = {
  items: TitlesAndLinks;
  activeItem: string | null;
  selectedItem: string | null;
  registerItemRef: (link: string) => (el: HTMLAnchorElement | null) => void;
};

export function TocList({ items, activeItem, selectedItem, registerItemRef }: TocListProps) {
  return (
    <>
      {items.map((el) =>
        Array.isArray(el) ? (
          <TocSection
            key={el[0].link}
            title={el[0].title}
            items={el.slice(1)}
            activeItem={activeItem}
            selectedItem={selectedItem}
            registerItemRef={registerItemRef}
          />
        ) : (
          <TocItem
            key={el.link}
            title={el.title}
            link={el.link}
            active={activeItem === el.link}
            selected={selectedItem === el.link}
            refCallback={registerItemRef(el.link)}
          />
        ),
      )}
    </>
  );
}

function TocSection({ title, items, activeItem, selectedItem, registerItemRef }: { title: string } & TocListProps) {
  return (
    <details className="rounded-lg bg-taupe-800 py-2.5 pl-3 pr-1.5 mt-1 mb-3 [&[open]>summary_svg]:rotate-180">
      <summary className="flex cursor-pointer list-none items-center justify-between font-medium text-taupe-300 hover:text-white">
        <span className="block rounded-lg text-sm font-medium">{title}</span>
        <ChevronDown className="h-5 w-5 mr-2 transition-transform duration-200" />
      </summary>
      <div className="block mt-2">
        <TocList items={items} activeItem={activeItem} selectedItem={selectedItem} registerItemRef={registerItemRef} />
      </div>
    </details>
  );
}

function TocItem({
  title,
  link,
  active,
  selected,
  refCallback,
}: {
  title: string;
  link: ChapterId;
  active: boolean;
  selected: boolean;
  refCallback: (el: HTMLAnchorElement | null) => void;
}) {
  const showProgress = !/^Part|Appendices/.test(title);
  const stateClasses = selected
    ? 'animate-blink text-orange-200 bg-taupe-800'
    : active
      ? 'font-bold text-orange-200 bg-taupe-800'
      : 'text-taupe-300';

  return (
    <a
      ref={refCallback}
      href={`/#${link}`}
      className={`block rounded-lg px-2 py-2.5 text-sm font-medium hover:bg-taupe-800 hover:text-white ${stateClasses}`}
    >
      <div className="flex flex-row justify-between gap-8 items-center">
        <span>{title}</span>
        {showProgress && <ChapterProgressBadge chapterId={link} />}
      </div>
    </a>
  );
}

import { Children, isValidElement, useId, useRef, useState, type ReactElement, type ReactNode } from 'react';

type TabProps = { id: string; label: string; children: ReactNode };

/** One panel of a `<Tabs>`. It draws nothing by itself. */
export function Tab(props: TabProps): ReactNode {
  return props.children;
}

/**
 * A row of labelled buttons above the panel they switch between, following the WAI-ARIA tabs pattern:
 * one tab stop for the row, arrow keys, Home and End to move, and only the chosen panel mounted.
 * Pass `value` and `onChange` to control which tab is open.
 */
export function Tabs({
  label,
  value,
  onChange,
  children,
}: {
  /** Names the set of tabs for screen readers. */
  label: string;
  value?: string;
  onChange?: (id: string) => void;
  children: ReactNode;
}) {
  const tabs = Children.toArray(children).filter(isValidElement) as ReactElement<TabProps>[];
  const [own, setOwn] = useState(tabs[0]?.props.id);
  const wanted = value ?? own;
  const chosen = tabs.find((tab) => tab.props.id === wanted) ?? tabs[0];
  const prefix = useId();
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  const choose = (id: string) => {
    setOwn(id);
    onChange?.(id);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const at = tabs.indexOf(chosen);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const { id } = tabs[(to + tabs.length) % tabs.length].props;
    choose(id);
    buttons.current.get(id)?.focus();
  };

  return (
    <div>
      <div role="tablist" aria-label={label} className="flex border-b border-border font-sans" onKeyDown={onKeyDown}>
        {tabs.map(({ props: { id, label } }) => {
          const selected = id === chosen.props.id;
          return (
            <button
              key={id}
              ref={(button) => {
                if (button) buttons.current.set(id, button);
                else buttons.current.delete(id);
              }}
              type="button"
              role="tab"
              id={`${prefix}-tab-${id}`}
              aria-controls={`${prefix}-panel-${id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => choose(id)}
              // Selection shows as weight and an underline, not only as color.
              className="flex-1 cursor-pointer border-b-3 border-transparent px-3 py-3 text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-selected:border-primary aria-selected:font-bold aria-selected:text-foreground"
            >
              {label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => {
        const { id } = tab.props;
        const selected = id === chosen.props.id;
        return (
          <div
            key={id}
            role="tabpanel"
            id={`${prefix}-panel-${id}`}
            aria-labelledby={`${prefix}-tab-${id}`}
            hidden={!selected}
            tabIndex={0}
            className="focus-visible:outline-2 focus-visible:outline-ring"
          >
            {selected && tab}
          </div>
        );
      })}
    </div>
  );
}

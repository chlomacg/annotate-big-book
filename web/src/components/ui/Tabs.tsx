import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { Tab as TabButton, TabGroup, TabList, TabPanel, TabPanels } from '@headlessui/react';

type TabProps = { id: string; label: string; children: ReactNode };

/** One panel of a `<Tabs>`. It draws nothing by itself. */
export function Tab(props: TabProps): ReactNode {
  return props.children;
}

/** A row of labelled buttons above the panel they switch between. Only the chosen panel is mounted. */
export function Tabs({
  label,
  value,
  onChange,
  children,
}: {
  /** Names the set of tabs for screen readers. */
  label: string;
  /** The id of the open tab. The first one opens if there's no such tab. */
  value: string;
  onChange: (id: string) => void;
  children: ReactNode;
}) {
  const tabs = Children.toArray(children).filter(isValidElement) as ReactElement<TabProps>[];
  const chosen = tabs.findIndex((tab) => tab.props.id === value);

  return (
    <TabGroup selectedIndex={Math.max(0, chosen)} onChange={(index) => onChange(tabs[index].props.id)}>
      <TabList aria-label={label} className="flex border-b border-border font-sans">
        {tabs.map(({ props: { id, label } }) => (
          <TabButton
            key={id}
            // Selection shows as weight and an underline, not only as color.
            className="flex-1 cursor-pointer border-b-3 border-transparent px-3 py-3 text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-selected:border-primary aria-selected:font-bold aria-selected:text-foreground"
          >
            {label}
          </TabButton>
        ))}
      </TabList>
      <TabPanels>
        {tabs.map((tab) => (
          <TabPanel key={tab.props.id} className="focus-visible:outline-2 focus-visible:outline-ring">
            {tab}
          </TabPanel>
        ))}
      </TabPanels>
    </TabGroup>
  );
}

import { Switch } from '@headlessui/react';

/** An on/off switch. Put it in a Headless UI `Field` with a `Label` to name it. */
export function Toggle({ state, onToggle }: { state: boolean; onToggle: () => void }) {
  return (
    <Switch
      checked={state}
      onChange={onToggle}
      className="group h-5 w-11 shrink-0 cursor-pointer rounded-full border border-input bg-muted transition-colors duration-200 data-checked:border-checked data-checked:bg-checked"
    >
      <span className="-m-px block size-5 rounded-full border bg-muted-foreground shadow-sm transition-[transform,background-color,border-color] duration-200 will-change-transform group-data-checked:[transform:translateX(1.5rem)] group-data-checked:border-checked group-data-checked:bg-checked-foreground" />
    </Switch>
  );
}

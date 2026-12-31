export function Toggle({ state, onToggle, id }: { state: boolean; onToggle: () => void; id: string }) {
  return (
    <div className="relative inline-block w-11 h-5">
      <input
        id={id}
        type="checkbox"
        onClick={onToggle}
        defaultChecked={state}
        className="peer appearance-none w-11 h-5 bg-muted border border-input rounded-full checked:border-checked checked:bg-checked cursor-pointer transition-colors duration-300"
      />
      <label
        htmlFor={id}
        className="absolute top-0 left-0 w-5 h-5 bg-muted-foreground peer-checked:bg-checked-foreground rounded-full border shadow-sm transition duration-300 peer-checked:translate-x-6 peer-checked:border-checked cursor-pointer"
      ></label>
    </div>
  );
}

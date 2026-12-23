import { Plus, Search } from "lucide-react";
import type { ChangeEvent, KeyboardEvent, ReactNode, Ref } from "react";

export function SearchRoot({ ref, children }: { ref: Ref<HTMLDivElement>; children: ReactNode }) {
  return (
    <div ref={ref} className="relative">
      {children}
    </div>
  );
}

export function SearchField({
  ref,
  value,
  label,
  onChange,
  onFocus,
  onKeyDown,
  describedBy,
}: {
  ref?: Ref<HTMLInputElement>;
  value: string;
  label: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onFocus: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  describedBy?: string;
}) {
  return (
    <label className="flex items-center gap-2 rounded-lg bg-secondary px-3 py-2 focus-within:ring-3 focus-within:ring-ring/50">
      <Search aria-hidden="true" className="size-4 text-muted-foreground" />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={onChange}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        aria-label={label}
        aria-describedby={describedBy}
        placeholder={label}
        autoComplete="off"
        className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
    </label>
  );
}

export function SearchPopup({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-x-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-lg border bg-popover shadow-md">
      {children}
    </div>
  );
}

export function SearchNote({ children }: { children: string }) {
  return (
    <p role="status" className="p-3 text-center text-xs text-muted-foreground">
      {children}
    </p>
  );
}

export function ResultButton({
  onClick,
  label,
  children,
}: {
  onClick: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-secondary focus-visible:bg-secondary focus-visible:-outline-offset-2"
    >
      <Plus aria-hidden="true" className="size-3 text-muted-foreground" />
      {children}
    </button>
  );
}

export function ResultName({ children }: { children: string }) {
  return <span className="font-medium">{children}</span>;
}

export function ResultCountry({ children }: { children: string }) {
  return <span className="text-xs text-muted-foreground">{children}</span>;
}

export function ResultCoordinates({ children }: { children: string }) {
  return <span className="ml-auto font-mono text-xs text-muted-foreground">{children}</span>;
}

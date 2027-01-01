import { NoteText, RefusedText, StatusText } from "@/shared/notes.style";

/** A quiet line of context. */
export function Note({ children }: { children: string }) {
  return <NoteText>{children}</NoteText>;
}

/** Why a control beside it is off, named by its `aria-describedby`. */
export function RefusedNote({ id, children }: { id: string; children: string }) {
  return <RefusedText id={id}>{children}</RefusedText>;
}

/** An outcome announced to screen readers: as an alert when it `failed`, else politely. */
export function StatusMessage({ failed, children }: { failed: boolean; children: string }) {
  return <StatusText failed={failed}>{children}</StatusText>;
}

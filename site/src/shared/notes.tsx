import { NoteText, StatusText } from "@/shared/notes.style";

/** A quiet line of context. */
export function Note({ children }: { children: string }) {
  return <NoteText>{children}</NoteText>;
}

/** An outcome announced to screen readers: as an alert when it `failed`, else politely. */
export function StatusMessage({ failed, children }: { failed: boolean; children: string }) {
  return <StatusText failed={failed}>{children}</StatusText>;
}

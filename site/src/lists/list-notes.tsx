import { useTranslations } from "next-intl";
import type { ListLibrary } from "@/cities/use-list-library";
import {
  HeldNote,
  MoveBanner,
  MoveButton,
  MoveRefusal,
  MoveRefusals,
  MoveText,
  NotesStack,
  RemoveHeldButton,
} from "@/lists/list-notes.style";
import { Note, StatusMessage } from "@/shared/notes";

export type ListNotesProps = Pick<
  ListLibrary,
  | "kept"
  | "expired"
  | "held"
  | "heldMove"
  | "browserUnreadable"
  | "move"
  | "refusals"
  | "status"
  | "canChange"
  | "removeHeld"
  | "moveToAccount"
>;

/** What the saved lists' page says about them: where they are kept, a session found expired,
 * the account out of reach, lists moved from this browser, and the last change's outcome. */
export function ListNotes(notes: ListNotesProps) {
  const t = useTranslations();
  return (
    <NotesStack>
      {notes.kept.failed ? (
        <StatusMessage failed>{notes.kept.text}</StatusMessage>
      ) : (
        <Note>{notes.kept.text}</Note>
      )}
      {notes.expired && <StatusMessage failed>{t("savedLists.signedOut")}</StatusMessage>}
      {notes.held && <StatusMessage failed>{notes.held}</StatusMessage>}
      {notes.heldMove.notes.map((note) => (
        <StatusMessage key={note} failed={false}>
          {note}
        </StatusMessage>
      ))}
      {notes.heldMove.kept.map((kept) => (
        <HeldNote key={kept.list.id}>
          <StatusMessage failed>{kept.text}</StatusMessage>
          <RemoveHeldButton
            label={kept.removeLabel}
            disabled={!notes.canChange}
            onClick={() => notes.removeHeld(kept.list)}
          />
        </HeldNote>
      ))}
      {notes.browserUnreadable && <StatusMessage failed>{notes.browserUnreadable}</StatusMessage>}
      {notes.move && (
        <MoveBanner>
          <MoveText>{notes.move.label}</MoveText>
          <MoveButton disabled={!notes.canChange} onClick={notes.moveToAccount}>
            {t("savedLists.moveToAccount")}
          </MoveButton>
        </MoveBanner>
      )}
      {notes.refusals && (
        <MoveRefusals>
          {notes.refusals.map((refusal) => (
            <MoveRefusal key={refusal.id}>{refusal.text}</MoveRefusal>
          ))}
        </MoveRefusals>
      )}
      {notes.status && (
        <StatusMessage failed={notes.status.failed}>{notes.status.text}</StatusMessage>
      )}
    </NotesStack>
  );
}

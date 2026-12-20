"use client";

import { useTranslations } from "next-intl";
import { MAX_LIST_NAME } from "@/cities/list-validation";
import type { ListLibrary } from "@/cities/use-list-library";
import { LISTS_PAGE } from "@/lists/list-editor.helpers";
import {
  BackLink,
  CancelButton,
  ClearDateButton,
  DateField,
  DateRow,
  EditorActions,
  EditorForm,
  EditorMessage,
  EditorTitle,
  Field,
  FieldLabel,
  Hint,
  LoadingEditor,
  NameField,
  PlaceCountry,
  PlaceName,
  PlaceRow,
  PlaceRows,
  PlacesHeading,
  SaveChangesButton,
  Warning,
} from "@/lists/list-editor.style";
import { useListEditor } from "@/lists/use-list-editor";

const NAME_ID = "list-editor-name";
const START_ID = "list-editor-start";

/** One saved list's name, first day and places, edited as a draft and saved on Save changes. */
export function ListEditor(props: { id: string; library: ListLibrary }) {
  const t = useTranslations();
  const editor = useListEditor(props, t);
  const { view } = editor;
  if (editor.loading) return <LoadingEditor>{t("savedLists.loading")}</LoadingEditor>;
  if (editor.notice) {
    return (
      <EditorMessage>
        {editor.notice.failed ? (
          <Warning>{editor.notice.text}</Warning>
        ) : (
          <p>{editor.notice.text}</p>
        )}
        <BackLink href={LISTS_PAGE}>{t("lists.back")}</BackLink>
      </EditorMessage>
    );
  }
  return (
    <EditorForm label={view.title} onSubmit={editor.save}>
      <BackLink href={LISTS_PAGE}>{t("lists.back")}</BackLink>
      <EditorTitle>{view.title}</EditorTitle>
      <Field>
        <FieldLabel htmlFor={NAME_ID}>{t("lists.name")}</FieldLabel>
        <NameField
          id={NAME_ID}
          value={view.name}
          maxLength={MAX_LIST_NAME}
          onChange={editor.changeName}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={START_ID}>{t("lists.startField")}</FieldLabel>
        <DateRow>
          <DateField
            ref={editor.startField}
            id={START_ID}
            value={view.start}
            onChange={editor.changeStart}
          />
          <ClearDateButton disabled={!view.hasStart} onClick={editor.clearStart}>
            {t("lists.clearStart")}
          </ClearDateButton>
        </DateRow>
        {view.startHint && <Hint>{view.startHint}</Hint>}
      </Field>
      <PlacesHeading>{view.placeCount}</PlacesHeading>
      <PlaceRows label={t("lists.places")}>
        {view.places.map((place) => (
          <PlaceRow key={place.key}>
            <PlaceName>{place.name}</PlaceName>
            <PlaceCountry>{place.country}</PlaceCountry>
          </PlaceRow>
        ))}
      </PlaceRows>
      {view.unreachable && <Warning>{view.unreachable}</Warning>}
      {view.changedElsewhere && <Warning>{view.changedElsewhere}</Warning>}
      <EditorActions>
        <SaveChangesButton disabled={!view.canSave}>{t("lists.saveChanges")}</SaveChangesButton>
        <CancelButton onClick={editor.cancel}>{t("lists.cancel")}</CancelButton>
      </EditorActions>
    </EditorForm>
  );
}

"use client";

import { closestCenter, DndContext } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useTranslations } from "next-intl";
import type { ChangeEvent, Ref } from "react";
import { CitySearch } from "@/cities/city-search";
import { MAX_LIST_NAME } from "@/cities/list-validation";
import type { ListLibrary } from "@/cities/use-list-library";
import { LISTS_PAGE } from "@/lists/list-editor.helpers";
import {
  AddPlace,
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
  PlaceHandle,
  PlaceName,
  PlaceRow,
  PlaceRows,
  PlacesHeading,
  PlaceText,
  PlaceTools,
  RemovePlaceButton,
  SaveChangesButton,
  ToolButton,
  VisitSelect,
  Warning,
} from "@/lists/list-editor.style";
import { useEditorPlace, useListEditor } from "@/lists/use-list-editor";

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
            {...editor.startPicker}
          />
          <ClearDateButton disabled={!view.hasStart} onClick={editor.clearStart}>
            {t("lists.clearStart")}
          </ClearDateButton>
        </DateRow>
        {view.startHint && <Hint>{view.startHint}</Hint>}
      </Field>
      <PlacesHeading>{view.placeCount}</PlacesHeading>
      <DndContext
        sensors={editor.sensors}
        collisionDetection={closestCenter}
        onDragEnd={editor.dragEnd}
      >
        <SortableContext items={view.ids} strategy={verticalListSortingStrategy}>
          <PlaceRows label={t("lists.places")}>
            {view.places.map((place) => (
              <EditorPlace
                key={place.id}
                {...place}
                onDay={editor.changeDay}
                onRemove={editor.remove}
                removeRef={editor.removeButton(place.id)}
              />
            ))}
          </PlaceRows>
        </SortableContext>
      </DndContext>
      {view.needsPlace && <Warning>{view.needsPlace}</Warning>}
      <PlaceTools>
        <ToolButton reverse disabled={!view.canReverse} onClick={editor.reverse}>
          {t("lists.reverse")}
        </ToolButton>
        {view.hasDays && <ToolButton onClick={editor.sameDay}>{t("forecast.sameDay")}</ToolButton>}
      </PlaceTools>
      {view.canAdd ? (
        <AddPlace ref={editor.addPlace}>
          <CitySearch
            onPick={editor.add}
            label={t("lists.addPlace")}
            onKeyDown={editor.keepEnter}
          />
        </AddPlace>
      ) : (
        view.limit && <Hint>{view.limit}</Hint>
      )}
      {view.unreachable && <Warning>{view.unreachable}</Warning>}
      {view.changedElsewhere && <Warning>{view.changedElsewhere}</Warning>}
      <EditorActions>
        <SaveChangesButton disabled={!view.canSave}>{t("lists.saveChanges")}</SaveChangesButton>
        <CancelButton onClick={editor.cancel}>{t("lists.cancel")}</CancelButton>
      </EditorActions>
    </EditorForm>
  );
}

function EditorPlace(props: {
  id: string;
  name: string;
  country: string;
  day: string;
  options: { value: string; label: string }[];
  reorderLabel: string;
  visitLabel: string;
  removeLabel: string;
  onDay: (id: string, event: ChangeEvent<HTMLSelectElement>) => void;
  onRemove: (id: string) => void;
  removeRef: Ref<HTMLButtonElement>;
}) {
  const row = useEditorPlace(props.id);
  return (
    <PlaceRow
      ref={row.rowRef}
      transform={row.transform}
      transition={row.transition}
      dragging={row.dragging}
    >
      <PlaceHandle
        ref={row.handleRef}
        label={props.reorderLabel}
        attributes={row.attributes}
        listeners={row.listeners}
      />
      <PlaceText>
        <PlaceName>{props.name}</PlaceName>
        <PlaceCountry>{props.country}</PlaceCountry>
      </PlaceText>
      <VisitSelect
        label={props.visitLabel}
        value={props.day}
        onChange={(event) => props.onDay(props.id, event)}
      >
        {props.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </VisitSelect>
      <RemovePlaceButton
        ref={props.removeRef}
        label={props.removeLabel}
        onClick={() => props.onRemove(props.id)}
      />
    </PlaceRow>
  );
}

import type { RecordView } from '@oztix/roadie-core/records'

/** Writes to the views the app keeps. Return a promise to hold the control busy, and reject to say it failed. */
export type RecordsViewHandler = (view: RecordView) => void | Promise<unknown>

/** What the app does with a saved view. Leave out what the open view doesn't allow. */
export type RecordsViewHandlers = {
  /** Saves the changes over the `baseline`: gets the view with the baseline's id and name. Leave it out for a view people can't change, such as a preset. */
  onSave?: RecordsViewHandler
  /** Saves the view as a new one: gets it with the name given and no id, for the app to assign. */
  onSaveAs?: RecordsViewHandler
  /** Gets the `baseline` with its new name, leaving any changes unsaved. */
  onRename?: RecordsViewHandler
  /** Copies the `baseline`: gets it with the name given and no id, for the app to assign, leaving any changes unsaved. */
  onDuplicate?: RecordsViewHandler
  /** Makes the `baseline` the view the screen opens with. Leave it out while it already is. */
  onSetDefault?: RecordsViewHandler
  /** Gets the `baseline` once people confirm. Open another view once it resolves. */
  onDelete?: RecordsViewHandler
}

/** A view with no name of its own still needs one to read. */
export const viewName = (view: RecordView) => view.name ?? 'Untitled view'

/** A view under a new name with no id, for the app to assign one. */
export function asNewView(view: RecordView, name: string): RecordView {
  const copy: RecordView = { ...view, name }
  delete copy.id
  return copy
}

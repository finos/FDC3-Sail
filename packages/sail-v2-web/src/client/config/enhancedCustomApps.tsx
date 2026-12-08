import { useRef, useState } from "react"
import type { ChangeEvent, DragEvent, KeyboardEvent } from "react"
import Combobox from "react-widgets/Combobox"
import Multiselect from "react-widgets/Multiselect"
import "react-widgets/styles.css"
import { getClientState, getServerState } from "../../common"
import { CONTEXT_TYPES } from "./contextTypes"
import {
  DEFAULT_APP_ICON,
  DEFAULT_APP_SCREENSHOT,
  checkDuplicateId,
  collectKnownContextTypes,
  collectKnownIntentNames,
  convertEnhancedToDirectoryApps,
  convertFromDirectoryApps,
  newEnhancedApp,
  validateEditableApp,
  type AppType,
  type EditableIntent,
  type EnhancedEditableState,
} from "./customAppModel"
import styles from "./enhanced-styles.module.css"
import { uploadImageFile } from "./fileUploadService"
import { intentTypes } from "./intentTypes"
import { InlineButton } from "./shared"
import { hasValidationErrors, validateImageUrl } from "./validation"

const ValidationError = ({ error }: { error?: string }) => {
  if (!error) return null
  return (
    <div className={styles.validationError} role="alert">
      {error}
    </div>
  )
}

const ImageUpload = ({
  label,
  currentSrc,
  fallbackSrc,
  onUpload,
}: {
  label: string
  currentSrc: string
  fallbackSrc: string
  onUpload: (src: string, mimeType?: string) => void
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploadError, setUploadError] = useState<string | undefined>(undefined)
  const [isDragging, setIsDragging] = useState(false)

  const processFile = async (file: File) => {
    setUploadError(undefined)
    const result = await uploadImageFile(file)
    if (result.success && result.url) {
      onUpload(result.url, result.type)
    } else {
      setUploadError(result.error ?? "Failed to upload image")
    }
  }

  const handleFileSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (file) {
      await processFile(file)
    }
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    const file = event.dataTransfer.files?.[0]
    if (file) {
      await processFile(file)
    }
  }

  const handleUrlChange = (value: string) => {
    const check = validateImageUrl(value)
    setUploadError(check.isValid ? undefined : check.error)
    onUpload(value)
  }

  const safePreviewSrc = validateImageUrl(currentSrc).isValid ? currentSrc : fallbackSrc

  return (
    <div className={styles.imageUpload}>
      <label className={styles.fieldLabel}>{label}:</label>
      <div
        className={`${styles.imageUploadContainer} ${isDragging ? styles.dropZoneActive : ""}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <img
          src={safePreviewSrc}
          alt={label}
          className={styles.imagePreview}
          onError={e => {
            ;(e.target as HTMLImageElement).src = fallbackSrc
          }}
        />
        <div className={styles.imageUploadControls}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            aria-label={`Upload ${label}`}
            onChange={handleFileSelect}
            className={styles.hiddenFileInput}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={styles.uploadButton}
          >
            Upload Image
          </button>
          <input
            type="text"
            value={currentSrc}
            onChange={e => handleUrlChange(e.target.value)}
            placeholder="Or enter image URL (or drag & drop file)"
            className={styles.urlInput}
          />
          <ValidationError error={uploadError} />
        </div>
      </div>
    </div>
  )
}

const TagEditor = ({ tags, onUpdate }: { tags: string[]; onUpdate: (tags: string[]) => void }) => {
  const [newTag, setNewTag] = useState("")

  const addTag = () => {
    const trimmed = newTag.trim()
    if (trimmed && !tags.includes(trimmed)) {
      onUpdate([...tags, trimmed])
      setNewTag("")
    }
  }

  const removeTag = (tagToRemove: string) => {
    onUpdate(tags.filter(tag => tag !== tagToRemove))
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault()
      addTag()
    }
  }

  return (
    <div className={styles.tagEditor}>
      <label className={styles.fieldLabel}>Categories/Tags:</label>
      <div className={styles.tagList}>
        {tags.map(tag => (
          <span key={tag} className={styles.tag}>
            {tag}
            <button
              type="button"
              aria-label={`Remove ${tag}`}
              onClick={() => removeTag(tag)}
              className={styles.tagRemove}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className={styles.tagInput}>
        <input
          type="text"
          value={newTag}
          onChange={e => setNewTag(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Add category/tag"
          className={styles.input}
        />
        <button type="button" onClick={addTag} className={styles.addTagButton}>
          Add
        </button>
      </div>
    </div>
  )
}

const IntentPicker = ({ name, update }: { name: string; update: (x: string) => void }) => {
  const intents = collectKnownIntentNames(
    getClientState().getKnownApps(),
    intentTypes.map(i => i.title),
  )

  return (
    <div className={styles.picker}>
      <Combobox hideEmptyPopup data={intents} value={name} onChange={update} />
    </div>
  )
}

const ContextPicker = ({
  contextTypes,
  update,
}: {
  contextTypes: string[]
  update: (x: string[]) => void
}) => {
  const contexts = collectKnownContextTypes(getClientState().getKnownApps(), CONTEXT_TYPES)

  return (
    <div className={styles.contexts}>
      <Multiselect
        value={contextTypes}
        data={contexts}
        allowCreate="onFilter"
        onChange={update}
        onCreate={n => {
          update([...contextTypes, n])
        }}
      />
    </div>
  )
}

const IntentItem = ({
  ei,
  update,
}: {
  ei: EditableIntent
  update: (ei: EditableIntent | null) => void
}) => {
  return (
    <div className={styles.intentItem}>
      <IntentPicker
        name={ei.name}
        update={x => {
          update({ ...ei, name: x })
        }}
      />

      <ContextPicker
        contextTypes={ei.contexts}
        update={x => {
          update({ ...ei, contexts: x })
        }}
      />

      <div className={styles.rowicon}>
        <InlineButton
          onClick={() => update(null)}
          text="Remove This Intent"
          url="/icons/control/bin.svg"
          className={styles.miniButton}
        />
      </div>
    </div>
  )
}

const InteropList = ({
  app,
  update,
}: {
  app: EnhancedEditableState
  update: (d: EnhancedEditableState) => void
}) => {
  return (
    <div className={styles.interop}>
      <div className={styles.fieldLabel}>Intents I Listen To:</div>
      {app.intents.map((e, i) => (
        <IntentItem
          key={`${e.name}-${i}`}
          ei={e}
          update={ei => {
            if (ei) {
              const newIntents = [...app.intents]
              newIntents[i] = ei
              update({ ...app, intents: newIntents })
            } else {
              const newIntents = [...app.intents]
              newIntents.splice(i, 1)
              update({ ...app, intents: newIntents })
            }
          }}
        />
      ))}

      <div
        className={styles.addIntent}
        onClick={() => {
          update({
            ...app,
            intents: [
              ...app.intents,
              {
                name: intentTypes[0]?.title || "ViewChart",
                contexts: [CONTEXT_TYPES[0] || "fdc3.instrument"],
              },
            ],
          })
        }}
      >
        <p>Click to Add A New Intent</p>
      </div>
    </div>
  )
}

const EnhancedCustomAppItem = ({
  app,
  update,
  isDuplicate,
}: {
  app: EnhancedEditableState
  update: (app: EnhancedEditableState | null) => void
  isDuplicate: boolean
}) => {
  const validatedApp = validateEditableApp(app)
  const hasErrors = hasValidationErrors(validatedApp.errors) || isDuplicate

  return (
    <div className={`${styles.item} ${hasErrors ? styles.itemWithErrors : ""}`}>
      <div className={styles.appHeader}>
        <h3 className={styles.appTitle}>
          {app.title || "New App"}
          {isDuplicate && <span className={styles.duplicateWarning}> (Duplicate ID)</span>}
        </h3>
        <InlineButton
          onClick={() => update(null)}
          text="Remove This App"
          url="/icons/control/bin.svg"
          className={styles.actionButton}
        />
      </div>

      <div className={styles.appForm}>
        <div className={styles.formSection}>
          <h4 className={styles.sectionTitle}>Basic Information</h4>

          <div className={styles.formRow}>
            <div className={styles.formField}>
              <label className={styles.fieldLabel}>App ID *:</label>
              <input
                type="text"
                value={app.id}
                onChange={e => update({ ...app, id: e.target.value })}
                className={`${styles.input} ${isDuplicate || validatedApp.errors.appId ? styles.inputError : ""}`}
                placeholder="unique-app-id"
              />
              {isDuplicate && <ValidationError error="App ID must be unique" />}
              <ValidationError error={validatedApp.errors.appId} />
            </div>

            <div className={styles.formField}>
              <label className={styles.fieldLabel}>Title *:</label>
              <input
                type="text"
                value={app.title}
                onChange={e => update({ ...app, title: e.target.value })}
                className={`${styles.input} ${validatedApp.errors.title ? styles.inputError : ""}`}
                placeholder="My Awesome App"
              />
              <ValidationError error={validatedApp.errors.title} />
            </div>
          </div>

          <div className={styles.formRow}>
            <div className={styles.formField}>
              <label className={styles.fieldLabel}>Publisher *:</label>
              <input
                type="text"
                value={app.publisher}
                onChange={e => update({ ...app, publisher: e.target.value })}
                className={`${styles.input} ${validatedApp.errors.publisher ? styles.inputError : ""}`}
                placeholder="Your Company Name"
              />
              <ValidationError error={validatedApp.errors.publisher} />
            </div>

            <div className={styles.formField}>
              <label className={styles.fieldLabel}>Version *:</label>
              <input
                type="text"
                value={app.version}
                onChange={e => update({ ...app, version: e.target.value })}
                className={`${styles.input} ${validatedApp.errors.version ? styles.inputError : ""}`}
                placeholder="1.0.0"
              />
              <ValidationError error={validatedApp.errors.version} />
            </div>
          </div>

          <div className={styles.formField}>
            <label className={styles.fieldLabel}>Description:</label>
            <textarea
              value={app.description}
              onChange={e => update({ ...app, description: e.target.value })}
              className={styles.textarea}
              placeholder="Describe what your app does..."
              rows={3}
            />
          </div>

          <TagEditor
            tags={app.categories}
            onUpdate={categories => update({ ...app, categories })}
          />
        </div>

        <div className={styles.formSection}>
          <h4 className={styles.sectionTitle}>Application Details</h4>

          <div className={styles.formRow}>
            <div className={styles.formField}>
              <label className={styles.fieldLabel}>Type:</label>
              <select
                value={app.type}
                onChange={e => update({ ...app, type: e.target.value as AppType })}
                className={styles.select}
              >
                <option value="web">Web Application</option>
                <option value="native">Native Application</option>
              </select>
            </div>

            <div className={styles.formField}>
              <label className={styles.fieldLabel}>{app.type === "web" ? "URL *:" : "URL:"}</label>
              <input
                type="url"
                value={app.url}
                disabled={app.type === "native"}
                onChange={e => update({ ...app, url: e.target.value })}
                className={`${styles.input} ${app.type === "native" ? styles.inputDisabled : ""} ${validatedApp.errors.url ? styles.inputError : ""}`}
                placeholder="https://your-app.com"
              />
              {app.type === "web" ? (
                <ValidationError error={validatedApp.errors.url} />
              ) : (
                <p className={styles.fieldHint}>Native apps do not use a launch URL in Sail.</p>
              )}
            </div>
          </div>
        </div>

        <div className={styles.formSection}>
          <h4 className={styles.sectionTitle}>Visual Assets</h4>

          <ImageUpload
            label="App Icon"
            currentSrc={app.icons[0]?.src || DEFAULT_APP_ICON}
            fallbackSrc={DEFAULT_APP_ICON}
            onUpload={(src, mimeType) =>
              update({
                ...app,
                icons: [
                  {
                    ...app.icons[0],
                    src,
                    ...(mimeType ? { type: mimeType } : {}),
                  },
                  ...app.icons.slice(1),
                ],
              })
            }
          />

          <ImageUpload
            label="Screenshot"
            currentSrc={app.screenshots[0]?.src || DEFAULT_APP_SCREENSHOT}
            fallbackSrc={DEFAULT_APP_SCREENSHOT}
            onUpload={(src, mimeType) =>
              update({
                ...app,
                screenshots: [
                  {
                    ...app.screenshots[0],
                    src,
                    label: app.screenshots[0]?.label || "App Screenshot",
                    ...(mimeType ? { type: mimeType } : {}),
                  },
                  ...app.screenshots.slice(1),
                ],
              })
            }
          />
        </div>

        <div className={styles.formSection}>
          <h4 className={styles.sectionTitle}>FDC3 Intents</h4>
          <InteropList app={app} update={update} />
        </div>
      </div>
    </div>
  )
}

export const EnhancedCustomAppList = () => {
  const [apps, setApps] = useState<EnhancedEditableState[]>(() =>
    convertFromDirectoryApps(getClientState().getCustomApps()),
  )
  const [saveError, setSaveError] = useState<string | null>(null)

  async function updateApps(newApps: EnhancedEditableState[]): Promise<void> {
    const validatedApps = newApps.map(validateEditableApp)
    setApps(validatedApps)
    setSaveError(null)

    try {
      await getClientState().setCustomApps(convertEnhancedToDirectoryApps(validatedApps))
      try {
        const known = await getServerState().getApplications()
        await getClientState().setKnownApps(known)
      } catch {
        // Known-apps refresh can wait if the server connection isn't active yet.
      }
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? `Failed to save custom apps: ${error.message}`
          : "Failed to save custom apps. Storage quota may be exceeded.",
      )
    }
  }

  return (
    <div className={styles.list}>
      <div className={styles.listHeader}>
        <h2>Custom Applications</h2>
        <p>
          Create and manage your custom FDC3 applications with proper icons, screenshots, and
          metadata.
        </p>
      </div>

      {saveError && (
        <div className={styles.saveErrorBanner} role="alert">
          {saveError}
        </div>
      )}

      {apps.map(app => (
        <EnhancedCustomAppItem
          key={app.rowId}
          app={app}
          isDuplicate={checkDuplicateId(app.id, apps)}
          update={updatedApp => {
            const idx = apps.findIndex(a => a.rowId === app.rowId)
            if (idx < 0) return
            const newApps = [...apps]
            if (updatedApp) {
              newApps[idx] = updatedApp
            } else {
              newApps.splice(idx, 1)
            }
            void updateApps(newApps)
          }}
        />
      ))}

      <div className={styles.add} onClick={() => void updateApps([...apps, newEnhancedApp()])}>
        <p>Click to Add A New Custom App</p>
      </div>
    </div>
  )
}

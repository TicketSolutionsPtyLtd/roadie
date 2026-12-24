'use client'

import { useEffect, useEffectEvent, useState } from 'react'

import { CloudArrowUpIcon, ProhibitIcon } from '@phosphor-icons/react/ssr'
import { createPortal } from 'react-dom'

import { cn } from '@oztix/roadie-core/utils'

import { isDev } from '../../utils/isDev'
import { IconTile } from '../IconTile'
import { filePageTarget } from '../Sortable/dnd/file'
import { useFileUploadContext } from './FileUploadContext'
import { matchesAccept } from './checkFile'

// The fields that own the page's drops, so a second one can be warned about.
let owners = 0

/** The label's own text, without its required or optional mark. */
function textOf(labelId: string | undefined) {
  const node = labelId
    ? document.getElementById(labelId)?.cloneNode(true)
    : undefined
  if (node instanceof Element)
    for (const mark of node.querySelectorAll('[data-slot$=-indicator]'))
      mark.remove()
  return node?.textContent?.trim()
}

/**
 * Takes files dropped anywhere on the page for `FileUpload.Root`'s
 * `pageDrop`, and covers the window with what a drop would do.
 */
export function FileUploadPageDrop({ accept }: { accept?: string }) {
  const { files, take, disabled, labelId, maxFiles } =
    useFileUploadContext('FileUpload.Root')
  const [drag, setDrag] = useState<{ types: string[]; label?: string } | null>(
    null
  )
  // Read here, not in render, where the compiler would keep the first text.
  const onDragChange = useEffectEvent((types: string[] | null) =>
    setDrag(types && { types, label: textOf(labelId) })
  )
  const onDrop = useEffectEvent((files: File[]) => take(files))
  useEffect(() => {
    if (disabled) return
    owners += 1
    if (owners > 1 && isDev())
      console.warn('Roadie: only one FileUpload on a page can have pageDrop.')
    const cleanup = filePageTarget({ onDragChange, onDrop })
    return () => {
      owners -= 1
      cleanup()
      setDrag(null)
    }
  }, [disabled])

  if (!drag) return null
  const { types, label } = drag
  // One file replaces the one there; more fill the room left.
  const room = maxFiles > 1 ? maxFiles - files.length : 1
  const count = Math.min(types.length, room)
  // Only a MIME type can be judged mid-drag: a name, and so an extension,
  // is hidden until the drop.
  const wrongType =
    accept !== undefined &&
    !/(^|,)\s*\./.test(accept) &&
    types.length > 0 &&
    types.every((type) => type && !matchesAccept({ name: '', type }, accept))
  const wrong = wrongType || room < 1
  return createPortal(
    <div
      aria-hidden
      data-slot='file-upload-page-drop'
      data-wrong={wrong || undefined}
      className='pointer-events-none fixed inset-0 z-toast grid animate-fade-in p-6'
    >
      <div
        className={cn(
          'grid animate-scale-in content-center justify-items-center gap-3 rounded-7xl border-2 border-dashed emphasis-subtle is-translucent border-strong p-6 text-center',
          wrong ? 'intent-danger' : 'intent-accent'
        )}
      >
        <IconTile size='3xl' emphasis='strong'>
          {wrong ? (
            <ProhibitIcon weight='bold' />
          ) : (
            <CloudArrowUpIcon weight='bold' />
          )}
        </IconTile>
        <p className='text-display-ui-4 text-strong'>
          {wrongType
            ? `${label || 'This field'} doesn't take ${types.length > 1 ? 'these file types' : 'this file type'}`
            : wrong
              ? `${label || 'This field'} is full`
              : `Drop to add ${count > 1 ? `${count} files` : 'a file'} to ${label || 'this field'}`}
        </p>
      </div>
    </div>,
    document.body
  )
}

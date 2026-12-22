'use client'

import { type ReactNode, use } from 'react'

import { SlidersHorizontalIcon } from '@phosphor-icons/react'
import { NodeViewWrapper, useEditorState } from '@tiptap/react'

import { Badge } from '@oztix/roadie-components/badge'
import { Button } from '@oztix/roadie-components/button'
import { EmptyState } from '@oztix/roadie-components/empty-state'
import { Skeleton } from '@oztix/roadie-components/skeleton'

import type { EditorBlock, EditorNodeViewProps } from '../extensions'
import { EditorBlockLabel } from './EditorBlockLabel'
import { EditorContext } from './EditorContext'
import { frozenAt } from './emailLocks'

type EditorBlockFrameProps = {
  block: EditorBlock
  view: EditorNodeViewProps
  children: ReactNode
}

/**
 * An app block's view in the editor, with its label above it, and in place
 * of it a placeholder or a prompt while its `content` calls for one.
 */
export function EditorBlockFrame({
  block,
  view,
  children
}: EditorBlockFrameProps) {
  const context = use(EditorContext)
  const { attrs } = view.node
  const status = block.status?.(attrs)
  const content = block.content?.(attrs)
  // A read-only editor or a frozen section opens no settings, so neither
  // offers any.
  const editable = useEditorState({
    editor: view.editor,
    selector: ({ editor }) => {
      const at = view.getPos()
      return (
        editor.isEditable &&
        (at === undefined || !frozenAt(editor.state.doc, at))
      )
    }
  })
  const openSettings =
    editable && block.settings?.length
      ? () => {
          const at = view.getPos()
          if (at !== undefined) context?.editSettingsAt(at)
        }
      : undefined
  return (
    <>
      {content?.type === 'dynamic' ? (
        <NodeViewWrapper
          data-slot='editor-block-dynamic'
          role='group'
          aria-label={block.label}
          className='grid gap-3 rounded-xl emphasis-subtler p-4'
        >
          <div className='grid gap-2'>
            <Skeleton shape='block' />
            <Skeleton />
            <Skeleton className='w-2/3' />
          </div>
          <p className='text-sm text-subtle'>{content.label}</p>
        </NodeViewWrapper>
      ) : content?.type === 'empty' ? (
        <NodeViewWrapper
          data-slot='editor-block-empty'
          role='group'
          aria-label={block.label}
          className='grid rounded-xl emphasis-subtler'
        >
          <EmptyState size='sm'>
            <EmptyState.Title render={<p />}>{content.label}</EmptyState.Title>
            {content.description ? (
              <EmptyState.Description>
                {content.description}
              </EmptyState.Description>
            ) : null}
            {openSettings ? (
              <EmptyState.Actions>
                <Button size='sm' onClick={openSettings}>
                  <SlidersHorizontalIcon
                    weight='bold'
                    className='size-4'
                    aria-hidden
                  />
                  Open settings
                </Button>
              </EmptyState.Actions>
            ) : null}
          </EmptyState>
        </NodeViewWrapper>
      ) : (
        children
      )}
      {/* After the view, which Tiptap needs first, and above it, clear of
          its ring and of what it draws. */}
      <div
        data-slot='editor-block-label'
        contentEditable={false}
        className='absolute end-0 -top-1 z-1 -translate-y-full'
      >
        <EditorBlockLabel
          label={block.label}
          onSettings={openSettings}
          badge={
            status ? (
              <Badge intent='info' emphasis='subtle' size='sm'>
                {status}
              </Badge>
            ) : undefined
          }
        />
      </div>
    </>
  )
}

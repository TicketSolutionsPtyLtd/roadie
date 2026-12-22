import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { BlocksProvider } from '../Provider'
import { BlockRoot } from './BlockRoot'

function Block({ position }: { position?: number }) {
  return (
    <BlockRoot
      block='hero'
      preset='page-hero'
      position={position}
      aria-label='Hero'
    >
      <a href='/contact/sales'>Talk to us</a>
      <button type='button' aria-label='Play video'>
        ▶
      </button>
      <p>Not a control</p>
    </BlockRoot>
  )
}

describe('BlockRoot', () => {
  it('renders a section named by its data attributes', () => {
    render(<Block position={2} />)

    const section = screen.getByRole('region', { name: 'Hero' })
    expect(section).toHaveAttribute('data-block', 'hero')
    expect(section).toHaveAttribute('data-preset', 'page-hero')
    expect(section).toHaveAttribute('data-position', '2')
  })

  it('reports a click on a link with its label and href', async () => {
    const onBlockEvent = vi.fn()
    render(
      <BlocksProvider onBlockEvent={onBlockEvent}>
        <Block position={1} />
      </BlocksProvider>
    )

    await userEvent.click(screen.getByRole('link', { name: 'Talk to us' }))

    expect(onBlockEvent).toHaveBeenCalledWith({
      action: 'click',
      block: 'hero',
      preset: 'page-hero',
      position: 1,
      label: 'Talk to us',
      href: '/contact/sales'
    })
  })

  it('reports a click on a button by its accessible name, with no href', async () => {
    const onBlockEvent = vi.fn()
    render(
      <BlocksProvider onBlockEvent={onBlockEvent}>
        <Block />
      </BlocksProvider>
    )

    await userEvent.click(screen.getByRole('button', { name: 'Play video' }))

    expect(onBlockEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'click', label: 'Play video' })
    )
    expect(onBlockEvent.mock.calls[0]![0]).not.toHaveProperty('href')
  })

  it('falls back to the text when a control has an empty aria-label', async () => {
    const onBlockEvent = vi.fn()
    render(
      <BlocksProvider onBlockEvent={onBlockEvent}>
        <BlockRoot block='hero' preset='page-hero'>
          <a href='/about' aria-label=''>
            About us
          </a>
        </BlockRoot>
      </BlocksProvider>
    )

    await userEvent.click(screen.getByText('About us'))

    expect(onBlockEvent).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'About us' })
    )
  })

  it("reports the block's id, so two blocks of one kind can be told apart", async () => {
    const onBlockEvent = vi.fn()
    render(
      <BlocksProvider onBlockEvent={onBlockEvent}>
        <BlockRoot block='cards' preset='features' id='why-oztix'>
          <a href='/about'>About us</a>
        </BlockRoot>
      </BlocksProvider>
    )

    await userEvent.click(screen.getByRole('link', { name: 'About us' }))

    expect(onBlockEvent).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'why-oztix' })
    )
  })

  it('keeps the outer tracking when an inner provider only draws images', async () => {
    const onBlockEvent = vi.fn()
    render(
      <BlocksProvider onBlockEvent={onBlockEvent}>
        <BlocksProvider renderImage={() => null}>
          <Block />
        </BlocksProvider>
      </BlocksProvider>
    )

    await userEvent.click(screen.getByRole('link', { name: 'Talk to us' }))

    expect(onBlockEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'click' })
    )
  })

  it('reports a middle click on a link, which opens it in a new tab', async () => {
    const onBlockEvent = vi.fn()
    render(
      <BlocksProvider onBlockEvent={onBlockEvent}>
        <Block />
      </BlocksProvider>
    )
    const link = screen.getByRole('link', { name: 'Talk to us' })

    await userEvent.pointer({ keys: '[MouseRight]', target: link })
    await userEvent.pointer({
      keys: '[MouseMiddle]',
      target: screen.getByRole('button', { name: 'Play video' })
    })
    expect(onBlockEvent).not.toHaveBeenCalled()

    await userEvent.pointer({ keys: '[MouseMiddle]', target: link })
    expect(onBlockEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ action: 'click', label: 'Talk to us' })
    )
  })

  it('ignores clicks that land on nothing interactive', async () => {
    const onBlockEvent = vi.fn()
    render(
      <BlocksProvider onBlockEvent={onBlockEvent}>
        <Block />
      </BlocksProvider>
    )

    await userEvent.click(screen.getByText('Not a control'))

    expect(onBlockEvent).not.toHaveBeenCalled()
  })

  it('renders and takes clicks without a provider', async () => {
    render(<Block />)

    await userEvent.click(screen.getByRole('link', { name: 'Talk to us' }))

    expect(screen.getByRole('region', { name: 'Hero' })).toBeInTheDocument()
  })
})

import type { CSSProperties, ReactElement } from 'react'

import { cleanup, render, screen } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { STILL, useStylesheet } from '@oztix/roadie-browser-testing/stylesheet'

import roadieCss from '../../vitest.browser.css?inline'
import { Checkbox } from '../components/Checkbox'
import { Field } from '../components/Field'
import { NumberField } from '../components/NumberField'
import { RadioGroup } from '../components/RadioGroup'
import { Slider } from '../components/Slider'
import { Steps } from '../components/Steps'
import { Switch } from '../components/Switch'
import { focusAfterKey } from './testUtils'

const OVERLAY =
  '.overlay::after { content: ""; position: absolute; inset: 0; pointer-events: none }'

let removeStylesheets = () => {}
beforeAll(() => {
  const removers = [roadieCss, STILL, OVERLAY].map(useStylesheet)
  removeStylesheets = () => removers.forEach((remove) => remove())
})
afterAll(() => removeStylesheets())
afterEach(() => {
  cleanup()
  document.documentElement.classList.remove('dark')
})

/** The ring's mix where the element sits, as the browser serialises it: step 9 at 30%, or step 11 at 50% in dark mode. */
function ringMix(scale: string, beside: Element) {
  const dark = document.documentElement.classList.contains('dark')
  const probe = document.createElement('span')
  probe.style.color = `var(--color-${scale}-${dark ? 11 : 9})`
  beside.parentElement!.append(probe)
  const { color } = getComputedStyle(probe)
  probe.remove()
  return color.replace(/\)$/, dark ? ' / 0.5)' : ' / 0.3)')
}

/** A ring token as an outline colour, resolved where the element sits. */
function token(name: string, beside: Element) {
  const probe = document.createElement('span')
  probe.style.outlineColor = `var(${name})`
  beside.parentElement!.append(probe)
  const color = getComputedStyle(probe).outlineColor
  probe.remove()
  return color
}

const slot = (name: string) =>
  document.querySelector<HTMLElement>(`[data-slot="${name}"]`)!

const step = (
  <Steps key='steps' count={1}>
    <Steps.List>
      <Steps.Item index={0}>
        <Steps.Trigger>
          <Steps.Indicator>1</Steps.Indicator>
          Tickets
        </Steps.Trigger>
      </Steps.Item>
    </Steps.List>
  </Steps>
)

// Each control sets its ring colour at rest and widens it on focus, so the
// colour reads without focus, which Firefox doesn't always give a test frame.
const CONTROLS: [
  string,
  'accent' | 'danger',
  ReactElement,
  () => HTMLElement
][] = [
  [
    'field',
    'accent',
    <Field key='field'>
      <Field.Label>Email</Field.Label>
      <Field.Input />
    </Field>,
    () => screen.getByRole('textbox')
  ],
  [
    'invalid field',
    'danger',
    <Field key='invalid' invalid>
      <Field.Label>Email</Field.Label>
      <Field.Input />
    </Field>,
    () => screen.getByRole('textbox')
  ],
  [
    'field group',
    'accent',
    <NumberField key='group' aria-label='Tickets' defaultValue={2} />,
    () => slot('number-field-group')
  ],
  [
    'checkbox',
    'accent',
    <Checkbox key='checkbox' label='Presale alerts' />,
    () => screen.getByRole('checkbox')
  ],
  [
    'invalid checkbox',
    'danger',
    <Checkbox key='checkbox' invalid label='Presale alerts' />,
    () => screen.getByRole('checkbox')
  ],
  [
    'radio',
    'accent',
    <RadioGroup key='radio' defaultValue='floor'>
      <RadioGroup.Item value='floor' label='Floor' />
    </RadioGroup>,
    () => screen.getByRole('radio')
  ],
  [
    'invalid radio',
    'danger',
    <RadioGroup key='radio' invalid defaultValue='floor'>
      <RadioGroup.Item value='floor' label='Floor' />
    </RadioGroup>,
    () => screen.getByRole('radio')
  ],
  [
    'switch',
    'accent',
    <Switch key='switch' aria-label='Presale alerts' />,
    () => screen.getByRole('switch')
  ],
  [
    'invalid switch',
    'danger',
    <Switch key='switch' invalid aria-label='Presale alerts' />,
    () => screen.getByRole('switch')
  ],
  [
    'slider',
    'accent',
    <Slider key='slider' aria-label='Price' defaultValue={40} />,
    () => slot('slider-thumb')
  ],
  [
    'invalid slider',
    'danger',
    <Slider key='slider' invalid aria-label='Price' defaultValue={40} />,
    () => slot('slider-thumb')
  ],
  ['step indicator', 'accent', step, () => slot('steps-indicator')]
]

type Focused = {
  /** The element to focus. */
  focus: () => HTMLElement
  /** The element, or pseudo-element, that draws the ring. */
  ring?: (focused: HTMLElement) => [Element, string?]
  offset?: string
}

// Keyboard focus on each utility and control, with the ring it draws.
const FOCUSED: [string, 'accent' | 'danger', ReactElement, Focused][] = [
  [
    'plain button',
    'accent',
    <button key='plain' type='button'>
      Buy tickets
    </button>,
    { focus: () => screen.getByRole('button') }
  ],
  ...(
    [
      ['is-focusable', ''],
      ['invalid is-focusable', 'invalid'],
      ['is-interactive', 'interactive'],
      ['invalid is-interactive', 'interactive invalid']
    ] as const
  ).map(
    ([name, kind]): [string, 'accent' | 'danger', ReactElement, Focused] => [
      name,
      kind.includes('invalid') ? 'danger' : 'accent',
      <div
        key={name}
        role='region'
        aria-label='Program'
        tabIndex={0}
        data-invalid={kind.includes('invalid') || undefined}
        className={
          kind.includes('interactive')
            ? 'is-interactive emphasis-strong'
            : 'is-focusable'
        }
      >
        Program
      </div>,
      { focus: () => screen.getByRole('region') }
    ]
  ),
  ...[false, true].flatMap(
    (invalid): [string, 'accent' | 'danger', ReactElement, Focused][] => [
      [
        `${invalid ? 'invalid ' : ''}is-focusable-overlay`,
        invalid ? 'danger' : 'accent',
        <div key='overlay' className='relative p-4'>
          <a
            className='overlay is-focusable-overlay'
            href='#sunset-sessions'
            data-invalid={invalid || undefined}
          >
            Sunset Sessions
          </a>
        </div>,
        {
          focus: () => screen.getByRole('link'),
          ring: (link) => [link, '::after'],
          offset: '-4px'
        }
      ],
      [
        `${invalid ? 'invalid ' : ''}is-interactive-within surface`,
        invalid ? 'danger' : 'accent',
        <div
          key='within'
          className='is-interactive-within grid p-4'
          data-invalid={invalid || undefined}
        >
          <a data-interactive-target href='#gates'>
            Gates
          </a>
        </div>,
        {
          focus: () => screen.getByRole('link'),
          ring: (link) => [link.parentElement!]
        }
      ]
    ]
  ),
  ...(
    [
      ['checkbox', 'accent', <Checkbox key='c' label='Presale alerts' />],
      [
        'invalid checkbox',
        'danger',
        <Checkbox key='c' invalid label='Presale alerts' />
      ],
      ['switch', 'accent', <Switch key='s' aria-label='Presale alerts' />],
      [
        'invalid switch',
        'danger',
        <Switch key='s' invalid aria-label='Presale alerts' />
      ],
      [
        'radio',
        'accent',
        <RadioGroup key='r' defaultValue='floor'>
          <RadioGroup.Item value='floor' label='Floor' />
        </RadioGroup>
      ]
    ] as const
  ).map(
    ([name, scale, control]): [
      string,
      'accent' | 'danger',
      ReactElement,
      Focused
    ] => [
      name,
      scale,
      control,
      {
        focus: () =>
          screen.getByRole(name.replace('invalid ', '') as 'checkbox')
      }
    ]
  ),
  ...(
    [
      ['slider', 'accent', false],
      ['invalid slider', 'danger', true]
    ] as const
  ).map(
    ([name, scale, invalid]): [
      string,
      'accent' | 'danger',
      ReactElement,
      Focused
    ] => [
      name,
      scale,
      <Slider
        key='slider'
        invalid={invalid}
        aria-label='Price'
        defaultValue={40}
      />,
      {
        focus: () => screen.getByRole('slider'),
        ring: () => [slot('slider-thumb')]
      }
    ]
  ),
  // A card row rings the whole row while its control has keyboard focus.
  ...(
    [
      [
        'checkbox card',
        'accent',
        <Checkbox key='c' emphasis='normal' label='Presale alerts' />,
        'checkbox'
      ],
      [
        'invalid checkbox card',
        'danger',
        <Checkbox key='c' emphasis='normal' invalid label='Presale alerts' />,
        'checkbox'
      ],
      [
        'radio card',
        'accent',
        <RadioGroup key='r' emphasis='normal' defaultValue='floor'>
          <RadioGroup.Item value='floor' label='Floor' />
        </RadioGroup>,
        'radio'
      ],
      [
        'invalid radio card',
        'danger',
        <RadioGroup key='r' emphasis='normal' invalid defaultValue='floor'>
          <RadioGroup.Item value='floor' label='Floor' />
        </RadioGroup>,
        'radio'
      ]
    ] as const
  ).map(
    ([name, scale, card, role]): [
      string,
      'accent' | 'danger',
      ReactElement,
      Focused
    ] => [
      name,
      scale,
      card,
      {
        focus: () => screen.getByRole(role),
        ring: (control) => [control.closest('label')!]
      }
    ]
  ),
  [
    'buttons-only stepper',
    'accent',
    <NumberField
      key='stepper'
      aria-label='Tickets'
      defaultValue={2}
      emphasis='subtler'
      editable={false}
    />,
    {
      focus: () => screen.getByRole('textbox'),
      ring: () => [slot('number-field-group')]
    }
  ]
]

const RING_TOKEN = {
  accent: '--focus-ring-color',
  danger: '--focus-ring-color-danger'
}

describe.each([
  ['light', false],
  ['dark', true]
])('focus ring colour in %s mode', (_mode, dark) => {
  // Before, the base ring and the interaction utilities took the intent's
  // step 9. Brand matches accent at the default accent hue, so a scope with
  // another hue tells them apart.
  describe.each([
    ['no intent', (ui: ReactElement) => ui],
    [
      'a brand intent',
      (ui: ReactElement) => <div className='intent-brand'>{ui}</div>
    ],
    [
      'a secondary brand intent',
      (ui: ReactElement) => <div className='intent-brand-secondary'>{ui}</div>
    ],
    [
      'a brand intent under another accent',
      (ui: ReactElement) => (
        <div
          data-accent-scope
          style={{ '--accent-hue': '150' } as CSSProperties}
        >
          <div className='intent-brand'>{ui}</div>
        </div>
      )
    ]
  ])('inside %s', (_context, wrap) => {
    const inContext = (ui: ReactElement) => render(wrap(ui))

    it.each(CONTROLS)(
      'colours the %s’s ring %s from the ring’s step and opacity',
      (_name, scale, control, target) => {
        document.documentElement.classList.toggle('dark', dark)
        inContext(control)

        const color = getComputedStyle(target()).outlineColor
        expect(color).toBe(ringMix(scale, target()))
        expect(color).toBe(token(RING_TOKEN[scale], target()))
      }
    )

    it.each(FOCUSED)(
      'rings the focused %s %s at the ring width',
      async (_name, scale, ui, { focus, ring, offset = '0px' }) => {
        document.documentElement.classList.toggle('dark', dark)
        inContext(ui)

        const focused = await focusAfterKey(focus())
        const [element, pseudo] = ring?.(focused) ?? [focused]
        const style = getComputedStyle(element, pseudo)

        expect({
          style: style.outlineStyle,
          width: style.outlineWidth,
          offset: style.outlineOffset,
          color: style.outlineColor
        }).toEqual({
          style: 'solid',
          width: '4px',
          offset,
          color: ringMix(scale, element)
        })
        expect(style.outlineColor).toBe(token(RING_TOKEN[scale], element))
      }
    )
  })
})

describe('card rows', () => {
  it.each([
    ['checkbox', <Checkbox key='c' emphasis='normal' label='Presale alerts' />],
    [
      'radio',
      <RadioGroup key='r' emphasis='normal' defaultValue='floor'>
        <RadioGroup.Item value='floor' label='Floor' />
      </RadioGroup>
    ]
  ] as const)(
    'rings a %s card’s row, not its control as well',
    async (role, card) => {
      render(card)

      const control = await focusAfterKey(screen.getByRole(role))

      expect(getComputedStyle(control.closest('label')!).outlineWidth).toBe(
        '4px'
      )
      expect(getComputedStyle(control).outlineWidth).toBe('0px')
    }
  )
})

describe('Steps', () => {
  it('rings an indicator while its trigger is hovered, not before', async () => {
    render(step)
    const indicator = slot('steps-indicator')
    expect(getComputedStyle(indicator).outlineWidth).toBe('0px')

    await userEvent.hover(screen.getByText('Tickets'))

    expect(getComputedStyle(indicator).outlineWidth).toBe('4px')
  })
})

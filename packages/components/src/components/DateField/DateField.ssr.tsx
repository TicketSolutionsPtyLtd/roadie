import { DateField } from '.'
import { Field } from '../Field'

export const EmptyAndFilled = () => (
  <div className='grid w-64 gap-4'>
    <Field>
      <Field.Label>On sale</Field.Label>
      <DateField />
    </Field>
    <Field>
      <Field.Label>Show date</Field.Label>
      <DateField defaultValue='2026-11-27' />
    </Field>
  </div>
)

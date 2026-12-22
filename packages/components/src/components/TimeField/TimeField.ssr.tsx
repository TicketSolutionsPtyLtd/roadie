import { TimeField } from '.'
import { Field } from '../Field'

export const EmptyAndFilled = () => (
  <div className='grid w-64 gap-4'>
    <Field>
      <Field.Label>Doors</Field.Label>
      <TimeField />
    </Field>
    <Field>
      <Field.Label>Show starts</Field.Label>
      <TimeField defaultValue='19:30' />
    </Field>
  </div>
)

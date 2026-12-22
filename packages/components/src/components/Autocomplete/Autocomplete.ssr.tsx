import { Autocomplete } from '.'
import { Field } from '../Field'

const cities = ['Brisbane', 'Sydney', 'Melbourne']

export const WithValue = () => (
  <Field className='w-64'>
    <Field.Label>City</Field.Label>
    <Autocomplete items={cities} defaultValue='Brisbane'>
      <Autocomplete.InputGroup>
        <Autocomplete.Input placeholder='Type a city' />
        <Autocomplete.Clear />
        <Autocomplete.Trigger />
      </Autocomplete.InputGroup>
    </Autocomplete>
  </Field>
)

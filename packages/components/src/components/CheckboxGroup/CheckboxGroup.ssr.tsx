import { CheckboxGroup } from '.'

export const WithValue = () => (
  <CheckboxGroup defaultValue={['email']}>
    <CheckboxGroup.Label>Tell me by</CheckboxGroup.Label>
    <CheckboxGroup.Item value='email' label='Email' />
    <CheckboxGroup.Item value='phone' label='Phone' />
    <CheckboxGroup.HelperText>Pick any.</CheckboxGroup.HelperText>
  </CheckboxGroup>
)

import { RadioGroup } from '.'

export const WithValue = () => (
  <RadioGroup defaultValue='email'>
    <RadioGroup.Label>Contact method</RadioGroup.Label>
    <RadioGroup.Item value='email' label='Email' />
    <RadioGroup.Item value='phone' label='Phone' />
    <RadioGroup.HelperText>Pick one.</RadioGroup.HelperText>
  </RadioGroup>
)

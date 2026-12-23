import { Toggle } from '.'

export const OnAndOff = () => (
  <p className='flex gap-2'>
    <Toggle>Notify me</Toggle>
    <Toggle defaultPressed>Following</Toggle>
  </p>
)

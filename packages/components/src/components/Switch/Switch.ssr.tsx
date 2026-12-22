import { Switch } from '.'

export const OnAndOff = () => (
  <div className='grid gap-4'>
    <Switch label='Presale alerts' description='Early access.' />
    <Switch label='Event reminders' defaultChecked />
  </div>
)

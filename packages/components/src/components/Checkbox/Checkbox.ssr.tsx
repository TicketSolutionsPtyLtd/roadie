import { Checkbox } from '.'

export const EachState = () => (
  <div className='grid gap-4'>
    <Checkbox label='News about upcoming events' />
    <Checkbox label='Ticket insurance' description='A refund.' defaultChecked />
    <Checkbox label='Every venue' indeterminate />
  </div>
)

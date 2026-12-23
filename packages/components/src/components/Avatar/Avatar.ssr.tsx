import { Avatar } from '.'

const pixel =
  'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

// The image takes the initials' place, in the same box.
export const ImageAndInitials = () => (
  <p className='flex gap-2'>
    <Avatar name='Mia Tran' />
    <Avatar src={pixel} name='Mia Tran' />
  </p>
)

import { ImageCrop } from '.'

const photo = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"/>')}`

// The stage holds its shape while the photo's own size is still unknown.
export const Banner = () => (
  <ImageCrop src={photo} aspectRatio={2} label='Event image' />
)

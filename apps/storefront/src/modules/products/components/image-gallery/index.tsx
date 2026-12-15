import { HttpTypes } from "@medusajs/types"
import { Container } from "@modules/common/components/ui"
import Image from "next/image"

type ImageGalleryProps = {
  images: HttpTypes.StoreProductImage[]
}

const ImageGallery = ({ images }: ImageGalleryProps) => {
  return (
    <div className="relative flex w-full min-w-0 items-start">
      <div
        className="no-scrollbar flex w-full min-w-0 snap-x snap-mandatory flex-row gap-x-3 overflow-x-auto overscroll-x-contain small:mx-4 small:w-auto small:flex-1 small:snap-none small:flex-col small:gap-y-4 small:overflow-visible medium:mx-16"
        role="region"
        aria-label="Product images"
      >
        {images.map((image, index) => {
          return (
            <Container
              key={image.id}
              className="relative aspect-[29/34] w-[calc(100%_-_2rem)] shrink-0 snap-center overflow-hidden bg-ui-bg-subtle small:w-full small:snap-none"
              id={image.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${images.length}`}
            >
              {!!image.url && (
                <Image
                  src={image.url}
                  priority={index <= 2 ? true : false}
                  className="absolute inset-0 rounded-rounded"
                  alt={`Product image ${index + 1}`}
                  fill
                  sizes="(max-width: 1023px) calc(100vw - 2rem), 800px"
                  style={{
                    objectFit: "cover",
                  }}
                />
              )}
            </Container>
          )
        })}
      </div>
    </div>
  )
}

export default ImageGallery

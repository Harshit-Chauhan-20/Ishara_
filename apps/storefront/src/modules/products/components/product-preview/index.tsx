import { Text } from "@modules/common/components/ui"
import { getProductPrice } from "@lib/util/get-product-price"
import { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import Thumbnail from "../thumbnail"
import PreviewPrice from "./price"

export default async function ProductPreview({
  product,
  isFeatured,
  priority,
  showDescription,
  region: _region,
}: {
  product: HttpTypes.StoreProduct
  isFeatured?: boolean
  priority?: boolean
  showDescription?: boolean
  region: HttpTypes.StoreRegion
}) {
  // const pricedProduct = await listProducts({
  //   regionId: region.id,
  //   queryParams: { id: [product.id!] },
  // }).then(({ response }) => response.products[0])

  // if (!pricedProduct) {
  //   return null
  // }

  const { cheapestPrice } = getProductPrice({
    product,
  })

  return (
    <LocalizedClientLink href={`/products/${product.handle}`} className="group">
      <div data-testid="product-wrapper">
        <Thumbnail
          thumbnail={product.thumbnail}
          images={product.images}
          alt={product.title}
          size="full"
          isFeatured={isFeatured}
          priority={priority || isFeatured}
        />
        <div className="mt-4 flex flex-col gap-y-1">
          <div className="flex txt-compact-medium justify-between gap-x-2">
            <Text className="min-w-0 break-words text-ui-fg-subtle" data-testid="product-title">
              {product.title}
            </Text>
            <div className="flex shrink-0 items-center gap-x-2">
              {cheapestPrice && <PreviewPrice price={cheapestPrice} />}
            </div>
          </div>
          {product.metadata?.ishara_demo === true && (
            <Text className="text-small-regular text-ui-fg-muted">
              Demo listing
            </Text>
          )}
          {showDescription && product.description && (
            <Text className="text-small-regular text-ui-fg-muted line-clamp-2">
              {product.description}
            </Text>
          )}
        </div>
      </div>
    </LocalizedClientLink>
  )
}

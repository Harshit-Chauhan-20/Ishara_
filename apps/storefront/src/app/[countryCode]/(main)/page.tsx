import { Metadata } from "next"
import Image from "next/image"

import Hero from "@modules/home/components/hero"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import ProductPreview from "@modules/products/components/product-preview"
import { listCategories } from "@lib/data/categories"
import { listProducts } from "@lib/data/products"
import { getRegion, listRegions } from "@lib/data/regions"
import { toJsonLd } from "@lib/util/product-structured-data"
import { getSiteOrigin, listCountryCodes, STORE_NAME } from "@lib/util/site"

export const dynamic = "force-static"
export const revalidate = 60

const homeCategories = [
  {
    name: "Mats",
    handle: "mats",
    image: "/images/ishara-mats.jpg",
    alt: "A calm living room with a large neutral floor rug",
    description: "For entryways, bathrooms and everyday corners.",
  },
  {
    name: "Perfumes",
    handle: "perfumes",
    image: "/images/ishara-fragrance.jpg",
    alt: "A vintage glass fragrance bottle",
    description: "A sample scent edit for daily wear and slower evenings.",
  },
  {
    name: "Runners",
    handle: "runners",
    image: "/images/ishara-runners.jpg",
    alt: "A light-filled modern living room with textured flooring",
    description: "Table-length accents for meals and gatherings.",
  },
]

export async function generateMetadata(props: {
  params: Promise<{ countryCode: string }>
}): Promise<Metadata> {
  const { countryCode } = await props.params
  const [origin, regions] = await Promise.all([getSiteOrigin(), listRegions()])

  return {
    title: `${STORE_NAME} | Mats, perfumes and runners`,
    description:
      "Explore ISHARA's demo edit of mats, perfumes and table runners.",
    alternates: {
      canonical: `${origin}/${countryCode}`,
      languages: {
        ...Object.fromEntries(
          listCountryCodes(regions).map((code) => [
            `en-${code.toUpperCase()}`,
            `${origin}/${code}`,
          ])
        ),
        "x-default": origin,
      },
    },
  }
}

export default async function Home(props: {
  params: Promise<{ countryCode: string }>
}) {
  const params = await props.params

  const { countryCode } = params

  const [region, productCategories] = await Promise.all([
    getRegion(countryCode),
    listCategories({ fields: "id,handle,name" }),
  ])
  const productsByCategory = region
    ? await Promise.all(
        homeCategories.map(async ({ handle }) => {
          const category = productCategories.find(
            (productCategory) => productCategory.handle === handle
          )

          if (!category) {
            return []
          }

          const {
            response: { products },
          } = await listProducts({
            regionId: region.id,
            queryParams: { category_id: category.id, limit: 3 },
          })

          return products
        })
      )
    : []
  const featuredProducts = homeCategories.flatMap((_, productIndex) =>
    productsByCategory.flatMap((products) =>
      products[productIndex] ? [products[productIndex]] : []
    )
  )

  const origin = await getSiteOrigin()
  const homeUrl = `${origin}/${countryCode}`
  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: STORE_NAME,
      url: origin,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: STORE_NAME,
      url: homeUrl,
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${homeUrl}/search?q={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      },
    },
  ]

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: toJsonLd(structuredData) }}
      />
      <Hero />
      <section className="ishara-categories container" aria-labelledby="ishara-categories-title">
        <div className="ishara-categories__heading">
          <h2 id="ishara-categories-title">Shop by category</h2>
          <p>Three everyday categories, brought together in one demo edit.</p>
        </div>
        <ul className="ishara-category-list">
          {homeCategories.map((category) => (
            <li key={category.handle}>
              <LocalizedClientLink
                href={`/categories/${category.handle}`}
                className="ishara-category"
              >
                <span className="ishara-category__media">
                  <Image
                    src={category.image}
                    alt={category.alt}
                    fill
                    sizes="(max-width: 640px) 88vw, (max-width: 960px) 42vw, 28vw"
                  />
                </span>
                <span className="ishara-category__label">
                  <span>{category.name}</span>
                  <span aria-hidden="true">Shop</span>
                </span>
                <span className="ishara-category__description">
                  {category.description}
                </span>
              </LocalizedClientLink>
            </li>
          ))}
        </ul>
        <p className="ishara-image-note">
          Illustrative demo imagery, not product photography.
        </p>
      </section>
      <section className="ishara-products container" aria-labelledby="ishara-products-title">
        <div className="ishara-products__heading">
          <div>
            <h2 id="ishara-products-title">From the demo edit</h2>
            <p>Sample products with short descriptions and illustrative imagery.</p>
          </div>
          <LocalizedClientLink href="/store" className="ishara-products__all">
            View all products
          </LocalizedClientLink>
        </div>
        {region && featuredProducts.length ? (
          <ul className="ishara-home-products">
            {featuredProducts.map((product, index) => (
              <li key={product.id}>
                <ProductPreview
                  product={product}
                  region={region}
                  isFeatured
                  priority={index < 3}
                  showDescription
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="ishara-products__empty" role="status">
            Browse the categories above to explore the demo assortment.
          </p>
        )}
        <p className="ishara-demo-note">
          Demo store preview: product details, prices and images are sample content.
        </p>
      </section>
      <section className="ishara-close">
        <div className="ishara-close__inner container">
          <h2>Browse mats, perfumes and runners.</h2>
          <LocalizedClientLink href="/store" className="contrast-btn">
            View all products
          </LocalizedClientLink>
        </div>
      </section>
    </>
  )
}

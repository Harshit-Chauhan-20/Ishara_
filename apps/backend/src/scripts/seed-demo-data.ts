import { MedusaContainer } from "@medusajs/framework/types"
import {
  createCustomersWorkflow,
  createInventoryItemsWorkflow,
  createInventoryLevelsWorkflow,
  createOrderWorkflow,
  createPriceListsWorkflow,
  createProductsWorkflow,
  createPromotionsWorkflow,
  reindexSearchIndexesWorkflow,
  createStockLocationsWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
  updateProductsWorkflow,
  updatePriceListsWorkflow,
} from "@medusajs/medusa/core-flows"
import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import { normalizeEmail } from "../utils/normalize-email"

const demoCatalog = [
  {
    category: "mats",
    image: "ishara-mats.jpg",
    products: [
      ["Monsoon Jute Welcome Mat", 899],
      ["Hearth Cotton Bath Mat", 1199],
      ["Dune Stripe Door Mat", 999],
      ["Pebble Loop Bath Mat", 1299],
      ["Saffron Grid Entry Mat", 1099],
      ["Quiet Tide Woven Mat", 1499],
      ["Terracotta Edge Doormat", 999],
      ["Meadow Check Utility Mat", 1199],
      ["Palm Weave Floor Mat", 1599],
      ["Cedar Line Bath Mat", 1299],
      ["Sundown Tufted Mat", 1399],
      ["Coastal Knot Door Mat", 1099],
      ["Field Notes Cotton Mat", 1299],
      ["Sandstone Stripe Mat", 1499],
      ["Soft Landing Woven Mat", 1799],
    ],
  },
  {
    category: "perfumes",
    image: "ishara-fragrance.jpg",
    products: [
      ["Amber Archive Eau de Parfum", 2499],
      ["After Rain Eau de Parfum", 2899],
      ["Cedar Letter Eau de Parfum", 2699],
      ["Quiet Bloom Eau de Parfum", 2299],
      ["Saffron Dusk Eau de Parfum", 3199],
      ["Salt and Neroli Eau de Parfum", 2799],
      ["Velvet Fig Eau de Parfum", 2999],
      ["Garden at Night Eau de Parfum", 3299],
      ["White Tea Study Eau de Parfum", 2199],
      ["Smoke and Petal Eau de Parfum", 3099],
      ["Golden Hour Eau de Parfum", 2899],
      ["Moss Library Eau de Parfum", 2599],
      ["Rosewood Passage Eau de Parfum", 3399],
      ["Blue Hour Eau de Parfum", 2799],
      ["Wild Citrus Eau de Parfum", 2399],
    ],
  },
  {
    category: "runners",
    image: "ishara-runners.jpg",
    products: [
      ["Dune Line Table Runner", 1299],
      ["Monsoon Check Table Runner", 1599],
      ["Saffron Edge Table Runner", 1399],
      ["Quiet Tide Table Runner", 1799],
      ["Cedar Stripe Table Runner", 1499],
      ["Meadow Loom Table Runner", 1699],
      ["Terracotta Grid Table Runner", 1599],
      ["Coastal Weave Table Runner", 1899],
      ["Palm Shadow Table Runner", 1799],
      ["Field Notes Table Runner", 1499],
      ["Sandstone Check Table Runner", 1699],
      ["Hearthline Table Runner", 1399],
      ["Sundown Woven Table Runner", 1999],
      ["Pebble Path Table Runner", 1799],
      ["Soft Landing Table Runner", 1899],
    ],
  },
] as const

const DEMO_CUSTOMER_COUNT = 30
const DEMO_ORDER_COUNT = 18
const DEMO_STOCK_QUANTITY = 30
const STOCK_LOCATION_NAME = "ISHARA demo warehouse"
const PRICE_LISTS = [
  {
    name: "ISHARA Demo Preview Sale",
    type: "sale" as const,
    discount: 0.9,
    categories: ["mats", "perfumes", "runners"],
  },
  {
    name: "ISHARA Demo Member Pricing",
    type: "override" as const,
    discount: 0.85,
    categories: ["mats", "perfumes", "runners"],
  },
  {
    name: "ISHARA Demo Mats Event",
    type: "sale" as const,
    discount: 0.8,
    categories: ["mats"],
  },
]
const PROMOTIONS = [
  { code: "ISHARADEMO10", type: "percentage" as const, value: 10 },
  { code: "ISHARADEMO15", type: "percentage" as const, value: 15 },
  { code: "ISHARADEMO25", type: "percentage" as const, value: 25 },
  { code: "ISHARADEMO200", type: "fixed" as const, value: 200 },
  { code: "ISHARADEMO5", type: "percentage" as const, value: 5 },
]

type DemoProduct = {
  category: string
  title: string
  description: string
  amount: number
  handle: string
  sku: string
  image: string
}

const getDemoProductDescription = (category: string) => {
  if (category === "mats") {
    return "A sample mat for entryways, bathrooms and the everyday spaces in between."
  }

  if (category === "perfumes") {
    return "A sample fragrance concept for daily wear and slower evenings."
  }

  return "A sample table accent for everyday meals and relaxed gatherings."
}

const demoProducts: DemoProduct[] = demoCatalog.flatMap(
  ({ category, image, products }) =>
    products.map(([title, amount], index) => ({
      category,
      title,
      description: getDemoProductDescription(category),
      amount,
      handle: `ishara-demo-${category}-${String(index + 1).padStart(2, "0")}`,
      sku: `ISHARA-DEMO-${category.toUpperCase()}-${String(index + 1).padStart(
        2,
        "0"
      )}`,
      image,
    }))
)

const getDemoEmail = (index: number) =>
  normalizeEmail(
    `ishara-demo-customer-${String(index + 1).padStart(3, "0")}@example.com`
  )

export default async function seedDemoData({
  container,
}: {
  container: MedusaContainer
}) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  const [
    { data: categories },
    { data: salesChannels },
    { data: shippingProfiles },
    { data: regions },
  ] = await Promise.all([
    query.graph({
      entity: "product_category",
      fields: ["id", "handle", "name"],
    }),
    query.graph({
      entity: "sales_channel",
      fields: ["id", "name"],
    }),
    query.graph({
      entity: "shipping_profile",
      fields: ["id", "name", "type"],
    }),
    query.graph({
      entity: "region",
      fields: ["id", "name", "currency_code"],
    }),
  ])

  const categoryByHandle = new Map(
    categories.map((category) => [category.handle, category])
  )
  const salesChannel = salesChannels.find(
    (channel) => channel.name === "ISHARA Store"
  )
  const region = regions.find(
    (candidate) =>
      candidate.name === "India" && candidate.currency_code === "inr"
  )

  if (!salesChannel || !region) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "ISHARA Store sales channel or India/INR region was not found. Run the initial data seed first."
    )
  }

  for (const { category } of demoCatalog) {
    if (!categoryByHandle.has(category)) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Product category "${category}" was not found. Run the initial data seed first.`
      )
    }
  }

  let shippingProfileId = shippingProfiles.find(
    (profile) => profile.type === "default"
  )?.id

  if (!shippingProfileId) {
    const fulfillment = container.resolve(Modules.FULFILLMENT)
    const [createdProfile] = await fulfillment.createShippingProfiles([
      {
        name: "ISHARA demo products",
        type: "default",
        metadata: { ishara_demo: true },
      },
    ])
    shippingProfileId = createdProfile?.id
  }

  if (!shippingProfileId) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "A shipping profile could not be created for demo products."
    )
  }

  const { data: stockLocations } = await query.graph({
    entity: "stock_location",
    fields: ["id", "name", "metadata", "sales_channels.id"],
  })
  let stockLocationId = stockLocations.find(
    (location) => location.name === STOCK_LOCATION_NAME
  )?.id
  let stockLocationSalesChannelIds =
    stockLocations
      .find((location) => location.id === stockLocationId)
      ?.sales_channels?.map((channel) => channel?.id)
      .filter((id): id is string => Boolean(id)) ?? []

  if (!stockLocationId) {
    const { result: createdLocations } = await createStockLocationsWorkflow(
      container
    ).run({
      input: {
        locations: [
          {
            name: STOCK_LOCATION_NAME,
            metadata: { ishara_demo: true },
          },
        ],
      },
    })
    stockLocationId = createdLocations[0]?.id
    stockLocationSalesChannelIds = []
  }

  if (!stockLocationId) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "A stock location could not be created for demo inventory."
    )
  }

  if (!stockLocationSalesChannelIds.includes(salesChannel.id)) {
    await linkSalesChannelsToStockLocationWorkflow(container).run({
      input: {
        id: stockLocationId,
        add: [salesChannel.id],
      },
    })
  }

  const skus = demoProducts.map((product) => product.sku)
  const { data: existingInventoryItems } = await query.graph({
    entity: "inventory_item",
    fields: ["id", "sku", "metadata"],
    filters: { sku: skus },
  })
  type DemoInventoryItem = {
    id: string
    sku: string
    metadata: Record<string, unknown> | null
  }
  const inventoryItemsBySku = new Map<string, DemoInventoryItem>(
    existingInventoryItems
      .filter((item) => item.sku)
      .map((item) => [
        item.sku!,
        { id: item.id, sku: item.sku!, metadata: item.metadata },
      ])
  )
  const newInventoryItems = demoProducts.filter((product) => {
    const existing = inventoryItemsBySku.get(product.sku)
    if (existing && existing.metadata?.ishara_demo !== true) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `SKU "${product.sku}" is already used by a non-demo inventory item. Resolve the SKU conflict before seeding.`
      )
    }
    return !existing
  })

  if (newInventoryItems.length) {
    const { result: createdInventoryItems } =
      await createInventoryItemsWorkflow(container).run({
        input: {
          items: newInventoryItems.map((product, index) => ({
            sku: product.sku,
            title: product.title,
            description: "Demo inventory item for local testing only.",
            requires_shipping: true,
            metadata: { ishara_demo: true },
            location_levels: [
              {
                location_id: stockLocationId,
                stocked_quantity: DEMO_STOCK_QUANTITY + (index % 11),
              },
            ],
          })),
        },
      })

    for (const item of createdInventoryItems) {
      if (item.sku) {
        inventoryItemsBySku.set(item.sku, {
          id: item.id,
          sku: item.sku,
          metadata: item.metadata ?? null,
        })
      }
    }
  }

  const inventoryItemIds = Array.from(inventoryItemsBySku.values()).map(
    (item) => item.id
  )
  const { data: inventoryLevels } = await query.graph({
    entity: "inventory_level",
    fields: ["inventory_item_id", "location_id"],
    filters: {
      inventory_item_id: inventoryItemIds,
      location_id: stockLocationId,
    },
  })
  const inventoryLevelKeys = new Set(
    inventoryLevels.map(
      (level) => `${level.inventory_item_id}:${level.location_id}`
    )
  )
  const missingInventoryLevels = demoProducts.flatMap((product, index) => {
    const inventoryItem = inventoryItemsBySku.get(product.sku)
    if (
      !inventoryItem ||
      inventoryLevelKeys.has(`${inventoryItem.id}:${stockLocationId}`)
    ) {
      return []
    }
    return [
      {
        inventory_item_id: inventoryItem.id,
        location_id: stockLocationId,
        stocked_quantity: DEMO_STOCK_QUANTITY + (index % 11),
      },
    ]
  })

  if (missingInventoryLevels.length) {
    await createInventoryLevelsWorkflow(container).run({
      input: { inventory_levels: missingInventoryLevels },
    })
  }

  const allHandles = demoProducts.map((product) => product.handle)
  const { data: existingProducts } = await query.graph({
    entity: "product",
    fields: ["id", "handle", "metadata"],
    filters: { handle: allHandles },
  })
  const existingProductsByHandle = new Map(
    existingProducts.map((product) => [product.handle, product])
  )
  const storeUrl = new URL(
    process.env.DEMO_STOREFRONT_URL || "http://localhost:8000"
  ).origin
  const productsToCreate = demoProducts.filter((product) => {
    const existing = existingProductsByHandle.get(product.handle)
    if (existing && existing.metadata?.ishara_demo !== true) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `The demo handle "${product.handle}" is already used by a non-demo product. Rename that product before seeding.`
      )
    }
    return !existing
  })

  if (productsToCreate.length) {
    await createProductsWorkflow(container).run({
      input: {
        products: productsToCreate.map((product) => {
          const category = categoryByHandle.get(product.category)
          const inventoryItem = inventoryItemsBySku.get(product.sku)

          if (!category || !inventoryItem) {
            throw new MedusaError(
              MedusaError.Types.INVALID_DATA,
              `Demo product setup is incomplete for "${product.handle}".`
            )
          }

          const imageUrl = `${storeUrl}/images/${product.image}`

          return {
            title: product.title,
            handle: product.handle,
            subtitle: "Demonstration listing",
            description: product.description,
            status: "published" as const,
            discountable: false,
            category_ids: [category.id],
            sales_channels: [{ id: salesChannel.id }],
            shipping_profile_id: shippingProfileId,
            thumbnail: imageUrl,
            images: [{ url: imageUrl }],
            metadata: { ishara_demo: true },
            options: [{ title: "Listing", values: ["Demo"] }],
            variants: [
              {
                title: "Demo",
                sku: product.sku,
                manage_inventory: true,
                options: { Listing: "Demo" },
                inventory_items: [
                  {
                    inventory_item_id: inventoryItem.id,
                    required_quantity: 1,
                  },
                ],
                prices: [
                  {
                    amount: product.amount,
                    currency_code: "inr",
                  },
                ],
              },
            ],
          }
        }),
      },
    })
  }

  const { data: seededProducts } = await query.graph({
    entity: "product",
    fields: ["id", "handle", "description", "metadata", "variants.id", "variants.sku"],
    filters: { handle: allHandles },
  })
  const seededProductsByHandle = new Map(
    seededProducts.map((product) => [product.handle, product])
  )
  const demoProductsByHandle = new Map(
    demoProducts.map((product) => [product.handle, product])
  )
  const productDescriptionUpdates = seededProducts.flatMap((product) => {
    const demoProduct = demoProductsByHandle.get(product.handle)

    if (
      !demoProduct ||
      product.metadata?.ishara_demo !== true ||
      product.description === demoProduct.description
    ) {
      return []
    }

    return [{ id: product.id, description: demoProduct.description }]
  })

  if (productDescriptionUpdates.length) {
    await updateProductsWorkflow(container).run({
      input: { products: productDescriptionUpdates },
    })
  }

  const variantRecords = demoProducts.map((product) => {
    const seededProduct = seededProductsByHandle.get(product.handle)
    const variant = seededProduct?.variants?.[0]

    if (!variant) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `The product variant for "${product.handle}" could not be loaded.`
      )
    }

    return { ...product, variantId: variant.id }
  })

  const priceListNames = PRICE_LISTS.map((priceList) => priceList.name)
  const { data: existingPriceLists } = await query.graph({
    entity: "price_list",
    fields: ["id", "title", "status"],
  })
  const existingPriceListsByName = new Map(
    existingPriceLists.map((priceList) => [priceList.title, priceList])
  )
  const priceListsToCreate = PRICE_LISTS.filter(
    (priceList) => !existingPriceListsByName.has(priceList.name)
  )
  const priceListsToSetDraft = PRICE_LISTS.flatMap((priceList) => {
    const existing = existingPriceListsByName.get(priceList.name)
    return existing && existing.status !== "draft"
      ? [{ id: existing.id, status: "draft" as const }]
      : []
  })
  if (priceListsToSetDraft.length) {
    await updatePriceListsWorkflow(container).run({
      input: { price_lists_data: priceListsToSetDraft },
    })
  }

  if (priceListsToCreate.length) {
    await createPriceListsWorkflow(container).run({
      input: {
        price_lists_data: priceListsToCreate.map((priceList) => ({
          name: priceList.name,
          title: priceList.name,
          description:
            "Demo pricing for storefront and admin testing only. Do not use for live sales.",
          type: priceList.type,
          status: "draft",
          prices: variantRecords
            .filter((product) =>
              priceList.categories.includes(product.category)
            )
            .map((product) => ({
              variant_id: product.variantId,
              currency_code: "inr",
              amount: Math.round(product.amount * priceList.discount),
            })),
        })),
      },
    })
  }

  await reindexSearchIndexesWorkflow(container).run({
    input: { index: "product" },
  })
  const searchModule = container.resolve(Modules.SEARCH)
  const reindexDeadline = Date.now() + 60_000
  let productIndexStatus: string | undefined

  while (Date.now() < reindexDeadline) {
    const productIndex = (await searchModule.listIndexes()).find(
      (index) => index.name === "product"
    )
    productIndexStatus = productIndex?.status

    if (!productIndex) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        'The "product" search index is not registered.'
      )
    }

    if (productIndexStatus === "error") {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        'The "product" search index failed to rebuild.'
      )
    }

    if (productIndexStatus === "ready") {
      break
    }

    await new Promise((resolve) => setTimeout(resolve, 250))
  }

  if (productIndexStatus !== "ready") {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      'Timed out waiting for the "product" search index to rebuild.'
    )
  }

  const { search_result: demoSearchResults } = await query.search({
    entity: "product",
    fields: ["id", "option_values"],
    filters: {
      id: Array.from(seededProductsByHandle.values()).map(
        (product) => product.id
      ),
    },
    pagination: { skip: 0, take: demoProducts.length },
  })

  if (
    demoSearchResults.hits.length !== demoProducts.length ||
    demoSearchResults.hits.some(
      (hit) =>
        "option_values" in hit &&
        Array.isArray(hit.option_values) &&
        hit.option_values.length > 0
    )
  ) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "The demo products are missing from the refreshed search index or contain demo-only option filters."
    )
  }

  const promotionCodes = PROMOTIONS.map((promotion) => promotion.code)
  const { data: existingPromotions } = await query.graph({
    entity: "promotion",
    fields: ["id", "code", "metadata"],
    filters: { code: promotionCodes },
  })
  const existingPromotionsByCode = new Map(
    existingPromotions.map((promotion) => [promotion.code, promotion])
  )
  const promotionsToCreate = PROMOTIONS.filter((promotion) => {
    const existing = existingPromotionsByCode.get(promotion.code)
    if (existing && existing.metadata?.ishara_demo !== true) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Promotion code "${promotion.code}" is already used by a non-demo promotion. Resolve the code conflict before seeding.`
      )
    }
    return !existing
  })

  if (promotionsToCreate.length) {
    await createPromotionsWorkflow(container).run({
      input: {
        promotionsData: promotionsToCreate.map((promotion) => ({
          code: promotion.code,
          type: "standard",
          status: "active",
          limit: 100,
          metadata: { ishara_demo: true },
          application_method: {
            type: promotion.type,
            target_type: "items",
            allocation: "across",
            value: promotion.value,
            ...(promotion.type === "fixed" ? { currency_code: "inr" } : {}),
          },
        })),
      },
    })
  }

  const customerEmails = Array.from(
    { length: DEMO_CUSTOMER_COUNT },
    (_, index) => normalizeEmail(getDemoEmail(index))
  )
  const { data: existingCustomers } = await query.graph({
    entity: "customer",
    fields: ["id", "email", "first_name", "last_name", "metadata"],
    filters: { email: customerEmails },
  })
  type DemoCustomer = {
    id: string
    email: string
    first_name: string | null
    last_name: string | null
    metadata: Record<string, unknown> | null
  }
  const existingCustomersByEmail = new Map<string, DemoCustomer>(
    existingCustomers
      .filter((customer) => customer.email)
      .map((customer) => [
        normalizeEmail(customer.email!),
        {
          id: customer.id,
          email: normalizeEmail(customer.email!),
          first_name: customer.first_name,
          last_name: customer.last_name,
          metadata: customer.metadata,
        },
      ])
  )
  const customersToCreate = customerEmails.filter((email) => {
    const existing = existingCustomersByEmail.get(email)
    if (existing && existing.metadata?.ishara_demo !== true) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Customer email "${email}" is already used by a non-demo customer. Resolve the email conflict before seeding.`
      )
    }
    return !existing
  })

  if (customersToCreate.length) {
    const { result: createdCustomers } = await createCustomersWorkflow(
      container
    ).run({
      input: {
        customersData: customersToCreate.map((email) => {
          const index = customerEmails.indexOf(email)
          return {
            email,
            first_name: "Demo",
            last_name: `Customer ${String(index + 1).padStart(3, "0")}`,
            has_account: false,
            metadata: { ishara_demo: true },
          }
        }),
      },
    })

    for (const customer of createdCustomers) {
      if (customer.email) {
        const email = normalizeEmail(customer.email)
        existingCustomersByEmail.set(email, {
          id: customer.id,
          email,
          first_name: customer.first_name,
          last_name: customer.last_name,
          metadata: customer.metadata,
        })
      }
    }
  }

  const demoCustomerByEmail = new Map(
    customerEmails.map((email) => [
      email,
      existingCustomersByEmail.get(email),
    ])
  )
  const orderEmails = customerEmails
    .slice(0, DEMO_ORDER_COUNT)
    .map(normalizeEmail)
  const { data: existingOrders } = await query.graph({
    entity: "order",
    fields: ["id", "email", "metadata"],
    filters: { email: orderEmails },
  })
  const existingOrdersByEmail = new Map(
    existingOrders
      .filter((order) => order.email)
      .map((order) => [normalizeEmail(order.email!), order])
  )
  let ordersCreated = 0

  for (let index = 0; index < DEMO_ORDER_COUNT; index += 1) {
    const email = normalizeEmail(orderEmails[index])
    const existingOrder = existingOrdersByEmail.get(email)

    if (existingOrder) {
      if (existingOrder.metadata?.ishara_demo !== true) {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          `An existing non-demo order uses "${email}". Resolve the order conflict before seeding.`
        )
      }
      continue
    }

    const customer = demoCustomerByEmail.get(email)
    const firstProduct = variantRecords[index % variantRecords.length]
    const secondProduct =
      variantRecords[(index * 7 + 11) % variantRecords.length]

    if (!customer) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Demo customer "${email}" could not be loaded.`
      )
    }

    const address = {
      first_name: customer.first_name || "Demo",
      last_name: customer.last_name || "Customer",
      address_1: "Demo address (not for delivery)",
      city: "Sample City",
      province: "Sample State",
      postal_code: "000000",
      country_code: "in",
    }

    await createOrderWorkflow(container).run({
      input: {
        region_id: region.id,
        customer_id: customer.id,
        sales_channel_id: salesChannel.id,
        status: "pending",
        email,
        currency_code: "inr",
        no_notification: true,
        shipping_address: address,
        billing_address: address,
        items: [firstProduct, secondProduct].map((product) => ({
          title: product.title,
          product_id: seededProductsByHandle.get(product.handle)?.id,
          product_title: product.title,
          product_handle: product.handle,
          variant_id: product.variantId,
          variant_title: "Demo",
          variant_sku: product.sku,
          quantity: 1,
          unit_price: product.amount,
          requires_shipping: true,
        })),
        metadata: {
          ishara_demo: true,
          demo_order_number: index + 1,
          note: "Local test order. No payment or fulfillment was created.",
        },
      },
    })
    ordersCreated += 1
  }

  logger.info(
    [
      `Demo catalog ready: ${demoProducts.length} products across 3 categories.`,
      `${inventoryItemIds.length} inventory items at "${STOCK_LOCATION_NAME}".`,
      `${priceListNames.length} price lists, ${PROMOTIONS.length} promotions,`,
      `${customerEmails.length} customers, and ${DEMO_ORDER_COUNT} test orders.`,
      `Created ${productsToCreate.length} products, ${newInventoryItems.length} inventory items,`,
      `${priceListsToCreate.length} price lists, ${promotionsToCreate.length} promotions,`,
      `${customersToCreate.length} customers, and ${ordersCreated} orders this run.`,
    ].join(" ")
  )
}

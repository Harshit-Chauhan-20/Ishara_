import { MedusaContainer } from "@medusajs/framework/types"
import { linkSalesChannelsToApiKeyWorkflow } from "@medusajs/medusa/core-flows"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"

const KEY_ENV = "MEDUSA_PUBLISHABLE_API_KEY_TO_LINK"
const SALES_CHANNEL_NAME = "ISHARA Store"

export default async function linkPublishableKey({
  container,
}: {
  container: MedusaContainer
}) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const token = process.env[KEY_ENV]

  if (!token?.startsWith("pk_")) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `${KEY_ENV} must contain a Medusa publishable API key beginning with pk_.`
    )
  }

  const [{ data: apiKeys }, { data: salesChannels }] = await Promise.all([
    query.graph({
      entity: "api_key",
      fields: ["id", "type", "sales_channels.id"],
      filters: { token },
    }),
    query.graph({
      entity: "sales_channel",
      fields: ["id", "name"],
      filters: { name: SALES_CHANNEL_NAME },
    }),
  ])

  const [apiKey] = apiKeys
  const [salesChannel] = salesChannels

  if (!apiKey || apiKey.type !== "publishable") {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      "No matching active publishable API key was found."
    )
  }

  if (!salesChannel) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Sales channel "${SALES_CHANNEL_NAME}" was not found.`
    )
  }

  if (
    apiKey.sales_channels?.some(
      (linkedSalesChannel) => linkedSalesChannel?.id === salesChannel.id
    )
  ) {
    logger.info(
      `The existing publishable key is already linked to "${SALES_CHANNEL_NAME}".`
    )
    return
  }

  await linkSalesChannelsToApiKeyWorkflow(container).run({
    input: {
      id: apiKey.id,
      add: [salesChannel.id],
    },
  })

  logger.info(
    `Linked the existing publishable key to "${SALES_CHANNEL_NAME}".`
  )
}

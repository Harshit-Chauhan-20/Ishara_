import { MedusaContainer } from "@medusajs/framework/types"
import { MedusaModule } from "@medusajs/framework/modules-sdk"
import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
  RBAC_SUPER_ADMIN_ROLE_ID,
} from "@medusajs/framework/utils"
import { createUsersWorkflow } from "@medusajs/medusa/core-flows"
import { normalizeEmail } from "../utils/normalize-email"

const EMAILPASS_PROVIDER = "emailpass"

export default async function upsertAdminUser({
  container,
}: {
  container: MedusaContainer
}) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const email = process.env.ADMIN_EMAIL

  if (!email?.trim()) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Set ADMIN_EMAIL to create or normalize the admin user."
    )
  }

  const normalizedEmail = normalizeEmail(email)
  const [{ data: users }, { data: authIdentities }] = await Promise.all([
    query.graph({
      entity: "user",
      fields: ["id", "email"],
    }),
    query.graph({
      entity: "auth_identity",
      fields: [
        "id",
        "app_metadata",
        "provider_identities.id",
        "provider_identities.provider",
        "provider_identities.entity_id",
      ],
    }),
  ])

  const userMatches = users.filter(
    (user) => user.email && normalizeEmail(user.email) === normalizedEmail
  )
  const emailpassMatches = authIdentities.flatMap((identity) =>
    (identity.provider_identities ?? [])
      .flatMap((providerIdentity) =>
        providerIdentity?.provider === EMAILPASS_PROVIDER &&
        normalizeEmail(providerIdentity.entity_id) === normalizedEmail
          ? [{ identity, providerIdentity }]
          : []
      )
  )

  if (userMatches.length > 1 || emailpassMatches.length > 1) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Multiple admin records match ${normalizedEmail}; resolve the duplicates before running this script.`
    )
  }

  const linkedUserId = emailpassMatches[0]?.identity.app_metadata?.user_id
  const linkedUser =
    typeof linkedUserId === "string"
      ? users.find((user) => user.id === linkedUserId)
      : undefined
  const userCandidates = [
    ...new Map(
      [...userMatches, ...(linkedUser ? [linkedUser] : [])].map((user) => [
        user.id,
        user,
      ])
    ).values(),
  ]

  if (userCandidates.length > 1) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `The email ${normalizedEmail} is associated with more than one admin record.`
    )
  }

  const user = userCandidates[0]
  const authService = container.resolve(Modules.AUTH)

  if (user) {
    const linkedEmailpassIdentity = authIdentities
      .filter((identity) => identity.app_metadata?.user_id === user.id)
      .flatMap((identity) =>
        (identity.provider_identities ?? [])
          .flatMap((providerIdentity) =>
            providerIdentity?.provider === EMAILPASS_PROVIDER
              ? [{ identity, providerIdentity }]
              : []
          )
      )[0]

    if (
      linkedEmailpassIdentity &&
      linkedEmailpassIdentity.providerIdentity.entity_id !== normalizedEmail
    ) {
      const emailCollision = authIdentities.some(
        (identity) =>
          identity.id !== linkedEmailpassIdentity.identity.id &&
          identity.provider_identities?.some(
            (providerIdentity) =>
              providerIdentity?.provider === EMAILPASS_PROVIDER &&
              normalizeEmail(providerIdentity.entity_id) === normalizedEmail
          )
      )

      if (emailCollision) {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          `The normalized email ${normalizedEmail} is already used by another authentication identity.`
        )
      }

      await authService.updateProviderIdentities({
        id: linkedEmailpassIdentity.providerIdentity.id,
        entity_id: normalizedEmail,
      })
    }

    if (user.email !== normalizedEmail) {
      logger.warn(
        "The existing Medusa user email is immutable through the supported User module API; the linked emailpass login identity was normalized where available."
      )
    }

    logger.info(
      `Admin user ${normalizedEmail} already exists; no duplicate was created.`
    )
    return
  }

  if (emailpassMatches.length) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `An emailpass identity exists for ${normalizedEmail} but is not linked to an admin user. Resolve it before creating another account.`
    )
  }

  const password = process.env.ADMIN_PASSWORD
  if (!password) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Set ADMIN_PASSWORD when creating a new admin user."
    )
  }

  const { authIdentity, error } = await authService.register(EMAILPASS_PROVIDER, {
    body: { email: normalizedEmail, password },
  })

  if (error || !authIdentity) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      error ?? "Medusa did not return an authentication identity."
    )
  }

  let roles: { role_id: string }[] = []
  if (MedusaModule.isInstalled(Modules.RBAC)) {
    const rbacService = container.resolve(Modules.RBAC)
    const superAdminRoles = await rbacService.listRbacRoles({
      id: RBAC_SUPER_ADMIN_ROLE_ID,
    })
    if (superAdminRoles.length) {
      roles = [{ role_id: superAdminRoles[0].id }]
    }
  }

  const {
    result: [createdUser],
  } = await createUsersWorkflow(container).run({
    input: {
      users: [{ email: normalizedEmail, roles }],
    },
  })

  await authService.updateAuthIdentities({
    id: authIdentity.id,
    app_metadata: { user_id: createdUser.id },
  })

  logger.info(`Admin user ${normalizedEmail} created successfully.`)
}

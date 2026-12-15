import {
  defineConfig,
  loadEnv,
  MedusaError,
  Modules,
} from '@medusajs/framework/utils'

loadEnv(process.env.NODE_ENV || 'development', process.cwd())

const razorpayCredentials = {
  keyId: process.env.RAZORPAY_KEY_ID,
  keySecret: process.env.RAZORPAY_KEY_SECRET,
  webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
}
const configuredRazorpayCredentials = Object.values(razorpayCredentials).filter(
  Boolean
).length

if (configuredRazorpayCredentials > 0 && configuredRazorpayCredentials < 3) {
  throw new MedusaError(
    MedusaError.Types.INVALID_DATA,
    'Configure RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET together.'
  )
}

const paymentProviders = configuredRazorpayCredentials === 3
  ? [
      {
        resolve: './src/modules/razorpay',
        id: 'ishara',
        options: razorpayCredentials,
      },
    ]
  : []

const disableRedis = ["true", "1", "yes"].includes(
  process.env.DISABLE_REDIS?.trim().toLowerCase() ?? ""
)
const redisUrl = disableRedis
  ? undefined
  : process.env.REDIS_URL?.trim() || undefined

const redisModules = redisUrl
  ? [
      {
        key: Modules.EVENT_BUS,
        resolve: '@medusajs/medusa/event-bus-redis',
        options: {
          redisUrl,
        },
      },
      {
        key: Modules.LOCKING,
        resolve: '@medusajs/medusa/locking',
        options: {
          providers: [
            {
              resolve: '@medusajs/medusa/locking-redis',
              id: 'locking-redis',
              is_default: true,
              options: {
                redisUrl,
              },
            },
          ],
        },
      },
    ]
  : []

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    redisUrl,
    http: {
      storeCors: process.env.STORE_CORS!,
      adminCors: process.env.ADMIN_CORS!,
      authCors: process.env.AUTH_CORS!,
      jwtSecret: process.env.JWT_SECRET,
      cookieSecret: process.env.COOKIE_SECRET,
    }
  },
  modules: [
    ...redisModules,
    {
      key: Modules.PAYMENT,
      resolve: '@medusajs/medusa/payment',
      options: {
        providers: paymentProviders,
      },
    },
  ],
})

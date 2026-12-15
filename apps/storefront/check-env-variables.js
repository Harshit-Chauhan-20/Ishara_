const c = require("ansi-colors");

const requiredEnvs = [
  {
    key: "NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY",
    // TODO: we need a good doc to point this to
    description:
      "Learn how to create a publishable key: https://docs.medusajs.com/v2/resources/storefront-development/publishable-api-keys",
  },
];

function checkEnvVariables() {
  const missingEnvs = requiredEnvs.filter(function (env) {
    c;
    return !process.env[env.key];
  });
  const invalidPublishableKey =
    process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY &&
    !process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY.startsWith("pk_");

  if (missingEnvs.length > 0 || invalidPublishableKey) {
    console.error(
      c.red.bold("\n🚫 Error: Invalid or missing required environment variables\n")
    );

    missingEnvs.forEach(function (env) {
      console.error(c.yellow(`  ${c.bold(env.key)}`));
      if (env.description) {
        console.error(c.dim(`    ${env.description}\n`));
      }
    });

    if (invalidPublishableKey) {
      console.error(
        c.yellow(
          "  NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY must be a Medusa publishable key beginning with pk_; do not use an admin or secret API key.\n"
        )
      );
    }

    console.error(
      c.yellow(
        "\nPlease set these variables in your .env file or environment before starting the application.\n"
      )
    );

    process.exit(1);
  }
}

module.exports = checkEnvVariables;

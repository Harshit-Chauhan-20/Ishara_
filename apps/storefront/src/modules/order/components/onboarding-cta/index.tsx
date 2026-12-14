import { Container, Text } from "@modules/common/components/ui"

const OnboardingCta = () => {
  return (
    <Container className="max-w-4xl h-full bg-ui-bg-subtle w-full">
      <div className="flex flex-col gap-y-4 center p-4 md:items-center">
        <Text className="text-ui-fg-base text-xl">
          Your test order was successfully created! 🎉
        </Text>
        <Text className="text-ui-fg-subtle text-small-regular">
          Store setup must be completed through the private Medusa admin.
        </Text>
      </div>
    </Container>
  )
}

export default OnboardingCta

import { Box, Grid, Heading, Stack, Text, Badge, HStack, Icon } from '@chakra-ui/react'
import { CheckCircleIcon } from '@heroicons/react/24/outline'
import ChatPanel from '../components/assistant/ChatPanel'
import { FAQ } from '../data/libraryFaq'

const CAPABILITIES = [
  'Live footfall: people inside now, entries today, peak hour, batches inside',
  'Monthly report: users per day, unique users, items issued, collection by subject',
  'Catalogue (once Koha is connected): books issued and returned today, whether a title is on the shelf',
  `${FAQ.length} library FAQs: timings, borrowing, e-resources, facilities, rules`,
]

function Assistant() {
  const categories = [...new Set(FAQ.map((f) => f.category))]
  return (
    <Grid templateColumns={{ base: '1fr', xl: '1fr 320px' }} gap={6} h={{ xl: 'calc(100vh - 64px - 56px)' }}>
      <Box bg="white" borderRadius="card" boxShadow="card" border="1px solid" borderColor="blackAlpha.100" overflow="hidden" h={{ base: '72vh', xl: 'full' }}>
        <ChatPanel autoFocus />
      </Box>

      <Stack spacing={5}>
        <Box bg="white" borderRadius="card" boxShadow="card" border="1px solid" borderColor="blackAlpha.100" p={5}>
          <HStack mb={3} justify="space-between">
            <Heading size="sm">What it can answer</Heading>
            <Badge colorScheme="green">Free · no API key</Badge>
          </HStack>
          <Stack spacing={2.5}>
            {CAPABILITIES.map((c) => (
              <HStack key={c} align="start" spacing={2.5}>
                <Icon as={CheckCircleIcon} boxSize="18px" color="brand.500" mt={0.5} />
                <Text fontSize="sm" color="ink.600">
                  {c}
                </Text>
              </HStack>
            ))}
          </Stack>
        </Box>
        <Box bg="white" borderRadius="card" boxShadow="card" border="1px solid" borderColor="blackAlpha.100" p={5}>
          <Heading size="sm" mb={3}>
            FAQ topics
          </Heading>
          <HStack wrap="wrap" spacing={0} gap={2}>
            {categories.map((c) => (
              <Badge key={c} colorScheme="gray" px={2} py={1}>
                {c}
              </Badge>
            ))}
          </HStack>
          <Text mt={4} fontSize="xs" color="ink.500">
            Answers come from the FAQ document the library shared, so nothing is made up. To change an answer, edit <code>src/data/libraryFaq.js</code>.
          </Text>
        </Box>
      </Stack>
    </Grid>
  )
}

export default Assistant

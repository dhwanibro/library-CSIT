import { Box, Grid, HStack, Icon, Link, SimpleGrid, Stack, Text, Badge, Wrap, WrapItem } from '@chakra-ui/react'
import {
  MagnifyingGlassIcon,
  ArrowsRightLeftIcon,
  GlobeAltIcon,
  EnvelopeIcon,
  PhoneIcon,
  ClockIcon,
  ArrowTopRightOnSquareIcon,
} from '@heroicons/react/24/outline'
import { Panel, PanelHeader } from '../components/common/StatTile'
import RichText from '../components/assistant/RichText'
import { FAQ, LIBRARY_LINKS } from '../data/libraryFaq'

const SYSTEMS = [
  {
    name: 'Library catalogue (OPAC)',
    url: LIBRARY_LINKS.opac,
    icon: MagnifyingGlassIcon,
    text: 'Search the physical collection by title, author, subject or keyword and see if copies are available.',
    tag: 'Koha',
  },
  {
    name: 'Live circulation tracking',
    url: LIBRARY_LINKS.liveCirculation,
    icon: ArrowsRightLeftIcon,
    text: 'Real-time issues and returns at the desk. Works only on the campus network and uses its own login from the library.',
    tag: 'Campus only',
  },
  {
    name: 'Library website',
    url: LIBRARY_LINKS.website,
    icon: GlobeAltIcon,
    text: 'Off-Campus Access to e-resources (sign in with your FLAME Google account), reservations and announcements.',
    tag: 'Public',
  },
]

const DATABASES = ['EBSCO', 'ProQuest', 'JSTOR', 'Taylor & Francis', 'Emerald', 'Scopus', 'Project MUSE', 'APA PsycInfo', 'APA PsycArticles', 'EBSCO e-books', 'CMIE Prowess', 'CMIE CPHS']

function Resources() {
  const borrowing = FAQ.find((f) => f.id === 'borrowing')
  return (
    <Stack spacing={6}>
      <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
        {SYSTEMS.map((s) => (
          <Link
            key={s.name}
            href={s.url}
            isExternal
            _hover={{ textDecoration: 'none', boxShadow: 'cardHover', borderColor: 'brand.200' }}
            bg="white"
            borderRadius="card"
            boxShadow="card"
            border="1px solid"
            borderColor="blackAlpha.100"
            p={5}
            transition="all .15s"
            display="block"
          >
            <HStack justify="space-between" mb={4}>
              <Box bg="brand.50" color="brand.600" borderRadius="10px" p={2}>
                <Icon as={s.icon} boxSize={5} />
              </Box>
              <Badge colorScheme={s.tag === 'Campus only' ? 'orange' : 'gray'}>{s.tag}</Badge>
            </HStack>
            <HStack spacing={1.5}>
              <Text fontWeight={600}>{s.name}</Text>
              <Icon as={ArrowTopRightOnSquareIcon} boxSize={3.5} color="ink.400" />
            </HStack>
            <Text fontSize="sm" color="ink.500" mt={1.5}>
              {s.text}
            </Text>
            <Text fontSize="xs" color="ink.400" mt={3}>
              {s.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
            </Text>
          </Link>
        ))}
      </SimpleGrid>

      <Grid templateColumns={{ base: '1fr', xl: '3fr 2fr' }} gap={4}>
        <Panel>
          <PanelHeader title="Borrowing rules" subtitle="Loan periods and limits by member type" />
          <RichText text={borrowing.answer} />
        </Panel>
        <Stack spacing={4}>
          <Panel>
            <PanelHeader title="Contact the library" />
            <Stack spacing={3} fontSize="sm">
              <HStack>
                <Icon as={ClockIcon} boxSize={4} color="ink.400" />
                <Text>Open 9:00 AM – 1:00 AM, every day (except university holidays)</Text>
              </HStack>
              <HStack>
                <Icon as={EnvelopeIcon} boxSize={4} color="ink.400" />
                <Link href={`mailto:${LIBRARY_LINKS.email}`} color="brand.600" fontWeight={600}>
                  {LIBRARY_LINKS.email}
                </Link>
              </HStack>
              <HStack>
                <Icon as={PhoneIcon} boxSize={4} color="ink.400" />
                <Text>{LIBRARY_LINKS.phone}</Text>
              </HStack>
            </Stack>
          </Panel>
          <Panel>
            <PanelHeader title="Subscribed e-resources" subtitle="Available through Off-Campus Access" />
            <Wrap spacing={2}>
              {DATABASES.map((d) => (
                <WrapItem key={d}>
                  <Badge colorScheme="gray" px={2} py={1}>
                    {d}
                  </Badge>
                </WrapItem>
              ))}
            </Wrap>
          </Panel>
        </Stack>
      </Grid>
    </Stack>
  )
}

export default Resources

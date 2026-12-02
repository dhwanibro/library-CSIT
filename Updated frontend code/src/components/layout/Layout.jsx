import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import {
  Box,
  Flex,
  IconButton,
  Drawer,
  DrawerOverlay,
  DrawerContent,
  useDisclosure,
  Text,
  HStack,
  Heading,
  Icon,
  Badge,
  Tooltip,
} from '@chakra-ui/react'
import { Bars3Icon, CalendarDaysIcon } from '@heroicons/react/24/outline'
import Sidebar from './Sidebar'
import { findNavItem } from './navigation'
import ChatWidget from '../assistant/ChatWidget'
import { IS_DEMO } from '../../demo'

const SIDEBAR_W = '248px'

function useClock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30 * 1000)
    return () => clearInterval(t)
  }, [])
  return now
}

function Layout() {
  const { isOpen, onOpen, onClose } = useDisclosure()
  const location = useLocation()
  const current = findNavItem(location.pathname)
  const now = useClock()

  useEffect(() => {
    document.title = current ? `${current.name} · FLAME Library Analytics` : 'FLAME Library Analytics'
  }, [current])

  return (
    <Flex minH="100vh" bg="#f5f7f7">
      {/* Desktop sidebar */}
      <Box display={{ base: 'none', lg: 'block' }} w={SIDEBAR_W} flexShrink={0} position="fixed" insetY={0} left={0} zIndex={20}>
        <Sidebar />
      </Box>

      {/* Mobile drawer */}
      <Drawer isOpen={isOpen} placement="left" onClose={onClose}>
        <DrawerOverlay />
        <DrawerContent maxW={SIDEBAR_W}>
          <Sidebar onNavigate={onClose} />
        </DrawerContent>
      </Drawer>

      <Box flex="1" ml={{ base: 0, lg: SIDEBAR_W }} minW={0}>
        {/* Top bar */}
        <Flex
          as="header"
          position="sticky"
          top={0}
          zIndex={10}
          h="64px"
          align="center"
          justify="space-between"
          px={{ base: 4, md: 8 }}
          bg="#f5f7f7"
          borderBottom="1px solid"
          borderColor="ink.100"
        >
          <HStack spacing={3} minW={0}>
            <IconButton
              display={{ base: 'inline-flex', lg: 'none' }}
              aria-label="Open menu"
              icon={<Icon as={Bars3Icon} boxSize={5} />}
              variant="ghost"
              colorScheme="gray"
              onClick={onOpen}
            />
            <Box minW={0}>
              <Heading size="sm" noOfLines={1}>
                {current?.name || 'FLAME Library Analytics'}
              </Heading>
              {current?.description && (
                <Text fontSize="xs" color="ink.500" noOfLines={1} display={{ base: 'none', md: 'block' }}>
                  {current.description}
                </Text>
              )}
            </Box>
          </HStack>
          <HStack spacing={3}>
          {IS_DEMO && (
            <Tooltip label="Live and footfall numbers are generated sample data. The Monthly report uses the library's real monthly report. The live version will read the gate and Koha systems." hasArrow>
              <Badge colorScheme="purple" px={2.5} py={1} borderRadius="full" cursor="help">
                Demo · sample data
              </Badge>
            </Tooltip>
          )}
          <HStack spacing={2} color="ink.500" fontSize="sm" display={{ base: 'none', sm: 'flex' }}>
            <Icon as={CalendarDaysIcon} boxSize={4} />
            <Text>
              {now.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })} ·{' '}
              {now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
            </Text>
          </HStack>
          </HStack>
        </Flex>

        <Box as="main" px={{ base: 4, md: 8 }} pt={{ base: 5, md: 7 }} pb={24} maxW="1440px" mx="auto">
          <Outlet />
        </Box>
      </Box>

      {location.pathname !== '/assistant' && <ChatWidget />}
    </Flex>
  )
}

export default Layout

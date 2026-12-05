import PropTypes from 'prop-types'
import { NavLink, useNavigate } from 'react-router-dom'
import { Box, Flex, Text, Icon, Image, Stack, Button, Avatar, HStack } from '@chakra-ui/react'
import { ArrowRightOnRectangleIcon } from '@heroicons/react/24/outline'
import { authService } from '../../services/authService'
import { NAV_SECTIONS, ALL_ROLES } from './navigation'

function NavItem({ item, onNavigate }) {
  return (
    <NavLink to={item.href} end={item.href === '/'} onClick={onNavigate} style={{ display: 'block' }}>
      {({ isActive }) => (
        <Flex
          align="center"
          gap={3}
          px={3}
          py={2.5}
          borderRadius="10px"
          fontSize="sm"
          fontWeight={isActive ? 600 : 500}
          color={isActive ? 'brand.700' : 'ink.600'}
          bg={isActive ? 'brand.50' : 'transparent'}
          position="relative"
          transition="background .15s, color .15s"
          _hover={{ bg: isActive ? 'brand.50' : 'ink.50', color: isActive ? 'brand.700' : 'ink.800' }}
        >
          {isActive && <Box position="absolute" left="-12px" top="8px" bottom="8px" w="3px" borderRadius="full" bg="brand.500" />}
          <Icon as={item.icon} boxSize={5} strokeWidth={isActive ? 2 : 1.6} />
          <Text>{item.name}</Text>
        </Flex>
      )}
    </NavLink>
  )
}

NavItem.propTypes = { item: PropTypes.object.isRequired, onNavigate: PropTypes.func }

function Sidebar({ onNavigate }) {
  const navigate = useNavigate()
  const user = authService.getCurrentUser()
  const role = user?.role

  const handleLogout = async () => {
    await authService.logout()
    navigate('/login')
  }

  return (
    <Flex direction="column" h="full" w="full" bg="white" borderRight="1px solid" borderColor="ink.100" px={3} py={5}>
      <HStack spacing={3} px={2} mb={8}>
        <Image src={`${import.meta.env.BASE_URL}Images/FLAME.png`} alt="FLAME University" boxSize="36px" objectFit="contain" />
        <Box lineHeight="1.15">
          <Text fontWeight={700} fontSize="sm" color="ink.900">
            Library Analytics
          </Text>
          <Text fontSize="xs" color="ink.500">
            Vivekananda Library
          </Text>
        </Box>
      </HStack>

      <Stack spacing={6} flex="1" overflowY="auto">
        {NAV_SECTIONS.map((section) => {
          const items = section.items.filter((i) => (i.roles || ALL_ROLES).includes(role))
          if (!items.length) return null
          return (
            <Box key={section.label}>
              <Text px={3} mb={2} fontSize="11px" fontWeight={600} letterSpacing="0.06em" textTransform="uppercase" color="ink.400">
                {section.label}
              </Text>
              <Stack spacing={0.5}>
                {items.map((item) => (
                  <NavItem key={item.href} item={item} onNavigate={onNavigate} />
                ))}
              </Stack>
            </Box>
          )
        })}
      </Stack>

      <Box borderTop="1px solid" borderColor="ink.100" pt={4} mt={4}>
        <HStack spacing={3} px={2} mb={3}>
          <Avatar size="sm" name={user?.username || user?.email || 'User'} bg="brand.500" color="white" />
          <Box minW={0}>
            <Text fontSize="sm" fontWeight={600} noOfLines={1}>
              {user?.username || user?.name || 'Signed in'}
            </Text>
            <Text fontSize="xs" color="ink.500" noOfLines={1}>
              {user?.email || role}
            </Text>
          </Box>
        </HStack>
        <Button
          w="full"
          size="sm"
          variant="ghost"
          colorScheme="gray"
          justifyContent="flex-start"
          leftIcon={<Icon as={ArrowRightOnRectangleIcon} boxSize={4} />}
          onClick={handleLogout}
          fontWeight={500}
          color="ink.600"
        >
          Sign out
        </Button>
      </Box>
    </Flex>
  )
}

Sidebar.propTypes = { onNavigate: PropTypes.func }

export default Sidebar

import PropTypes from 'prop-types'
import { Box, Flex, HStack, Icon, Skeleton, Text, Button } from '@chakra-ui/react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { Link as RouterLink } from 'react-router-dom'

export function Panel({ children, ...props }) {
  return (
    <Box bg="white" borderRadius="card" boxShadow="card" border="1px solid" borderColor="blackAlpha.100" p={5} minW={0} {...props}>
      {children}
    </Box>
  )
}
Panel.propTypes = { children: PropTypes.node }

export function PanelHeader({ title, subtitle, right }) {
  return (
    <Flex justify="space-between" align={{ base: 'stretch', sm: 'start' }} direction={{ base: 'column', sm: 'row' }} mb={4} gap={{ base: 2, sm: 3 }}>
      <Box>
        <Text fontWeight={600} color="ink.900">
          {title}
        </Text>
        {subtitle && (
          <Text fontSize="xs" color="ink.500" mt={0.5}>
            {subtitle}
          </Text>
        )}
      </Box>
      {right}
    </Flex>
  )
}
PanelHeader.propTypes = { title: PropTypes.node, subtitle: PropTypes.node, right: PropTypes.node }

/**
 * KPI tile. Never shows a misleading 0 when data failed to load (A2 · W2 state A):
 * pass `error` and it shows "Unavailable" with a retry link instead.
 */
function StatTile({ label, value, unit, hint, icon, accent = 'brand', loading, error, onRetry, to, emphasis = false, footer }) {
  const body = (
    <Box
      bg={emphasis ? 'brand.600' : 'white'}
      color={emphasis ? 'white' : 'inherit'}
      borderRadius="card"
      boxShadow="card"
      border="1px solid"
      borderColor={emphasis ? 'brand.600' : 'blackAlpha.100'}
      p={5}
      flex="1"
      display="flex"
      flexDirection="column"
      minW={0}
      transition="box-shadow .15s, border-color .15s"
      _hover={to ? { boxShadow: 'cardHover', borderColor: emphasis ? 'brand.600' : 'brand.200' } : undefined}
    >
      <HStack justify="space-between" align="start" mb={3}>
        <Text fontSize="sm" fontWeight={500} color={emphasis ? 'whiteAlpha.800' : 'ink.500'}>
          {label}
        </Text>
        {icon && (
          <Flex bg={emphasis ? 'whiteAlpha.200' : `${accent}.50`} color={emphasis ? 'white' : `${accent}.600`} borderRadius="10px" p={2}>
            <Icon as={icon} boxSize="18px" />
          </Flex>
        )}
      </HStack>
      {loading ? (
        <Skeleton h="34px" w="60%" borderRadius="8px" startColor={emphasis ? 'whiteAlpha.300' : undefined} endColor={emphasis ? 'whiteAlpha.500' : undefined} />
      ) : error ? (
        <Box>
          <HStack spacing={1.5} color={emphasis ? 'gold.200' : 'gold.700'}>
            <Icon as={ExclamationTriangleIcon} boxSize={4} />
            <Text fontWeight={600}>Unavailable</Text>
          </HStack>
          {onRetry && (
            <Button
              size="xs"
              variant="link"
              colorScheme={emphasis ? 'whiteAlpha' : 'brand'}
              color={emphasis ? 'white' : undefined}
              mt={1}
              onClick={(e) => {
                e.preventDefault()
                onRetry()
              }}
            >
              Retry
            </Button>
          )}
        </Box>
      ) : (
        <HStack align="baseline" spacing={1.5}>
          <Text fontSize={emphasis ? '4xl' : '3xl'} fontWeight={700} lineHeight="1" letterSpacing="-0.02em">
            {value}
          </Text>
          {unit && (
            <Text fontSize="sm" color={emphasis ? 'whiteAlpha.800' : 'ink.500'}>
              {unit}
            </Text>
          )}
        </HStack>
      )}
      {hint && !loading && !error && (
        <Text fontSize="xs" mt={2} color={emphasis ? 'whiteAlpha.800' : 'ink.500'}>
          {hint}
        </Text>
      )}
      {footer}
    </Box>
  )
  return to ? (
    <Box as={RouterLink} to={to} display="flex" flexDirection="column" minW={0} _hover={{ textDecoration: 'none' }}>
      {body}
    </Box>
  ) : (
    body
  )
}

StatTile.propTypes = {
  label: PropTypes.node.isRequired,
  value: PropTypes.node,
  unit: PropTypes.node,
  hint: PropTypes.node,
  icon: PropTypes.elementType,
  accent: PropTypes.string,
  loading: PropTypes.bool,
  error: PropTypes.any,
  onRetry: PropTypes.func,
  to: PropTypes.string,
  emphasis: PropTypes.bool,
  footer: PropTypes.node,
}

export default StatTile

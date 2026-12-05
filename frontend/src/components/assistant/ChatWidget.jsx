import { Box, Flex, HStack, IconButton, Icon, Text, useDisclosure, ScaleFade, Tooltip } from '@chakra-ui/react'
import { ChatBubbleLeftRightIcon, XMarkIcon, ArrowsPointingOutIcon, SparklesIcon } from '@heroicons/react/24/outline'
import { useNavigate } from 'react-router-dom'
import ChatPanel from './ChatPanel'

function ChatWidget() {
  const { isOpen, onToggle, onClose } = useDisclosure()
  const navigate = useNavigate()

  return (
    <>
      <Box position="fixed" bottom={{ base: 4, md: 6 }} right={{ base: 4, md: 6 }} zIndex={1400}>
        <ScaleFade in={isOpen} unmountOnExit initialScale={0.95}>
          <Flex
            direction="column"
            position="absolute"
            bottom="72px"
            right={0}
            w={{ base: 'calc(100vw - 32px)', sm: '380px' }}
            h={{ base: '70vh', sm: '560px' }}
            maxH="calc(100vh - 120px)"
            bg="white"
            borderRadius="18px"
            boxShadow="0 20px 50px rgba(16,24,40,.18)"
            border="1px solid"
            borderColor="ink.100"
            overflow="hidden"
          >
            <HStack justify="space-between" px={4} py={3} bg="brand.600" color="white">
              <HStack spacing={2.5}>
                <Flex bg="whiteAlpha.200" borderRadius="8px" p={1.5}>
                  <Icon as={SparklesIcon} boxSize={4} />
                </Flex>
                <Box lineHeight="1.2">
                  <Text fontWeight={600} fontSize="sm">
                    Library Assistant
                  </Text>
                  <Text fontSize="11px" color="whiteAlpha.800">
                    FAQs · live footfall · monthly report
                  </Text>
                </Box>
              </HStack>
              <HStack spacing={0}>
                <Tooltip label="Open full page">
                  <IconButton
                    size="sm"
                    variant="ghost"
                    color="white"
                    _hover={{ bg: 'whiteAlpha.200' }}
                    aria-label="Open full page"
                    icon={<Icon as={ArrowsPointingOutIcon} boxSize={4} />}
                    onClick={() => {
                      onClose()
                      navigate('/assistant')
                    }}
                  />
                </Tooltip>
                <IconButton size="sm" variant="ghost" color="white" _hover={{ bg: 'whiteAlpha.200' }} aria-label="Close" icon={<Icon as={XMarkIcon} boxSize={5} />} onClick={onClose} />
              </HStack>
            </HStack>
            <Box flex="1" minH={0}>
              <ChatPanel autoFocus />
            </Box>
          </Flex>
        </ScaleFade>

        <Tooltip label={isOpen ? 'Close assistant' : 'Ask the Library Assistant'} placement="left" hasArrow>
          <IconButton
            aria-label="Library Assistant"
            onClick={onToggle}
            w="56px"
            h="56px"
            borderRadius="full"
            boxShadow="0 10px 25px rgba(31,111,105,.35)"
            icon={<Icon as={isOpen ? XMarkIcon : ChatBubbleLeftRightIcon} boxSize={6} />}
          />
        </Tooltip>
      </Box>
    </>
  )
}

export default ChatWidget

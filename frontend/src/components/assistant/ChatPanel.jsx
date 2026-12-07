// Shared chat UI used by the floating widget and the full Assistant page.
import { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { Box, Flex, HStack, IconButton, Input, Text, Wrap, WrapItem, Button, Icon, Avatar } from '@chakra-ui/react'
import { PaperAirplaneIcon, SparklesIcon } from '@heroicons/react/24/outline'
import RichText from './RichText'
import { answer } from '../../services/assistant/engine'
import { SUGGESTED_QUESTIONS } from '../../data/libraryFaq'

const WELCOME = {
  role: 'bot',
  text: 'Hi! I’m the **Library Assistant**. Ask me about timings, borrowing rules and e-resources — or live numbers like “how many people are inside right now?”',
  suggestions: SUGGESTED_QUESTIONS.slice(0, 4),
}

// Conversation is kept for the browser tab session only
let memory = [WELCOME]

function TypingDots() {
  return (
    <HStack spacing={1} px={3} py={2.5} bg="white" border="1px solid" borderColor="ink.100" borderRadius="14px" w="fit-content">
      {[0, 1, 2].map((i) => (
        <Box
          key={i}
          w="6px"
          h="6px"
          borderRadius="full"
          bg="ink.300"
          sx={{ animation: `pulse 1s ${i * 0.15}s infinite ease-in-out`, '@keyframes pulse': { '0%,100%': { opacity: 0.3 }, '50%': { opacity: 1 } } }}
        />
      ))}
    </HStack>
  )
}

function Message({ msg, onAsk }) {
  if (msg.role === 'user') {
    return (
      <Flex justify="flex-end">
        <Box bg="brand.500" color="white" px={3.5} py={2.5} borderRadius="14px" borderBottomRightRadius="4px" maxW="85%" fontSize="sm">
          {msg.text}
        </Box>
      </Flex>
    )
  }
  return (
    <HStack align="start" spacing={2.5}>
      <Avatar size="xs" bg="brand.50" color="brand.600" icon={<Icon as={SparklesIcon} boxSize={3.5} />} mt={1} />
      <Box maxW="88%">
        <Box
          bg={msg.kind === 'fallback' || msg.kind === 'error' ? 'gold.50' : 'white'}
          border="1px solid"
          borderColor={msg.kind === 'fallback' || msg.kind === 'error' ? 'gold.100' : 'ink.100'}
          px={3.5}
          py={2.5}
          borderRadius="14px"
          borderTopLeftRadius="4px"
        >
          <RichText text={msg.text} />
          {msg.source && (
            <Text mt={2} fontSize="11px" color="ink.400">
              Source: {msg.source}
            </Text>
          )}
        </Box>
        {msg.suggestions?.length > 0 && (
          <Wrap mt={2} spacing={1.5}>
            {msg.suggestions.map((s) => (
              <WrapItem key={s}>
                <Button size="xs" variant="outline" colorScheme="brand" bg="white" fontWeight={500} borderRadius="full" onClick={() => onAsk(s)} whiteSpace="normal" h="auto" py={1.5} textAlign="left">
                  {s}
                </Button>
              </WrapItem>
            ))}
          </Wrap>
        )}
      </Box>
    </HStack>
  )
}

Message.propTypes = { msg: PropTypes.object.isRequired, onAsk: PropTypes.func.isRequired }

function ChatPanel({ autoFocus = false }) {
  const [messages, setMessages] = useState(memory)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef(null)

  useEffect(() => {
    memory = messages
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, busy])

  const ask = async (q) => {
    const text = String(q || input).trim()
    if (!text || busy) return
    setInput('')
    setMessages((m) => [...m, { role: 'user', text }])
    setBusy(true)
    const started = Date.now()
    const res = await answer(text)
    // small pause so the reply doesn't flash in
    await new Promise((r) => setTimeout(r, Math.max(0, 350 - (Date.now() - started))))
    setMessages((m) => [...m, { role: 'bot', ...res }])
    setBusy(false)
  }

  const reset = () => setMessages([WELCOME])

  return (
    <Flex direction="column" h="full" minH={0}>
      <Box flex="1" overflowY="auto" px={4} py={4} bg="#f7f9f9">
        <Flex direction="column" gap={4}>
          {messages.map((m, i) => (
            <Message key={i} msg={m} onAsk={ask} />
          ))}
          {busy && <TypingDots />}
          <div ref={endRef} />
        </Flex>
      </Box>
      <Box borderTop="1px solid" borderColor="ink.100" p={3} bg="white">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            ask()
          }}
        >
          <HStack>
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question…"
              autoFocus={autoFocus}
              borderRadius="full"
              bg="ink.50"
              border="none"
              _focus={{ bg: 'white', boxShadow: 'outline' }}
              aria-label="Your question"
            />
            <IconButton type="submit" aria-label="Send" icon={<Icon as={PaperAirplaneIcon} boxSize={4} />} borderRadius="full" isDisabled={!input.trim() || busy} />
          </HStack>
        </form>
        <HStack justify="space-between" mt={2} px={1}>
          <Text fontSize="11px" color="ink.400">
            Answers come from the library FAQ, the monthly report, live gate data and the library catalogue.
          </Text>
          <Button size="xs" variant="link" colorScheme="gray" onClick={reset}>
            Clear
          </Button>
        </HStack>
      </Box>
    </Flex>
  )
}

ChatPanel.propTypes = { autoFocus: PropTypes.bool }

export default ChatPanel

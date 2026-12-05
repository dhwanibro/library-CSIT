import { useState, useRef, useEffect } from 'react';
import PageHeader from '../components/layout/PageHeader';
import {
  Box,
  HStack,
  Button,
  IconButton,
  Text,
  VStack,
  Input,
  Tabs,
  TabList,
  Tab,
  TabPanels,
  TabPanel,
  Badge,
  useColorModeValue,
  Flex,
  Tooltip,
  useToast,
  Spinner,
} from '@chakra-ui/react';
import { ChatBubbleLeftRightIcon, PaperAirplaneIcon, SparklesIcon, XMarkIcon, MinusIcon } from '@heroicons/react/24/outline';
import LiveData from './library/LiveData';
import FootfallDashboard from './library/FootfallDashboard';
import chatbotService from '../services/chatbotService';

function LibraryManagement() {
  const [activeTab, setActiveTab] = useState(0);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [messages, setMessages] = useState([
    { type: 'ai', text: 'Hello! I\'m LibraryAssistant, your AI-powered analytics bot. Ask me anything about footfall data, peak hours, top users, or library statistics!' }
  ]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isChatbotAvailable, setIsChatbotAvailable] = useState(true);
  const toast = useToast();
  
  // Chat bubble position and size state
  const [chatPosition, setChatPosition] = useState({ x: window.innerWidth - 420, y: window.innerHeight - 580 });
  const [chatSize, setChatSize] = useState({ width: 380, height: 550 });
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isMinimized, setIsMinimized] = useState(false);
  const chatRef = useRef(null);
  const messagesEndRef = useRef(null);

  const bgColor = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.600');
  const tabBg = useColorModeValue('gray.50', 'gray.700');
  const tabSelectedBg = useColorModeValue('#304945', '#304945');
  const tabSelectedColor = useColorModeValue('white', 'white');
  const mainBgColor = useColorModeValue('gray.50', 'gray.900');
  const inputBgColor = useColorModeValue('gray.50', 'gray.800');

  // Initialize chatbot session only when chat is opened
  useEffect(() => {
    if (!isChatOpen) return; // Only init when chat is opened
    
    const initChatbot = async () => {
      try {
        await chatbotService.startNewSession();
        const isHealthy = await chatbotService.checkHealth();
        setIsChatbotAvailable(isHealthy);
        
        if (!isHealthy) {
          toast({
            title: 'Chatbot Unavailable',
            description: 'The AI assistant is currently offline. Some features may be limited.',
            status: 'warning',
            duration: 5000,
            isClosable: true,
          });
        }
      } catch (error) {
        console.error('Failed to initialize chatbot:', error);
        setIsChatbotAvailable(false);
      }
    };
    
    initChatbot();
  }, [isChatOpen, toast]); // Only run when chat opens

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async () => {
    if (!inputMessage.trim()) return;
    
    const userMessage = inputMessage.trim();
    
    // Add user message immediately
    setMessages(prev => [...prev, { type: 'user', text: userMessage }]);
    setInputMessage('');
    setIsLoading(true);

    try {
      // Get response from chatbot
      const response = await chatbotService.sendMessage(userMessage);
      
      // Add AI response
      setMessages(prev => [...prev, { type: 'ai', text: response }]);
      
    } catch (error) {
      console.error('Chat error:', error);
      
      // Add error message
      setMessages(prev => [...prev, { 
        type: 'error', 
        text: error.message || 'Sorry, I encountered an error. Please try again.' 
      }]);
      
      toast({
        title: 'Error',
        description: error.message || 'Failed to get response from chatbot',
        status: 'error',
        duration: 4000,
        isClosable: true,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleNewChat = async () => {
    setIsLoading(true);
    try {
      await chatbotService.resetSession();
      setMessages([
        { type: 'ai', text: 'Hello! I\'m LibraryAssistant, your AI-powered analytics bot. Ask me anything about footfall data, peak hours, top users, or library statistics!' }
      ]);
      
      toast({
        title: 'New Chat Started',
        description: 'Previous conversation has been cleared.',
        status: 'success',
        duration: 2000,
        isClosable: true,
      });
    } catch (error) {
      console.error('Error starting new chat:', error);
      toast({
        title: 'Error',
        description: 'Failed to start new chat',
        status: 'error',
        duration: 3000,
        isClosable: true,
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Dragging handlers
  const handleMouseDownHeader = (e) => {
    if (e.target.closest('.chat-controls')) return; // Don't drag when clicking controls
    setIsDragging(true);
    setDragOffset({
      x: e.clientX - chatPosition.x,
      y: e.clientY - chatPosition.y
    });
  };

  const handleMouseMove = (e) => {
    if (isDragging) {
      // Throttle position updates
      requestAnimationFrame(() => {
        setChatPosition({
          x: Math.max(0, Math.min(window.innerWidth - chatSize.width, e.clientX - dragOffset.x)),
          y: Math.max(0, Math.min(window.innerHeight - (isMinimized ? 60 : chatSize.height), e.clientY - dragOffset.y))
        });
      });
    } else if (isResizing) {
      requestAnimationFrame(() => {
        const newWidth = Math.max(320, Math.min(600, e.clientX - chatPosition.x + 10));
        const newHeight = Math.max(400, Math.min(700, e.clientY - chatPosition.y + 10));
        setChatSize({ width: newWidth, height: newHeight });
      });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    setIsResizing(false);
  };

  // Resizing handlers
  const handleMouseDownResize = (e) => {
    e.stopPropagation();
    setIsResizing(true);
  };

    // Event listeners for global mouse events (optimized with passive option)
  useEffect(() => {
    if (isDragging || isResizing) {
      const options = { passive: true }; // Improves scroll performance
      window.addEventListener('mousemove', handleMouseMove, options);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, isResizing, dragOffset, chatPosition, chatSize, isMinimized]); // Add dependencies

  const toggleMinimize = () => {
    setIsMinimized(!isMinimized);
  };

  return (
    <Box p={8} minH="100vh" bg={mainBgColor}>
      <PageHeader
        title="FLAME Library Analytics"
        description="Real-time library footfall tracking and analytics"
      />

      {/* Navigation Tabs */}
      <Box mt={6} bg={bgColor} borderRadius="xl" border="1px solid" borderColor={borderColor} p={4} shadow="sm">
        <Tabs 
          index={activeTab} 
          onChange={setActiveTab}
          variant="soft-rounded"
          colorScheme="green"
        >
          <TabList>
            <Tab 
              _selected={{ bg: tabSelectedBg, color: tabSelectedColor }}
              fontWeight="semibold"
              mr={2}
            >
              📊 Live Data
            </Tab>
            <Tab 
              _selected={{ bg: tabSelectedBg, color: tabSelectedColor }}
              fontWeight="semibold"
            >
              📈 Footfall Data
            </Tab>
          </TabList>

          <TabPanels>
            <TabPanel px={0}>
              <LiveData />
            </TabPanel>
            <TabPanel px={0}>
              <FootfallDashboard />
            </TabPanel>
          </TabPanels>
        </Tabs>
      </Box>

      {/* AI Assistant Bubble Button */}
      {!isChatOpen && (
        <Box
          position="fixed"
          bottom="30px"
          right="30px"
          zIndex={1000}
        >
          <Tooltip label="AI Assistant" placement="left">
            <IconButton
              icon={<SparklesIcon width="28px" height="28px" />}
              isRound
              size="lg"
              onClick={() => setIsChatOpen(true)}
              aria-label="Open AI Assistant"
              bg="linear-gradient(135deg, #667eea 0%, #764ba2 100%)"
              color="white"
              shadow="2xl"
              _hover={{ 
                transform: 'scale(1.1)',
                shadow: '2xl',
              }}
              _active={{ transform: 'scale(0.95)' }}
              transition="all 0.2s"
              width="70px"
              height="70px"
            />
          </Tooltip>
          <Badge
            position="absolute"
            top="-2"
            right="-2"
            colorScheme="red"
            borderRadius="full"
            fontSize="0.7em"
            px={2}
          >
            AI
          </Badge>
        </Box>
      )}

      {/* Draggable & Resizable AI Chat Bubble */}
      {isChatOpen && (
        <Box
          ref={chatRef}
          position="fixed"
          left={`${chatPosition.x}px`}
          top={`${chatPosition.y}px`}
          width={`${chatSize.width}px`}
          height={isMinimized ? '60px' : `${chatSize.height}px`}
          bg={bgColor}
          borderRadius="xl"
          shadow="2xl"
          border="2px solid"
          borderColor="purple.500"
          overflow="hidden"
          zIndex={1000}
          transition="height 0.3s ease"
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
        >
          {/* Chat Header - Draggable */}
          <Box
            bg="linear-gradient(135deg, #667eea 0%, #764ba2 100%)"
            color="white"
            p={3}
            cursor={isDragging ? 'grabbing' : 'grab'}
            onMouseDown={handleMouseDownHeader}
            userSelect="none"
          >
            <HStack justify="space-between">
              <HStack spacing={2}>
                <SparklesIcon width="20px" height="20px" />
                <Text fontSize="sm" fontWeight="bold">AI Library Assistant</Text>
                <Badge colorScheme={isChatbotAvailable ? "green" : "red"} fontSize="xs">
                  {isChatbotAvailable ? "Online" : "Offline"}
                </Badge>
              </HStack>
              <HStack spacing={1} className="chat-controls">
                <Tooltip label="New Chat" placement="top">
                  <IconButton
                    icon={<ChatBubbleLeftRightIcon width="16px" height="16px" />}
                    size="xs"
                    variant="ghost"
                    color="white"
                    _hover={{ bg: 'whiteAlpha.300' }}
                    onClick={handleNewChat}
                    isLoading={isLoading}
                    aria-label="Start new chat"
                  />
                </Tooltip>
                <Tooltip label={isMinimized ? "Expand" : "Minimize"} placement="top">
                  <IconButton
                    icon={<MinusIcon width="16px" height="16px" />}
                    size="xs"
                    variant="ghost"
                    color="white"
                    _hover={{ bg: 'whiteAlpha.300' }}
                    onClick={toggleMinimize}
                    aria-label="Minimize chat"
                  />
                </Tooltip>
                <Tooltip label="Close" placement="top">
                  <IconButton
                    icon={<XMarkIcon width="16px" height="16px" />}
                    size="xs"
                    variant="ghost"
                    color="white"
                    _hover={{ bg: 'whiteAlpha.300' }}
                    onClick={() => setIsChatOpen(false)}
                    aria-label="Close chat"
                  />
                </Tooltip>
              </HStack>
            </HStack>
          </Box>

          {/* Chat Body */}
          {!isMinimized && (
            <>
              {/* Messages Area */}
              <Box
                h={`${chatSize.height - 140}px`}
                overflowY="auto"
                p={4}
                bg={inputBgColor}
                sx={{
                  '&::-webkit-scrollbar': {
                    width: '6px',
                  },
                  '&::-webkit-scrollbar-track': {
                    background: '#f1f1f1',
                    borderRadius: '10px',
                  },
                  '&::-webkit-scrollbar-thumb': {
                    background: '#888',
                    borderRadius: '10px',
                  },
                  '&::-webkit-scrollbar-thumb:hover': {
                    background: '#555',
                  },
                }}
              >
                <VStack spacing={3} align="stretch">
                  {messages.map((msg, idx) => (
                    <Flex
                      key={idx}
                      justify={msg.type === 'user' ? 'flex-end' : 'flex-start'}
                    >
                      <Box
                        maxW="75%"
                        bg={
                          msg.type === 'user' ? '#667eea' : 
                          msg.type === 'error' ? 'red.50' : 
                          'white'
                        }
                        color={
                          msg.type === 'user' ? 'white' : 
                          msg.type === 'error' ? 'red.700' : 
                          'gray.800'
                        }
                        px={3}
                        py={2}
                        borderRadius="lg"
                        shadow="sm"
                        border={msg.type !== 'user' ? '1px solid' : 'none'}
                        borderColor={
                          msg.type === 'error' ? 'red.200' : 
                          msg.type === 'ai' ? 'gray.200' : 
                          'transparent'
                        }
                        fontSize="sm"
                        whiteSpace="pre-wrap"
                      >
                        <Text>{msg.text}</Text>
                      </Box>
                    </Flex>
                  ))}
                  {isLoading && (
                    <Flex justify="flex-start">
                      <Box
                        bg="white"
                        px={3}
                        py={2}
                        borderRadius="lg"
                        shadow="sm"
                        border="1px solid"
                        borderColor="gray.200"
                      >
                        <HStack spacing={2}>
                          <Spinner size="sm" color="purple.500" />
                          <Text fontSize="sm" color="gray.600">Analyzing...</Text>
                        </HStack>
                      </Box>
                    </Flex>
                  )}
                  <div ref={messagesEndRef} />
                </VStack>
              </Box>

              {/* Input Area */}
              <HStack 
                p={3} 
                bg={bgColor} 
                borderTop="1px solid" 
                borderColor={borderColor}
                spacing={2}
              >
                <Input
                  placeholder={isChatbotAvailable ? "Ask about library stats..." : "Chatbot offline"}
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && !isLoading && handleSendMessage()}
                  size="sm"
                  borderRadius="full"
                  focusBorderColor="purple.500"
                  fontSize="sm"
                  isDisabled={isLoading || !isChatbotAvailable}
                />
                <IconButton
                  icon={<PaperAirplaneIcon width="16px" height="16px" />}
                  aria-label="Send message"
                  onClick={handleSendMessage}
                  size="sm"
                  borderRadius="full"
                  bg="linear-gradient(135deg, #667eea 0%, #764ba2 100%)"
                  color="white"
                  _hover={{ opacity: 0.9 }}
                  isDisabled={!inputMessage.trim() || isLoading || !isChatbotAvailable}
                  isLoading={isLoading}
                />
              </HStack>
            </>
          )}

          {/* Resize Handle */}
          {!isMinimized && (
            <Box
              position="absolute"
              bottom="0"
              right="0"
              width="20px"
              height="20px"
              cursor="nwse-resize"
              onMouseDown={handleMouseDownResize}
              _hover={{ opacity: 0.7 }}
            >
              <Box
                position="absolute"
                bottom="2px"
                right="2px"
                width="0"
                height="0"
                borderStyle="solid"
                borderWidth="0 0 12px 12px"
                borderColor="transparent transparent purple.400 transparent"
              />
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}

export default LibraryManagement;
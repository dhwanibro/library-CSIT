import { useState, useEffect } from 'react';
import {
  Box,
  SimpleGrid,
  Card,
  CardBody,
  CardHeader,
  Text,
  VStack,
  HStack,
  Badge,
  Avatar,
  Divider,
  Icon,
  useColorModeValue,
  Stat,
  StatLabel,
  StatNumber,
  StatHelpText,
  Grid,
  GridItem,
  Flex,
  Progress,
  Spinner,
  useToast,
  Input,
  Button,
  NumberInput,
  NumberInputField,
  NumberInputStepper,
  NumberIncrementStepper,
  NumberDecrementStepper,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalCloseButton,
  useDisclosure,
} from '@chakra-ui/react';
import {
  UserGroupIcon,
  ClockIcon,
  AcademicCapIcon,
  UserIcon,
  ArrowTrendingUpIcon,
} from '@heroicons/react/24/outline';
import { libraryService } from '../../services/libraryService';

function StatCard({ title, value, icon, color, subtitle, showLiveIndicator, onEdit, isEditable }) {
  const bgColor = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.600');

  return (
    <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="sm">
      <CardBody>
        <HStack spacing={4}>
          <Box p={3} bg={`${color}.50`} borderRadius="lg">
            <Icon as={icon} boxSize={6} color={`${color}.500`} />
          </Box>
          <Box flex={1}>
            <HStack spacing={2} align="center" justify="space-between">
              <HStack spacing={2}>
                <Text fontSize="sm" color="gray.500" fontWeight="medium">{title}</Text>
                {showLiveIndicator && (
                  <Box
                    width="10px"
                    height="10px"
                    borderRadius="full"
                    bg="green.500"
                  />
                )}
              </HStack>
              {isEditable && onEdit && (
                <Button 
                  size="xs" 
                  variant="ghost" 
                  colorScheme={color}
                  onClick={onEdit}
                  leftIcon={<Text fontSize="xs">✏️</Text>}
                >
                  Edit
                </Button>
              )}
            </HStack>
            <Box fontSize="2xl" fontWeight="bold" color={`${color}.600`}>{value}</Box>
            {subtitle && <Text fontSize="xs" color="gray.500">{subtitle}</Text>}
          </Box>
        </HStack>
      </CardBody>
    </Card>
  );
}

function LiveData() {
  const bgColor = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.600');
  const cardBg = useColorModeValue('gray.50', 'gray.700');
  const hoverBg = useColorModeValue('gray.100', 'gray.600');
  const toast = useToast();

  // Helper function to format minutes to hours and minutes
  const formatDuration = (minutes) => {
    const totalMinutes = parseFloat(minutes) || 0;
    const hours = Math.floor(totalMinutes / 60);
    const mins = Math.round(totalMinutes % 60);
    return `${hours}h ${mins}min`;
  };

  // Live count from API
  const [liveCount, setLiveCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  
  // All data states
  const [currentHourCount, setCurrentHourCount] = useState(0);
  const [peakCount, setPeakCount] = useState(0);
  const [peakTime, setPeakTime] = useState('N/A');
  const [avgDuration, setAvgDuration] = useState('0.0');
  const [batchWiseData, setBatchWiseData] = useState([]);
  const [latestUsers, setLatestUsers] = useState([]);
  const [hourlyData, setHourlyData] = useState([]);
  const [durationData, setDurationData] = useState([]);
  const [maleCount, setMaleCount] = useState(0);
  const [femaleCount, setFemaleCount] = useState(0);
  const [malePercentage, setMalePercentage] = useState(0);
  const [femalePercentage, setFemalePercentage] = useState(0);
  const [durationStats, setDurationStats] = useState({
    avg_duration_formatted: '0.0',
    most_common_duration: 'N/A',
    max_duration_formatted: '0.0',
    total_tracked: 0
  });

  // Database Access state
  const [databaseAccess, setDatabaseAccess] = useState(0);
  const [databaseAccessInput, setDatabaseAccessInput] = useState('0');
  const [isSavingDbAccess, setIsSavingDbAccess] = useState(false);
  const { isOpen: isDbAccessOpen, onOpen: onDbAccessOpen, onClose: onDbAccessClose } = useDisclosure();

  // Color mapping for batches
  const batchColors = {
    'UGLE2024': 'blue',
    'UGLE2023': 'green',
    'UGLE2022': 'purple',
    'UGLE2025': 'orange',
    'PGB2024': 'pink',
    'PGB2025': 'cyan',
    'PGC2025': 'red',
    'UGDES2024': 'teal',
    'PHD': 'red',
    'Staff': 'gray',
    'PSA': 'yellow',
    'FSP2025': 'purple',
    'RA-TA-INTERN': 'orange'
  };

  // Color mapping for duration buckets
  const durationColors = {
    '< 1 hour': { color: 'blue', icon: '🕐' },
    '1-2 hours': { color: 'green', icon: '🕑' },
    '2-3 hours': { color: 'purple', icon: '🕒' },
    '3-4 hours': { color: 'orange', icon: '🕓' },
    '4-5 hours': { color: 'pink', icon: '🕔' },
    '5-6 hours': { color: 'cyan', icon: '🕕' },
    '> 6 hours': { color: 'red', icon: '🕖' }
  };

  // Fetch all dashboard data
  useEffect(() => {
    let isFirstLoad = true;
    
    const fetchAllData = async () => {
      try {
        if (isFirstLoad) {
          setIsLoading(true);
        }
        
        // Fetch live occupancy
        const occupancyData = await libraryService.getLiveOccupancy();
        setLiveCount(occupancyData.currently_active || 0);
        setAvgDuration(occupancyData.avg_duration_minutes || '0.0');

        // Fetch current hour
        const currentHourData = await libraryService.getCurrentHour();
        setCurrentHourCount(currentHourData.current_hour_count || 0);

        // Fetch peak hour
        const peakHourData = await libraryService.getPeakHour();
        setPeakCount(peakHourData.peak_count || 0);
        setPeakTime(peakHourData.peak_time || 'N/A');

        // Fetch batch-wise count
        const batchData = await libraryService.getBatchLiveCount();
        const formattedBatchData = batchData.map(item => ({
          batch: item.batch,
          count: item.total_count || 0,
          male: item.male_count || 0,
          female: item.female_count || 0,
          color: batchColors[item.batch] || 'gray'
        }));
        setBatchWiseData(formattedBatchData);

        // Fetch latest entries (all active sessions)
        const latestData = await libraryService.getLatestEntries();
        const formattedLatest = latestData.map(item => ({
          name: item.person_name,
          rollNo: item.employee_code,
          batch: item.batch,
          gender: item.gender,
          timeInLibrary: `${item.minutes_in_library} min`,
          punchInTime: item.entry_time_formatted,
          department: item.department_name || item.department || 'N/A'
        }));
        setLatestUsers(formattedLatest);

        // Fetch hourly entries
        const hourlyEntries = await libraryService.getHourlyEntries();
        const formattedHourly = hourlyEntries.map(item => ({
          hour: item.hour_label,
          count: item.entry_count
        }));
        setHourlyData(formattedHourly);

        // Fetch duration distribution
        const durationDist = await libraryService.getDurationDistribution();
        const formattedDuration = durationDist.map(item => {
          const colorData = durationColors[item.duration_bucket] || { color: 'gray', icon: '⏱️' };
          return {
            duration: item.duration_bucket,
            count: item.student_count,
            percentage: Math.round(item.percentage || 0),
            color: colorData.color,
            icon: colorData.icon
          };
        });
        setDurationData(formattedDuration);

        // Fetch gender distribution
        const genderDist = await libraryService.getGenderDistribution();
        const maleData = genderDist.find(g => g.gender === 'Male') || { count: 0, percentage: 0 };
        const femaleData = genderDist.find(g => g.gender === 'Female') || { count: 0, percentage: 0 };
        setMaleCount(maleData.count);
        setFemaleCount(femaleData.count);
        setMalePercentage(parseFloat(maleData.percentage || 0));
        setFemalePercentage(parseFloat(femaleData.percentage || 0));

        // Fetch duration statistics
        const durationStatsData = await libraryService.getDurationStatistics();
        setDurationStats(durationStatsData);

        // Fetch database access for today
        const today = new Date().toISOString().split('T')[0];
        try {
          const dbAccessData = await libraryService.getDatabaseAccess({ date: today });
          const count = dbAccessData.access_count || 0;
          setDatabaseAccess(count);
          setDatabaseAccessInput(count.toString());
        } catch (error) {
          console.error('Failed to fetch database access:', error);
          setDatabaseAccess(0);
          setDatabaseAccessInput('0');
        }

        setLastUpdated(new Date());
        if (isFirstLoad) {
          setIsLoading(false);
          isFirstLoad = false;
        }

      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
        if (isFirstLoad) {
          toast({
            title: 'Failed to load dashboard data',
            description: 'Some features may show limited data',
            status: 'warning',
            duration: 3000,
            isClosable: true,
          });
          setIsLoading(false);
          isFirstLoad = false;
        }
      }
    };

    // Initial fetch
    fetchAllData();

    // Auto-refresh every 30 seconds
    const interval = setInterval(fetchAllData, 30000);

    return () => clearInterval(interval);
  }, []); // Empty dependency array - only run once on mount

  // Handle database access save
  const handleSaveDatabaseAccess = async () => {
    try {
      setIsSavingDbAccess(true);
      const count = parseInt(databaseAccessInput) || 0;
      const today = new Date().toISOString().split('T')[0];
      
      await libraryService.saveDatabaseAccess(today, count);
      setDatabaseAccess(count);
      onDbAccessClose();
      
      toast({
        title: 'Database Access Saved',
        description: `Count updated to ${count}`,
        status: 'success',
        duration: 3000,
        isClosable: true,
      });
    } catch (error) {
      console.error('Failed to save database access:', error);
      toast({
        title: 'Save Failed',
        description: error.message || 'Failed to save database access count',
        status: 'error',
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsSavingDbAccess(false);
    }
  };

  const handleOpenDbAccessEdit = () => {
    setDatabaseAccessInput(databaseAccess.toString());
    onDbAccessOpen();
  };

  return (
    <Box mt={6}>
      {/* Live Count Overview */}
      <SimpleGrid columns={{ base: 1, sm: 2, md: 3, lg: 4, xl: 5 }} spacing={6} mb={6}>
        <StatCard
          title="Total Live Count"
          value={isLoading ? <Spinner size="sm" /> : liveCount}
          icon={UserGroupIcon}
          color="blue"
          subtitle={lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : "Currently in library"}
          showLiveIndicator={!isLoading}
        />
        <StatCard
          title="Current Hour"
          value={isLoading ? <Spinner size="sm" /> : currentHourCount}
          icon={ClockIcon}
          color="green"
          subtitle="Entries this hour"
        />
        <StatCard
          title="Peak Today"
          value={isLoading ? <Spinner size="sm" /> : peakCount}
          icon={ArrowTrendingUpIcon}
          color="purple"
          subtitle={`At ${peakTime}`}
        />
        <StatCard
          title="Average Duration"
          value={isLoading ? <Spinner size="sm" /> : formatDuration(avgDuration)}
          icon={ClockIcon}
          color="orange"
          subtitle="Today's average"
        />
        <StatCard
          title="Database Access"
          value={isLoading ? <Spinner size="sm" /> : databaseAccess}
          icon={AcademicCapIcon}
          color="teal"
          subtitle="Site visits today"
          isEditable={true}
          onEdit={handleOpenDbAccessEdit}
        />
      </SimpleGrid>

      <Grid templateColumns={{ base: '1fr', lg: '2fr 1fr' }} gap={6} mb={6}>
        {/* Batch-wise Live Count */}
        <GridItem>
          <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="sm" h="700px">
            <CardHeader pb={3}>
              <HStack justify="space-between">
                <Text fontSize="md" fontWeight="bold">📚 Batch-wise Live Count</Text>
                <Badge colorScheme="green" fontSize="xs">Live</Badge>
              </HStack>
            </CardHeader>
            <CardBody pt={0} h="calc(100% - 60px)" overflowY="auto" sx={{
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
            }}>
              <VStack spacing={3} align="stretch">
                {batchWiseData.map((item, idx) => (
                  <Box key={idx}>
                    <HStack justify="space-between" mb={2}>
                      <HStack>
                        <Badge colorScheme={item.color} fontSize="sm" px={3} py={1}>
                          {item.batch}
                        </Badge>
                        <Text fontWeight="semibold" fontSize="sm">{item.count} members</Text>
                      </HStack>
                      <HStack spacing={3}>
                        <Badge colorScheme="blue" variant="subtle" fontSize="xs">
                          👨 {item.male}
                        </Badge>
                        <Badge colorScheme="pink" variant="subtle" fontSize="xs">
                          👩 {item.female}
                        </Badge>
                      </HStack>
                    </HStack>
                    <Progress
                      value={(item.count / liveCount) * 100}
                      colorScheme={item.color}
                      size="sm"
                      borderRadius="full"
                    />
                    {idx < batchWiseData.length - 1 && <Divider mt={3} />}
                  </Box>
                ))}
              </VStack>
            </CardBody>
          </Card>
        </GridItem>

        {/* Latest User Entries - All Active Sessions */}
        <GridItem>
          <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="sm" h="700px">
            <CardHeader pb={3}>
              <HStack justify="space-between">
                <Text fontSize="md" fontWeight="bold">🆕 Active Sessions ({latestUsers.length})</Text>
                <Badge colorScheme="green" fontSize="xs">Live Updates</Badge>
              </HStack>
            </CardHeader>
            <CardBody pt={0} h="calc(100% - 60px)">
              <VStack 
                spacing={3} 
                align="stretch" 
                h="100%" 
                overflowY="auto"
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
                {latestUsers.map((user, idx) => (
                  <Box 
                    key={idx} 
                    bg={cardBg} 
                    p={3} 
                    borderRadius="lg"
                    border="1px solid"
                    borderColor={borderColor}
                    _hover={{ bg: hoverBg, transform: 'scale(1.01)' }}
                    transition="all 0.2s"
                  >
                    <HStack spacing={3} mb={2}>
                      <Avatar 
                        size="sm" 
                        name={user.name}
                        bg={user.gender === 'Female' ? 'pink.500' : 'blue.500'}
                      />
                      <VStack align="start" spacing={0} flex={1}>
                        <Text fontWeight="bold" fontSize="sm">{user.name}</Text>
                        <Text fontSize="xs" color="gray.500">{user.rollNo}</Text>
                      </VStack>
                      <Badge colorScheme="purple" fontSize="xs">⏱️ {user.timeInLibrary}</Badge>
                    </HStack>
                    <Divider my={2} />
                    <HStack spacing={4} justify="space-between" mb={2}>
                      <HStack spacing={2}>
                        <Text fontSize="xs" color="gray.500">Batch:</Text>
                        <Badge colorScheme="blue" fontSize="xs">{user.batch}</Badge>
                      </HStack>
                      <HStack spacing={2}>
                        <Text fontSize="xs" color="gray.500">Gender:</Text>
                        <Badge colorScheme={user.gender === 'Female' ? 'pink' : 'blue'} fontSize="xs">
                          {user.gender === 'Female' ? '👩' : '👨'}
                        </Badge>
                      </HStack>
                    </HStack>
                    <HStack spacing={2}>
                      <Text fontSize="xs" color="gray.500">Punch In:</Text>
                      <Badge colorScheme="green" fontSize="xs">🕐 {user.punchInTime}</Badge>
                    </HStack>
                  </Box>
                ))}
              </VStack>
            </CardBody>
          </Card>
        </GridItem>
      </Grid>

      {/* Hourly Live Count */}
      <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="sm">
        <CardHeader>
          <HStack justify="space-between">
            <Text fontSize="md" fontWeight="bold">⏰ Hourly Entry Count (Today)</Text>
            <Badge colorScheme="purple" fontSize="xs">8 AM - 12 AM</Badge>
          </HStack>
        </CardHeader>
        <CardBody>
          <Flex
            overflowX="auto"
            gap={4}
            pb={2}
            sx={{
              '&::-webkit-scrollbar': {
                height: '8px',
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
            {hourlyData.map((item, idx) => (
              <Card 
                key={idx} 
                bg={cardBg} 
                border="1px solid" 
                borderColor={borderColor}
                minW="110px"
                flex="0 0 auto"
              >
                <CardBody textAlign="center" py={3} px={2}>
                  <Text fontSize="xs" color="gray.500" mb={1}>{item.hour}</Text>
                  <Text fontSize="xl" fontWeight="bold" color="purple.500">{item.count}</Text>
                  <Text fontSize="xs" color="gray.400">entries</Text>
                </CardBody>
              </Card>
            ))}
          </Flex>
        </CardBody>
      </Card>

      {/* Duration-based Student Count */}
      <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="sm" mt={6}>
        <CardHeader>
          <HStack justify="space-between">
            <Text fontSize="md" fontWeight="bold">⏱️ Members by Duration in Library</Text>
            <Badge colorScheme="blue" fontSize="xs">Current Session</Badge>
          </HStack>
        </CardHeader>
        <CardBody>
          <SimpleGrid columns={{ base: 1, md: 2, lg: 4 }} spacing={4}>
            {durationData.map((item, idx) => (
              <Card 
                key={idx} 
                bg={cardBg} 
                border="2px solid" 
                borderColor={`${item.color}.200`}
                shadow="sm"
                _hover={{ 
                  transform: 'translateY(-4px)', 
                  shadow: 'lg',
                  borderColor: `${item.color}.400`
                }}
                transition="all 0.3s"
              >
                <CardBody py={4}>
                  <VStack spacing={2}>
                    <Text fontSize="2xl">{item.icon}</Text>
                    <Text fontSize="xs" fontWeight="bold" color="gray.600" textAlign="center">
                      {item.duration}
                    </Text>
                    <Text fontSize="2xl" fontWeight="bold" color={`${item.color}.500`}>
                      {item.count}
                    </Text>
                    <Text fontSize="xs" color="gray.500">members</Text>
                    <Progress 
                      value={item.percentage} 
                      colorScheme={item.color} 
                      size="sm" 
                      borderRadius="full" 
                      w="100%"
                    />
                    <Text fontSize="xs" color="gray.400">{item.percentage}% of total</Text>
                  </VStack>
                </CardBody>
              </Card>
            ))}
          </SimpleGrid>
          
          {/* Summary Stats */}
          <Box mt={6} p={4} bg={cardBg} borderRadius="lg">
            <SimpleGrid columns={{ base: 2, md: 4 }} spacing={4} textAlign="center">
              <Box>
                <Text fontSize="xs" color="gray.500">Avg Duration</Text>
                <Text fontSize="lg" fontWeight="bold" color="purple.500">{formatDuration(durationStats.avg_duration_minutes || 0)}</Text>
              </Box>
              <Box>
                <Text fontSize="xs" color="gray.500">Most Common</Text>
                <Text fontSize="lg" fontWeight="bold" color="green.500">{durationStats.most_common_duration}</Text>
              </Box>
              <Box>
                <Text fontSize="xs" color="gray.500">Longest Stay</Text>
                <Text fontSize="lg" fontWeight="bold" color="red.500">{formatDuration(durationStats.max_duration_minutes || 0)}</Text>
              </Box>
              <Box>
                <Text fontSize="xs" color="gray.500">Total Tracked</Text>
                <Text fontSize="lg" fontWeight="bold" color="blue.500">{durationStats.total_tracked}</Text>
              </Box>
            </SimpleGrid>
          </Box>
        </CardBody>
      </Card>

      {/* Gender-wise Summary */}
      <SimpleGrid columns={{ base: 1, md: 2 }} spacing={6} mt={6}>
        <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="sm">
          <CardHeader>
            <Text fontSize="md" fontWeight="bold">👨 Male Members</Text>
          </CardHeader>
          <CardBody>
            <Stat>
              <StatNumber color="blue.500" fontSize="3xl">{maleCount}</StatNumber>
              <StatHelpText fontSize="sm">{malePercentage.toFixed(1)}% of total count</StatHelpText>
              <Progress value={malePercentage} colorScheme="blue" size="lg" borderRadius="full" mt={3} />
            </Stat>
          </CardBody>
        </Card>

        <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="sm">
          <CardHeader>
            <Text fontSize="md" fontWeight="bold">👩 Female Members</Text>
          </CardHeader>
          <CardBody>
            <Stat>
              <StatNumber color="pink.500" fontSize="3xl">{femaleCount}</StatNumber>
              <StatHelpText fontSize="sm">{femalePercentage.toFixed(1)}% of total count</StatHelpText>
              <Progress value={femalePercentage} colorScheme="pink" size="lg" borderRadius="full" mt={3} />
            </Stat>
          </CardBody>
        </Card>
      </SimpleGrid>

      {/* Database Access Edit Modal */}
      <Modal isOpen={isDbAccessOpen} onClose={onDbAccessClose}>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Edit Database Access</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <VStack spacing={4} align="stretch">
              <Text fontSize="sm" color="gray.600">
                Enter the database/site access count for today ({new Date().toLocaleDateString()})
              </Text>
              <NumberInput 
                value={databaseAccessInput} 
                onChange={(valueString) => setDatabaseAccessInput(valueString)}
                min={0}
                max={999999}
              >
                <NumberInputField placeholder="Enter count" />
                <NumberInputStepper>
                  <NumberIncrementStepper />
                  <NumberDecrementStepper />
                </NumberInputStepper>
              </NumberInput>
            </VStack>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" mr={3} onClick={onDbAccessClose}>
              Cancel
            </Button>
            <Button 
              colorScheme="teal" 
              onClick={handleSaveDatabaseAccess}
              isLoading={isSavingDbAccess}
              loadingText="Saving..."
            >
              Save
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </Box>
  );
}

export default LiveData;

import { useState } from 'react';
import {
  Box,
  Card,
  CardHeader,
  CardBody,
  Text,
  VStack,
  HStack,
  Badge,
  SimpleGrid,
  Progress,
  useColorModeValue,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Icon,
  Avatar,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  Button,
  useDisclosure,
} from '@chakra-ui/react';
import {
  ClockIcon,
  TrophyIcon,
  ArrowDownTrayIcon,
  EyeIcon,
  TableCellsIcon,
  DocumentTextIcon,
  ChartBarIcon,
} from '@heroicons/react/24/outline';
import ReportPreviewModal from '../reports/ReportPreviewModal';

/**
 * FootfallAnalytics - Displays top users, duration breakdown, batch distribution, and reports
 * Props: topUsersData, durationData, batchData, filterPeriod, selectedMonth, selectedYear, selectedDate, selectedBatch, selectedGender, months
 */
function FootfallAnalytics({ 
  topUsersData, 
  durationData, 
  batchData,
  filterPeriod,
  selectedMonth,
  selectedYear,
  selectedDate,
  selectedBatch,
  selectedGender,
  months,
  reportFilters,
}) {
  const bgColor = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.600');
  const cardBg = useColorModeValue('gray.50', 'gray.700');
  const textColor = useColorModeValue('gray.900', 'white');
  const labelColor = useColorModeValue('gray.700', 'gray.200');
  const subtleTextColor = useColorModeValue('gray.600', 'gray.400');

  const { isOpen: isReportOpen, onOpen: onReportOpen, onClose: onReportClose } = useDisclosure();
  const [reportType, setReportType] = useState('');

  console.log('📋 FootfallAnalytics received props:', { 
    topUsersCount: topUsersData?.length,
    durationDataCount: durationData?.length,
    batchDataCount: batchData?.length,
    batchDataSample: batchData?.[0]
  });

  // Process batch data
  const batchColors = ['blue', 'green', 'purple', 'orange', 'pink', 'cyan', 'red', 'teal', 'yellow', 'indigo'];
  const displayBatchData = batchData && batchData.length > 0
    ? batchData.map((b, idx) => {
        const count = b.sessions || b.count || b.total_sessions || b.session_count || 0;
        const percentage = b.percentage || parseFloat(b.percentage_of_total) || 0;
        return {
          batch: b.batch || b.batch_name || b.name || 'Unknown',
          count: parseInt(count),
          percentage: parseFloat(percentage),
          color: batchColors[idx % batchColors.length]
        };
      })
    : [];

  console.log('📋 FootfallAnalytics displayBatchData:', displayBatchData);

  // Process top users data
  const colorScheme = ['yellow', 'gray', 'orange', 'blue', 'green', 'purple', 'orange', 'pink', 'cyan', 'teal'];
  const displayTopUsers = (topUsersData && topUsersData.length > 0)
    ? topUsersData.map((user, idx) => ({
        name: user.name || 'Unknown',
        rollNo: user.employee_code || user.roll_no || user.student_no || 'N/A',
        batch: user.batch || 'N/A',
        duration: user.duration || '0h 0m',
        visits: user.total_visits || 0,
        avgDurationMinutes: parseFloat(user.avg_duration_per_visit || user.avg_duration_minutes || 0),
        color: colorScheme[idx] || 'gray'
      }))
    : [];

  // Process duration data - ALWAYS show all buckets
  const allDurationBuckets = [
    '< 1 hour',
    '1-2 hours',
    '2-3 hours',
    '3-4 hours',
    '4-5 hours',
    '> 5 hours'
  ];

  const stayDurationData = allDurationBuckets.map(bucket => {
    // Find matching data from API
    const apiData = durationData?.find(d => 
      (d.duration_bucket || d.duration_range || d.duration) === bucket
    );
    
    return {
      duration: bucket,
      count: apiData?.count || 0,
      percentage: parseFloat(apiData?.percentage) || 0
    };
  });

  console.log('⏱️ Stay Duration Data:', stayDurationData);
  console.log('📊 Raw Duration Data from API:', durationData);

  // Opens the report preview for exactly the filters the dashboard is showing
  const handleDownloadReport = (format) => {
    if (format === 'Excel Full Data') {
      setReportType('excel-full');
    } else if (format === 'Excel Summary') {
      setReportType('excel-summary');
    } else if (format === 'PDF Summary') {
      setReportType('pdf');
    }
    
    onReportOpen();
  };

  const getMedalIcon = (index) => {
    if (index === 0) return '🥇';
    if (index === 1) return '🥈';
    if (index === 2) return '🥉';
    return `${index + 1}.`;
  };

  return (
    <>
      {/* Batch Distribution */}
      <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md" mb={6}>
        <CardHeader>
          <HStack justify="space-between">
            <VStack align="start" spacing={0}>
              <Text fontSize="md" fontWeight="bold">📚 Batch-wise Footfall Distribution</Text>
              <Text fontSize="xs" color="gray.500">Detailed breakdown by academic batch</Text>
            </VStack>
            <Badge colorScheme="blue">
              Total: {displayBatchData.reduce((sum, item) => sum + item.count, 0)}
            </Badge>
          </HStack>
        </CardHeader>
        <CardBody>
          <VStack spacing={4} align="stretch">
            {displayBatchData.map((item, idx) => (
              <Box key={idx}>
                <HStack justify="space-between" mb={2}>
                  <HStack spacing={3}>
                    <Badge colorScheme={item.color} fontSize="md" px={3} py={1} fontWeight="bold" minW="120px">
                      {item.batch}
                    </Badge>
                    <Text fontWeight="bold" fontSize="lg">{item.count} visits</Text>
                  </HStack>
                  <Text fontSize="sm" fontWeight="bold" color={`${item.color}.600`}>
                    {item.percentage}%
                  </Text>
                </HStack>
                <Progress
                  value={item.percentage}
                  colorScheme={item.color}
                  size="lg"
                  borderRadius="full"
                  hasStripe
                />
              </Box>
            ))}
          </VStack>
        </CardBody>
      </Card>

      {/* Stay Duration Analysis */}
      <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md" mb={6}>
        <CardHeader>
          <HStack justify="space-between">
            <VStack align="start" spacing={0}>
              <Text fontSize="md" fontWeight="bold">⏱️ Stay Duration Analysis</Text>
              <Text fontSize="xs" color="gray.500">How long students stay in the library</Text>
            </VStack>
            <VStack align="end" spacing={0}>
              <Text fontSize="xs" color="gray.500">Total Sessions</Text>
              <Text fontSize="md" fontWeight="bold" color="purple.600">
                {stayDurationData.reduce((sum, item) => sum + item.count, 0)}
              </Text>
            </VStack>
          </HStack>
        </CardHeader>
        <CardBody>
          <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} spacing={6}>
            {stayDurationData.map((item, idx) => (
              <Card 
                key={idx} 
                bg={cardBg} 
                border="2px solid" 
                borderColor={borderColor}
                _hover={{ 
                  shadow: 'lg', 
                  transform: 'translateY(-4px)',
                  borderColor: 'purple.400' 
                }}
                transition="all 0.3s"
              >
                <CardBody>
                  <VStack spacing={3}>
                    <Icon as={ClockIcon} boxSize={8} color="purple.500" />
                    <Text fontWeight="bold" fontSize="lg" color={labelColor}>
                      {item.duration}
                    </Text>
                    <Text fontSize="3xl" fontWeight="bold" color="purple.600">
                      {item.count}
                    </Text>
                    <HStack spacing={2}>
                      <Text fontSize="sm" fontWeight="medium" color="purple.600">
                        {item.percentage}%
                      </Text>
                      <Text fontSize="xs" color={subtleTextColor}>
                        of total
                      </Text>
                    </HStack>
                    <Progress
                      value={item.percentage}
                      colorScheme="purple"
                      size="sm"
                      borderRadius="full"
                      w="100%"
                      hasStripe
                      isAnimated
                    />
                  </VStack>
                </CardBody>
              </Card>
            ))}
          </SimpleGrid>

          {/* Duration Insights */}
          <Box mt={6} p={4} bg="purple.50" borderRadius="lg" border="1px solid" borderColor="purple.200">
            <HStack spacing={8} justify="space-around" flexWrap="wrap">
              <VStack>
                <Text fontSize="xs" color="gray.600" fontWeight="medium">MOST COMMON</Text>
                <Text fontSize="xl" fontWeight="bold" color="purple.600">1-2 hours</Text>
                <Badge colorScheme="purple" fontSize="xs">31% of visits</Badge>
              </VStack>
              <VStack>
                <Text fontSize="xs" color="gray.600" fontWeight="medium">AVERAGE DURATION</Text>
                <Text fontSize="xl" fontWeight="bold" color="purple.600">2h 45m</Text>
                <Badge colorScheme="green" fontSize="xs">Healthy engagement</Badge>
              </VStack>
              <VStack>
                <Text fontSize="xs" color="gray.600" fontWeight="medium">LONG SESSIONS</Text>
                <Text fontSize="xl" fontWeight="bold" color="purple.600">139</Text>
                <Badge colorScheme="orange" fontSize="xs">&gt; 3 hours</Badge>
              </VStack>
            </HStack>
          </Box>
        </CardBody>
      </Card>

      {/* Top 10 Users */}
      <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md" mb={6}>
        <CardHeader>
          <HStack justify="space-between" flexWrap="wrap" gap={4}>
            <VStack align="start" spacing={1}>
              <HStack>
                <Text fontSize="md" fontWeight="bold">🏆 Top 10 Users</Text>
                <Badge colorScheme="yellow" fontSize="xs">
                  <Icon as={TrophyIcon} boxSize={3} mr={1} />
                  Hall of Fame
                </Badge>
              </HStack>
              <Text fontSize="xs" color="gray.500">Based on total study hours</Text>
            </VStack>
            <HStack>
              <Badge colorScheme="blue" fontSize="xs">
                {displayTopUsers.reduce((sum, u) => sum + u.visits, 0)} visits
              </Badge>
            </HStack>
          </HStack>
        </CardHeader>
        <CardBody>
          <Box overflowX="auto">
            <Table variant="simple" size="sm">
              <Thead bg={cardBg}>
                <Tr>
                  <Th fontSize="xs">Rank</Th>
                  <Th fontSize="xs">Student Details</Th>
                  <Th fontSize="xs">Batch</Th>
                  <Th isNumeric fontSize="xs">Total Duration</Th>
                  <Th isNumeric fontSize="xs">Total Visits</Th>
                  <Th fontSize="xs">Avg per Visit</Th>
                </Tr>
              </Thead>
              <Tbody>
                {displayTopUsers.length === 0 && (
                  <Tr>
                    <Td colSpan={6} textAlign="center" color="gray.500" fontSize="sm" py={6}>
                      No visits recorded for this period.
                    </Td>
                  </Tr>
                )}
                {displayTopUsers.map((user, idx) => (
                  <Tr 
                    key={idx} 
                    bg={idx < 3 ? `${user.color}.50` : 'transparent'}
                    _hover={{ bg: idx < 3 ? `${user.color}.100` : 'gray.50' }}
                    transition="all 0.2s"
                  >
                    <Td>
                      <VStack spacing={0}>
                        <Text fontSize="xl" fontWeight="bold">
                          {getMedalIcon(idx)}
                        </Text>
                        {idx >= 3 && (
                          <Text fontSize="xs" fontWeight="bold" color="gray.500">
                            #{idx + 1}
                          </Text>
                        )}
                      </VStack>
                    </Td>
                    <Td>
                      <HStack spacing={3}>
                        <Avatar size="sm" name={user.name} bg={`${user.color}.500`} />
                        <VStack align="start" spacing={0}>
                          <Text fontWeight="bold" fontSize="sm">{user.name}</Text>
                          <Text fontSize="xs" color="gray.500">{user.rollNo}</Text>
                        </VStack>
                      </HStack>
                    </Td>
                    <Td>
                      <Badge colorScheme={user.color} fontSize="xs" px={2} py={1}>
                        {user.batch}
                      </Badge>
                    </Td>
                    <Td isNumeric>
                      <VStack spacing={0} align="end">
                        <Text fontWeight="bold" color="green.600" fontSize="md">
                          {user.duration}
                        </Text>
                        {idx === 0 && <Badge colorScheme="yellow" fontSize="xs">Highest</Badge>}
                      </VStack>
                    </Td>
                    <Td isNumeric>
                      <Badge colorScheme="blue" fontSize="sm" px={2} py={1}>
                        {user.visits}
                      </Badge>
                    </Td>
                    <Td>
                      <Text fontSize="xs" fontWeight="medium" color="purple.600">
                        {user.avgDurationMinutes > 0 
                          ? `${Math.floor(user.avgDurationMinutes / 60)}h ${Math.round(user.avgDurationMinutes % 60)}m`
                          : '0h 0m'
                        }
                      </Text>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </Box>

          {/* Top Users Summary */}
          {displayTopUsers.length > 0 && (
            <Box mt={6} p={4} bg="yellow.50" borderRadius="lg" border="1px solid" borderColor="yellow.200">
              <SimpleGrid columns={{ base: 1, md: 4 }} spacing={4}>
                <VStack>
                  <Icon as={TrophyIcon} boxSize={6} color="yellow.600" />
                  <Text fontSize="xs" color="gray.600" fontWeight="bold">TOP PERFORMER</Text>
                  <Text fontSize="md" fontWeight="bold" color="yellow.700">
                    {displayTopUsers[0].name}
                  </Text>
                  <Badge colorScheme="yellow">{displayTopUsers[0].duration}</Badge>
                </VStack>
                <VStack>
                  <Text fontSize="2xl">📚</Text>
                  <Text fontSize="xs" color="gray.600" fontWeight="bold">MOST VISITS</Text>
                  <Text fontSize="md" fontWeight="bold" color="blue.700">
                    {Math.max(...displayTopUsers.map(u => u.visits))} visits
                  </Text>
                  <Badge colorScheme="blue">Highest attendance</Badge>
                </VStack>
                <VStack>
                  <Text fontSize="2xl">⭐</Text>
                  <Text fontSize="xs" color="gray.600" fontWeight="bold">AVG TOP 10</Text>
                  <Text fontSize="md" fontWeight="bold" color="green.700">
                    {Math.round(displayTopUsers.reduce((sum, u) => {
                      const hours = parseInt(u.duration.match(/(\d+)h/)?.[1] || 0);
                      return sum + hours;
                    }, 0) / displayTopUsers.length)} hours
                  </Text>
                  <Badge colorScheme="green">Per student</Badge>
                </VStack>
                <VStack>
                  <Text fontSize="2xl">🎯</Text>
                  <Text fontSize="xs" color="gray.600" fontWeight="bold">CONSISTENCY</Text>
                  <Text fontSize="md" fontWeight="bold" color="purple.700">
                    {Math.round(displayTopUsers.reduce((sum, u) => sum + u.visits, 0) / displayTopUsers.length)} visits avg
                  </Text>
                  <Badge colorScheme="purple">Regular users</Badge>
                </VStack>
              </SimpleGrid>
            </Box>
          )}
        </CardBody>
      </Card>

      {/* Report Preview Modal */}
      <ReportPreviewModal 
        isOpen={isReportOpen}
        onClose={onReportClose}
        reportType={reportType}
        filters={reportFilters}
      />
    </>
  );
}

export default FootfallAnalytics;

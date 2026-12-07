import {
  SimpleGrid,
  Card,
  CardBody,
  Stat,
  StatLabel,
  StatNumber,
  StatHelpText,
  StatArrow,
  Progress,
  HStack,
  Icon,
  VStack,
  Text,
  Badge,
  useColorModeValue,
} from '@chakra-ui/react';
import {
  UserGroupIcon,
  ClockIcon,
  ChartBarIcon,
  CalendarIcon,
} from '@heroicons/react/24/outline';

/**
 * FootfallStats - Displays overview statistics
 * Props: footfallData, filterPeriod, hourlyData, weeklyData, peakDayData, capacityData, selectedDate, selectedBatch, selectedGender
 */
function FootfallStats({ footfallData, filterPeriod, hourlyData, weeklyData, peakDayData, capacityData, selectedDate, selectedBatch, selectedGender }) {
  const bgColor = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.600');

  console.log('📊 FootfallStats received props:', { footfallData, filterPeriod, hourlyData, weeklyData, peakDayData, capacityData });

  // Calculate peak hour from hourlyData
  const calculatePeakHour = () => {
    if (!hourlyData || hourlyData.length === 0) {
      return { hour: 'N/A', count: 0 };
    }

    // Find the hour with maximum entries
    const peakEntry = hourlyData.reduce((max, current) => {
      const currentEntries = parseInt(current.entries) || 0;
      const maxEntries = parseInt(max.entries) || 0;
      return currentEntries > maxEntries ? current : max;
    }, hourlyData[0]);

    const peakHour = parseInt(peakEntry.hour);
    const nextHour = (peakHour + 1) % 24;
    
    // Format hour range (e.g., "2:00 PM - 3:00 PM")
    const formatHour = (h) => {
      const period = h >= 12 ? 'PM' : 'AM';
      const displayHour = h === 0 ? 12 : h > 12 ? h - 12 : h;
      return `${displayHour}:00 ${period}`;
    };

    return {
      hour: `${formatHour(peakHour)} - ${formatHour(nextHour)}`,
      count: parseInt(peakEntry.entries) || 0
    };
  };

  // Calculate peak date from backend data (for month/custom ranges)
  const calculatePeakDate = () => {
    // Use backend peakDayData if available
    if (peakDayData && peakDayData.day_name && peakDayData.day_name !== 'N/A') {
      // Format the date nicely
      const formatDate = (dateStr) => {
        if (!dateStr) return peakDayData.day_name;
        const date = new Date(dateStr);
        const options = { month: 'short', day: 'numeric' };
        return `${peakDayData.day_name}, ${date.toLocaleDateString('en-US', options)}`;
      };
      
      return {
        date: formatDate(peakDayData.date),
        count: parseInt(peakDayData.total_sessions) || 0
      };
    }
    
    return { date: 'N/A', count: 0 };
  };

  const peakHourInfo = calculatePeakHour();
  const peakDateInfo = calculatePeakDate();

  // Calculate real metrics from available data
  const displayData = {
    total: footfallData.total || 0,
    uniqueUsers: footfallData.uniqueUsers || 0,
    averageDuration: footfallData.averageDuration || '0h 0m',
    totalHours: Math.floor((footfallData.totalHours || 0) / 60),
    male_count: footfallData.male_count || 0,
    female_count: footfallData.female_count || 0,
    
    // Peak Hour (from hourlyData)
    peakHour: peakHourInfo.hour,
    peakHourCount: peakHourInfo.count,
    
    // Peak Date (from peakDayData - for month/custom ranges)
    peakDate: peakDateInfo.date,
    peakDateCount: peakDateInfo.count,
    
    // Calculated metrics
    avgVisitsPerUser: footfallData.uniqueUsers > 0 
      ? (footfallData.total / footfallData.uniqueUsers).toFixed(1)
      : '0.0',
    
    // Real capacity utilization (430 seats)
    capacityUtilization: capacityData?.avg_utilization_percent 
      ? parseFloat(capacityData.avg_utilization_percent).toFixed(1)
      : 'N/A',
    peakCapacity: capacityData?.peak_utilization_percent
      ? parseFloat(capacityData.peak_utilization_percent).toFixed(1)
      : 'N/A',
    peakOccupancy: capacityData?.peak_occupancy || 0,
    avgOccupancy: capacityData?.avg_occupancy 
      ? parseFloat(capacityData.avg_occupancy).toFixed(0)
      : 0,
  };

  console.log('📊 FootfallStats displayData:', displayData);

  return (
    <>
      {/* Overview Stats - Row 1 */}
      <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} spacing={6} mb={6}>
        <Card 
          bg={bgColor} 
          border="1px solid" 
          borderColor={borderColor} 
          shadow="md" 
          _hover={{ shadow: 'lg', transform: 'translateY(-2px)' }} 
          transition="all 0.2s"
        >
          <CardBody>
            <Stat>
              <HStack justify="space-between" mb={2}>
                <StatLabel fontSize="sm" fontWeight="medium">Total Footfall</StatLabel>
                <Icon as={UserGroupIcon} boxSize={5} color="blue.400" />
              </HStack>
              <StatNumber fontSize="3xl" color="blue.500" fontWeight="bold">
                {displayData.total.toLocaleString()}
              </StatNumber>
              <StatHelpText>
                Total sessions in selected period
              </StatHelpText>
            </Stat>
          </CardBody>
        </Card>

        <Card 
          bg={bgColor} 
          border="1px solid" 
          borderColor={borderColor} 
          shadow="md" 
          _hover={{ shadow: 'lg', transform: 'translateY(-2px)' }} 
          transition="all 0.2s"
        >
          <CardBody>
            <Stat>
              <HStack justify="space-between" mb={2}>
                <StatLabel fontSize="sm" fontWeight="medium">Unique Users</StatLabel>
                <Icon as={UserGroupIcon} boxSize={5} color="purple.400" />
              </HStack>
              <StatNumber fontSize="3xl" color="purple.500" fontWeight="bold">
                {displayData.uniqueUsers}
              </StatNumber>
              <StatHelpText>
                Avg {displayData.avgVisitsPerUser} visits per user
              </StatHelpText>
              <Text fontSize="xs" color="gray.500" mt={2}>
                Unique individuals tracked
              </Text>
            </Stat>
          </CardBody>
        </Card>

        <Card 
          bg={bgColor} 
          border="1px solid" 
          borderColor={borderColor} 
          shadow="md" 
          _hover={{ shadow: 'lg', transform: 'translateY(-2px)' }} 
          transition="all 0.2s"
        >
          <CardBody>
            <Stat>
              <HStack justify="space-between" mb={2}>
                <StatLabel fontSize="sm" fontWeight="medium">Total Hours</StatLabel>
                <Icon as={ClockIcon} boxSize={5} color="green.400" />
              </HStack>
              <StatNumber fontSize="3xl" color="green.500" fontWeight="bold">
                {displayData.totalHours.toLocaleString()}h
              </StatNumber>
              <StatHelpText>
                Avg: {displayData.averageDuration} per visit
              </StatHelpText>
              <Text fontSize="xs" color="gray.500" mt={2}>Study time tracked</Text>
            </Stat>
          </CardBody>
        </Card>

        <Card 
          bg={bgColor} 
          border="1px solid" 
          borderColor={borderColor} 
          shadow="md" 
          _hover={{ shadow: 'lg', transform: 'translateY(-2px)' }} 
          transition="all 0.2s"
        >
          <CardBody>
            <Stat>
              <HStack justify="space-between" mb={2}>
                <StatLabel fontSize="sm" fontWeight="medium">Capacity Usage</StatLabel>
                <Icon as={ChartBarIcon} boxSize={5} color="orange.400" />
              </HStack>
              <StatNumber fontSize="3xl" color="orange.500" fontWeight="bold">
                {displayData.capacityUtilization !== 'N/A' 
                  ? `${displayData.capacityUtilization}%`
                  : 'N/A'
                }
              </StatNumber>
              <StatHelpText>
                Peak: {displayData.peakCapacity !== 'N/A' 
                  ? `${displayData.peakCapacity}%`
                  : 'N/A'
                }
              </StatHelpText>
              {displayData.capacityUtilization !== 'N/A' && (
                <>
                  <Progress 
                    value={parseFloat(displayData.capacityUtilization)} 
                    colorScheme="orange" 
                    size="xs" 
                    mt={2} 
                    borderRadius="full" 
                  />
                  <Text fontSize="xs" color="gray.500" mt={2}>
                    Avg: {displayData.avgOccupancy}/430 seats | Peak: {displayData.peakOccupancy}/430
                  </Text>
                </>
              )}
            </Stat>
          </CardBody>
        </Card>

      </SimpleGrid>

      {/* Overview Stats - Row 2 */}
      <SimpleGrid columns={{ base: 1, md: 3 }} spacing={6} mb={6}>
        {/* Peak Hour - Only for specific day */}
        {filterPeriod === 'day' && (
          <Card bg="blue.50" border="2px solid" borderColor="blue.200" shadow="md">
            <CardBody>
              <VStack align="start" spacing={2}>
                <HStack>
                  <Icon as={ClockIcon} boxSize={6} color="blue.600" />
                  <Text fontSize="sm" fontWeight="bold" color="blue.800">PEAK HOUR</Text>
                </HStack>
                <Text fontSize="2xl" fontWeight="bold" color="blue.600">
                  {displayData.peakHour}
                </Text>
                <HStack justify="space-between" w="100%">
                  <Text fontSize="sm" color="blue.700">
                    {displayData.peakHourCount > 0 ? `${displayData.peakHourCount} visitors` : 'No data'}
                  </Text>
                  {displayData.peakHourCount > 0 && (
                    <Badge colorScheme="blue">Highest</Badge>
                  )}
                </HStack>
              </VStack>
            </CardBody>
          </Card>
        )}

        {/* Peak Date - Only for month/custom range */}
        {(filterPeriod === 'month' || filterPeriod === 'custom') && (
          <Card bg="green.50" border="2px solid" borderColor="green.200" shadow="md">
            <CardBody>
              <VStack align="start" spacing={2}>
                <HStack>
                  <Icon as={CalendarIcon} boxSize={6} color="green.600" />
                  <Text fontSize="sm" fontWeight="bold" color="green.800">PEAK DATE</Text>
                </HStack>
                <Text fontSize="2xl" fontWeight="bold" color="green.600">
                  {displayData.peakDate}
                </Text>
                <HStack justify="space-between" w="100%">
                  <Text fontSize="sm" color="green.700">
                    {displayData.peakDateCount > 0 ? `${displayData.peakDateCount.toLocaleString()} visitors` : 'No data'}
                  </Text>
                  {displayData.peakDateCount > 0 && (
                    <Badge colorScheme="green">Busiest</Badge>
                  )}
                </HStack>
              </VStack>
            </CardBody>
          </Card>
        )}

        {/* Average Stay Time - Always shown */}
        <Card bg="purple.50" border="2px solid" borderColor="purple.200" shadow="md">
          <CardBody>
            <VStack align="start" spacing={2}>
              <HStack>
                <Icon as={ClockIcon} boxSize={6} color="purple.600" />
                <Text fontSize="sm" fontWeight="bold" color="purple.800">AVG STAY TIME</Text>
              </HStack>
              <Text fontSize="2xl" fontWeight="bold" color="purple.600">
                {displayData.averageDuration}
              </Text>
              <HStack justify="space-between" w="100%">
                <Text fontSize="sm" color="purple.700">Per visit</Text>
                <Badge colorScheme="purple">Engagement</Badge>
              </HStack>
            </VStack>
          </CardBody>
        </Card>
      </SimpleGrid>

    </>
  );
}

export default FootfallStats;

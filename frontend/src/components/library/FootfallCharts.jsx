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
  Divider,
  useColorModeValue,
  Grid,
  GridItem,
} from '@chakra-ui/react';
import { Bar, Line, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

/**
 * FootfallCharts - Displays all charts and visualizations
 * Props: hourlyData, weeklyData, monthlyData, footfallData, occupancyRateData, filterPeriod, selectedBatch, selectedGender, spansMultipleMonths
 */
function FootfallCharts({ 
  hourlyData, 
  weeklyData, 
  monthlyData, 
  footfallData,
  occupancyRateData,
  filterPeriod,
  selectedBatch,
  selectedGender,
  spansMultipleMonths 
}) {
  const bgColor = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.600');

  // Peak Hours Data
  const peakHoursData = hourlyData && hourlyData.length > 0 ? {
    labels: hourlyData.map(h => {
      const hour = parseInt(h.hour);
      return hour === 0 ? '12 AM' : hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`;
    }),
    datasets: [
      {
        label: 'Entries',
        data: hourlyData.map(h => h.entries || 0),
        backgroundColor: 'rgba(48, 73, 69, 0.8)',
        borderColor: 'rgba(48, 73, 69, 1)',
        borderWidth: 2,
      },
    ],
  } : {
    labels: ['8 AM', '9 AM', '10 AM', '11 AM', '12 PM', '1 PM', '2 PM', '3 PM', '4 PM', '5 PM', '6 PM', '7 PM'],
    datasets: [
      {
        label: 'Footfall Count',
        data: [45, 89, 156, 198, 142, 98, 234, 267, 198, 156, 123, 87],
        backgroundColor: 'rgba(48, 73, 69, 0.8)',
        borderColor: 'rgba(48, 73, 69, 1)',
        borderWidth: 2,
      },
    ],
  };

  // Gender Distribution
  const genderData = {
    labels: ['Male', 'Female'],
    datasets: [
      {
        data: [footfallData?.male_count || 0, footfallData?.female_count || 0],
        backgroundColor: ['rgba(59, 130, 246, 0.8)', 'rgba(236, 72, 153, 0.8)'],
        borderColor: ['rgba(59, 130, 246, 1)', 'rgba(236, 72, 153, 1)'],
        borderWidth: 2,
      },
    ],
  };

  // Entry/Exit Analysis - Use hourly data if available
  const entryExitData = hourlyData && hourlyData.length > 0 ? {
    labels: hourlyData.map(h => {
      const hour = parseInt(h.hour);
      return hour === 0 ? '12 AM' : hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`;
    }),
    datasets: [
      {
        label: 'Entry',
        data: hourlyData.map(h => h.entries || 0),
        backgroundColor: 'rgba(34, 197, 94, 0.8)',
        borderColor: 'rgba(34, 197, 94, 1)',
        borderWidth: 2,
      },
      {
        label: 'Exit',
        data: hourlyData.map(h => h.exits || 0),
        backgroundColor: 'rgba(239, 68, 68, 0.8)',
        borderColor: 'rgba(239, 68, 68, 1)',
        borderWidth: 2,
      },
    ],
  } : {
    labels: ['8 AM', '9 AM', '10 AM', '11 AM', '12 PM', '1 PM', '2 PM', '3 PM', '4 PM', '5 PM', '6 PM', '7 PM'],
    datasets: [
      {
        label: 'Entry',
        data: [45, 89, 156, 198, 142, 98, 234, 267, 198, 89, 45, 23],
        backgroundColor: 'rgba(34, 197, 94, 0.8)',
        borderColor: 'rgba(34, 197, 94, 1)',
        borderWidth: 2,
      },
      {
        label: 'Exit',
        data: [12, 34, 67, 89, 123, 156, 98, 145, 234, 289, 198, 156],
        backgroundColor: 'rgba(239, 68, 68, 0.8)',
        borderColor: 'rgba(239, 68, 68, 1)',
        borderWidth: 2,
      },
    ],
  };

  console.log('📈 FootfallCharts - Entry/Exit data:', { 
    hasHourlyData: !!hourlyData, 
    hourlyDataLength: hourlyData?.length,
    sampleEntry: hourlyData?.[0]
  });

  // Weekly Trend
  const weeklyTrendData = weeklyData && weeklyData.length > 0 ? {
    labels: weeklyData.map(w => {
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      return days[w.day_of_week] || w.day_name || `Day ${w.day_of_week}`;
    }),
    datasets: [
      {
        label: 'Footfall',
        data: weeklyData.map(w => w.total_sessions || 0),
        borderColor: 'rgba(48, 73, 69, 1)',
        backgroundColor: 'rgba(48, 73, 69, 0.1)',
        tension: 0.4,
        fill: true,
      },
    ],
  } : {
    labels: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    datasets: [
      {
        label: 'Footfall',
        data: [1123, 1456, 1289, 1398, 1534, 987, 456],
        borderColor: 'rgba(48, 73, 69, 1)',
        backgroundColor: 'rgba(48, 73, 69, 0.1)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  // Top Dates by Footfall (for month/custom range)
  const topDatesData = (() => {
    if (!weeklyData || weeklyData.length === 0) {
      return {
        labels: ['No data'],
        datasets: [{
          label: 'Footfall',
          data: [0],
          backgroundColor: 'rgba(48, 73, 69, 0.8)',
          borderColor: 'rgba(48, 73, 69, 1)',
          borderWidth: 2,
        }]
      };
    }

    console.log('🔍 FootfallCharts - weeklyData for top dates:', weeklyData);

    // Sort by total_sessions and take top 10
    const sortedDates = [...weeklyData]
      .filter(w => w.total_sessions > 0)
      .sort((a, b) => (b.total_sessions || 0) - (a.total_sessions || 0))
      .slice(0, 10);

    if (sortedDates.length === 0) {
      return {
        labels: ['No data'],
        datasets: [{
          label: 'Footfall',
          data: [0],
          backgroundColor: 'rgba(48, 73, 69, 0.8)',
          borderColor: 'rgba(48, 73, 69, 1)',
          borderWidth: 2,
        }]
      };
    }

    console.log('📊 Sorted top dates:', sortedDates);

    return {
      labels: sortedDates.map(w => {
        // Format date nicely
        if (w.date) {
          const date = new Date(w.date);
          const options = { month: 'short', day: 'numeric', weekday: 'short' };
          return date.toLocaleDateString('en-US', options);
        }
        return w.day_name || 'Unknown';
      }),
      datasets: [
        {
          label: 'Visitors',
          data: sortedDates.map(w => w.total_sessions || 0),
          backgroundColor: 'rgba(48, 73, 69, 0.8)',
          borderColor: 'rgba(48, 73, 69, 1)',
          borderWidth: 2,
        },
      ],
    };
  })();

  // Monthly Trend
  console.log('[FootfallCharts] monthlyData received:', monthlyData);
  const monthlyTrendData = monthlyData && monthlyData.length > 0 ? {
    labels: monthlyData.map(m => {
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const monthLabel = monthNames[parseInt(m.month) - 1] || m.month;
      
      // Include year if data spans multiple years
      const hasMultipleYears = monthlyData.some(d => d.year !== monthlyData[0].year);
      return hasMultipleYears ? `${monthLabel} ${m.year}` : monthLabel;
    }),
    datasets: [
      {
        label: 'Total Footfall',
        data: monthlyData.map(m => m.total_sessions || 0),
        borderColor: 'rgba(59, 130, 246, 1)',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        tension: 0.4,
        fill: true,
        borderWidth: 3,
      },
      {
        label: 'Unique Users',
        data: monthlyData.map(m => m.unique_visitors || 0),
        borderColor: 'rgba(236, 72, 153, 1)',
        backgroundColor: 'rgba(236, 72, 153, 0.1)',
        tension: 0.4,
        fill: true,
        borderWidth: 3,
      },
    ],
  } : {
    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    datasets: [
      {
        label: 'Total Footfall',
        data: [4567, 4823, 5234, 5012, 4789, 2345, 2567, 5678, 6234, 6012, 5890, 5456],
        borderColor: 'rgba(59, 130, 246, 1)',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        tension: 0.4,
        fill: true,
        borderWidth: 3,
      },
      {
        label: 'Unique Users',
        data: [2345, 2456, 2678, 2567, 2456, 1234, 1345, 2789, 2912, 2845, 2734, 2623],
        borderColor: 'rgba(236, 72, 153, 1)',
        backgroundColor: 'rgba(236, 72, 153, 0.1)',
        tension: 0.4,
        fill: true,
        borderWidth: 3,
      },
    ],
  };

  // Occupancy Rate (Mock)
  // Occupancy Rate Data - Use real data if available, otherwise dummy
  const occupancyData = occupancyRateData && occupancyRateData.length > 0 ? {
    labels: occupancyRateData.map(d => {
      const hour = parseInt(d.hour);
      return hour === 0 ? '12 AM' : hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`;
    }),
    datasets: [
      {
        label: 'Occupancy %',
        data: occupancyRateData.map(d => parseFloat(d.occupancy_rate) || 0),
        borderColor: 'rgba(168, 85, 247, 1)',
        backgroundColor: 'rgba(168, 85, 247, 0.2)',
        tension: 0.4,
        fill: true,
        borderWidth: 3,
      },
      {
        label: 'Capacity Threshold (80%)',
        data: Array(occupancyRateData.length).fill(80),
        borderColor: 'rgba(239, 68, 68, 1)',
        backgroundColor: 'transparent',
        borderDash: [5, 5],
        borderWidth: 2,
        pointRadius: 0,
      },
    ],
  } : {
    labels: ['8 AM', '9 AM', '10 AM', '11 AM', '12 PM', '1 PM', '2 PM', '3 PM', '4 PM', '5 PM', '6 PM', '7 PM'],
    datasets: [
      {
        label: 'Occupancy %',
        data: [15, 32, 52, 68, 78, 65, 88, 95, 82, 67, 48, 28],
        borderColor: 'rgba(168, 85, 247, 1)',
        backgroundColor: 'rgba(168, 85, 247, 0.2)',
        tension: 0.4,
        fill: true,
        borderWidth: 3,
      },
      {
        label: 'Capacity Threshold (80%)',
        data: Array(12).fill(80),
        borderColor: 'rgba(239, 68, 68, 1)',
        backgroundColor: 'transparent',
        borderDash: [5, 5],
        borderWidth: 2,
        pointRadius: 0,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { 
        position: 'top',
        labels: { font: { size: 11 } }
      },
    },
    scales: {
      y: { 
        beginAtZero: true,
        ticks: { font: { size: 11 } },
      },
      x: {
        ticks: { font: { size: 11 } },
      }
    },
  };

  return (
    <>
      {/* Charts Row 1 - Conditional based on filter type */}
      <Grid templateColumns={{ base: '1fr', lg: '2fr 1fr' }} gap={6} mb={6}>
        <GridItem>
          {filterPeriod === 'day' ? (
            // Peak Hours - Only for specific day
            <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md">
              <CardHeader>
                <HStack justify="space-between">
                  <VStack align="start" spacing={0}>
                    <Text fontSize="md" fontWeight="bold">📊 Peak Hours Analysis</Text>
                    <Text fontSize="xs" color="gray.500">Hourly footfall distribution</Text>
                  </VStack>
                  <Badge colorScheme="blue" fontSize="xs">Single Day</Badge>
                </HStack>
              </CardHeader>
              <CardBody>
                <Box h="300px">
                  <Bar data={peakHoursData} options={chartOptions} />
                </Box>
              </CardBody>
            </Card>
          ) : (
            // Top Dates by Footfall - For month/custom range
            <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md">
              <CardHeader>
                <HStack justify="space-between">
                  <VStack align="start" spacing={0}>
                    <Text fontSize="md" fontWeight="bold">🏆 Top Dates by Footfall</Text>
                    <Text fontSize="xs" color="gray.500">
                      {filterPeriod === 'month' ? 'Busiest days in the month' : 'Top 10 busiest dates'}
                    </Text>
                  </VStack>
                  <Badge colorScheme="purple" fontSize="xs">
                    {filterPeriod === 'month' ? 'Monthly Ranking' : 'Custom Period'}
                  </Badge>
                </HStack>
              </CardHeader>
              <CardBody>
                <Box h="300px">
                  <Bar data={topDatesData} options={{
                    ...chartOptions,
                    indexAxis: 'y', // Horizontal bar chart
                    plugins: {
                      ...chartOptions.plugins,
                      legend: { display: false },
                    },
                  }} />
                </Box>
              </CardBody>
            </Card>
          )}
        </GridItem>

        <GridItem>
          <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md">
            <CardHeader>
              <VStack align="start" spacing={0}>
                <Text fontSize="md" fontWeight="bold">🚻 Gender Distribution</Text>
                <Text fontSize="xs" color="gray.500">Total users breakdown</Text>
              </VStack>
            </CardHeader>
            <CardBody display="flex" flexDirection="column" alignItems="center" justifyContent="center">
              <Box h="280px" w="100%" maxW="280px" mb={4}>
                <Doughnut
                  data={genderData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: { 
                        position: 'bottom',
                        labels: { font: { size: 11 } }
                      },
                    },
                  }}
                />
              </Box>
              <SimpleGrid columns={2} spacing={4} w="100%">
                <Box textAlign="center" p={3} bg="blue.50" borderRadius="md">
                  <Text fontSize="xl" fontWeight="bold" color="blue.600">
                    {footfallData?.male_count || 0}
                  </Text>
                  <Text fontSize="xs" color="gray.600">
                    Male ({footfallData?.male_count ? Math.round((footfallData.male_count / (footfallData.male_count + footfallData.female_count)) * 100) : 0}%)
                  </Text>
                </Box>
                <Box textAlign="center" p={3} bg="pink.50" borderRadius="md">
                  <Text fontSize="xl" fontWeight="bold" color="pink.600">
                    {footfallData?.female_count || 0}
                  </Text>
                  <Text fontSize="xs" color="gray.600">
                    Female ({footfallData?.female_count ? Math.round((footfallData.female_count / (footfallData.male_count + footfallData.female_count)) * 100) : 0}%)
                  </Text>
                </Box>
              </SimpleGrid>
            </CardBody>
          </Card>
        </GridItem>
      </Grid>

      {/* Charts Row 2 - Entry/Exit & Hourly Distribution - Only for 'day' filter */}
      {filterPeriod === 'day' && (
        <Grid templateColumns={{ base: '1fr', lg: '2fr 1fr' }} gap={6} mb={6}>
          <GridItem>
            <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md">
              <CardHeader>
                <HStack justify="space-between">
                  <VStack align="start" spacing={0}>
                    <Text fontSize="md" fontWeight="bold">🚪 Entry vs Exit Analysis</Text>
                    <Text fontSize="xs" color="gray.500">Hourly entry and exit patterns</Text>
                  </VStack>
                  <Badge colorScheme="green" fontSize="xs">Live</Badge>
                </HStack>
              </CardHeader>
              <CardBody>
                <Box h="300px">
                  <Bar data={entryExitData} options={chartOptions} />
                </Box>
              </CardBody>
            </Card>
          </GridItem>

          <GridItem>
            <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md">
              <CardHeader>
                <VStack align="start" spacing={0}>
                  <Text fontSize="md" fontWeight="bold">⏰ Hourly Distribution</Text>
                  <Text fontSize="xs" color="gray.500">Visitor concentration by time</Text>
                </VStack>
              </CardHeader>
              <CardBody>
              <VStack spacing={3} align="stretch">
                {(() => {
                  // Calculate 2-hour time slots from hourly data
                  const timeSlots = [];
                  const colors = ['blue', 'green', 'purple', 'orange', 'pink', 'cyan', 'red', 'teal', 'yellow'];
                  
                  if (hourlyData && hourlyData.length > 0) {
                    console.log('📊 FootfallCharts - Hourly Distribution calculating slots from hourlyData:', hourlyData);
                    
                    // Group hourly data into 2-hour slots for library operational hours
                    const slotRanges = [
                      { start: 6, end: 8, label: '6-8 AM' },
                      { start: 8, end: 10, label: '8-10 AM' },
                      { start: 10, end: 12, label: '10-12 PM' },
                      { start: 12, end: 14, label: '12-2 PM' },
                      { start: 14, end: 16, label: '2-4 PM' },
                      { start: 16, end: 18, label: '4-6 PM' },
                      { start: 18, end: 20, label: '6-8 PM' },
                      { start: 20, end: 22, label: '8-10 PM' },
                      { start: 22, end: 24, label: '10-12 AM' },
                    ];
                    
                    let totalVisits = 0;
                    const slotCounts = slotRanges.map((range, idx) => {
                      const count = hourlyData
                        .filter(h => {
                          const hour = parseInt(h.hour || 0);
                          return hour >= range.start && hour < range.end;
                        })
                        .reduce((sum, h) => sum + (h.entries || 0), 0);
                      totalVisits += count;
                      return {
                        time: range.label,
                        count,
                        color: colors[idx % colors.length],
                      };
                    });
                    
                    // Calculate percentages
                    slotCounts.forEach(slot => {
                      slot.percentage = totalVisits > 0 ? ((slot.count / totalVisits) * 100).toFixed(1) : 0;
                    });
                    
                    timeSlots.push(...slotCounts);
                  } else {
                    // Fallback to mock data if no hourly data
                    console.log('📊 FootfallCharts - Hourly Distribution using fallback mock data');
                    timeSlots.push(
                      { time: '8-10 AM', count: 134, percentage: 10.7, color: 'blue' },
                      { time: '10-12 PM', count: 354, percentage: 28.4, color: 'green' },
                      { time: '12-2 PM', count: 240, percentage: 19.2, color: 'purple' },
                      { time: '2-4 PM', count: 501, percentage: 40.2, color: 'orange' },
                      { time: '4-6 PM', count: 354, percentage: 28.4, color: 'pink' },
                      { time: '6-8 PM', count: 210, percentage: 16.8, color: 'cyan' }
                    );
                  }
                  
                  // Find peak and low slots
                  const peakSlot = timeSlots.reduce((max, slot) => 
                    slot.count > max.count ? slot : max, timeSlots[0] || { count: 0 });
                  const lowSlot = timeSlots.reduce((min, slot) => 
                    slot.count < min.count ? slot : min, timeSlots[0] || { count: 0 });
                  
                  return (
                    <>
                      {timeSlots.map((slot, idx) => (
                        <Box key={idx}>
                          <HStack justify="space-between" mb={1}>
                            <HStack>
                              <Badge colorScheme={slot.color} fontSize="sm" px={2}>
                                {slot.time}
                              </Badge>
                              <Text fontSize="sm" fontWeight="bold">{slot.count} visits</Text>
                            </HStack>
                            <Text fontSize="xs" fontWeight="bold" color={`${slot.color}.600`}>
                              {slot.percentage}%
                            </Text>
                          </HStack>
                          <Progress
                            value={parseFloat(slot.percentage)}
                            colorScheme={slot.color}
                            size="sm"
                            borderRadius="full"
                            hasStripe
                          />
                        </Box>
                      ))}
                      <Divider my={3} />
                      <HStack justify="space-around" fontSize="xs">
                        <VStack spacing={0}>
                          <Text fontWeight="bold" color="orange.600">Peak Slot</Text>
                          <Text>{peakSlot.time || 'N/A'}</Text>
                        </VStack>
                        <VStack spacing={0}>
                          <Text fontWeight="bold" color="blue.600">Low Slot</Text>
                          <Text>{lowSlot.time || 'N/A'}</Text>
                        </VStack>
                      </HStack>
                    </>
                  );
                })()}
              </VStack>
            </CardBody>
          </Card>
        </GridItem>
      </Grid>
      )}

      {/* Occupancy Rate - Only for 'day' filter */}
      {filterPeriod === 'day' && (
      <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md" mb={6}>
        <CardHeader>
          <HStack justify="space-between">
            <VStack align="start" spacing={0}>
              <Text fontSize="md" fontWeight="bold">📈 Occupancy Rate Over Time</Text>
              <Text fontSize="xs" color="gray.500">Hourly capacity utilization tracking</Text>
            </VStack>
            <HStack>
              {occupancyRateData && occupancyRateData.length > 0 && (
                <Badge colorScheme="purple" fontSize="xs">
                  Peak: {Math.max(...occupancyRateData.map(d => parseFloat(d.occupancy_rate) || 0)).toFixed(1)}%
                </Badge>
              )}
              <Badge colorScheme="red" fontSize="xs">Threshold: 80%</Badge>
            </HStack>
          </HStack>
        </CardHeader>
        <CardBody>
          <Box h="300px">
            <Line
              data={occupancyData}
              options={{
                ...chartOptions,
                scales: {
                  ...chartOptions.scales,
                  y: { 
                    ...chartOptions.scales.y,
                    max: occupancyRateData && occupancyRateData.length > 0
                      ? Math.ceil(Math.max(...occupancyRateData.map(d => parseFloat(d.occupancy_rate) || 0)) * 1.1)
                      : 120,
                    ticks: {
                      ...chartOptions.scales.y.ticks,
                      callback: function(value) {
                        return value + '%';
                      }
                    }
                  },
                },
              }}
            />
          </Box>
        </CardBody>
      </Card>
      )}

      {/* Monthly Trend - Only for multi-month ranges */}
      {spansMultipleMonths && (
        <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md" mb={6}>
          <CardHeader>
            <HStack justify="space-between">
              <VStack align="start" spacing={0}>
                <Text fontSize="md" fontWeight="bold">📅 Monthly Footfall Trend</Text>
                <Text fontSize="xs" color="gray.500">Multi-month period analysis</Text>
              </VStack>
              <Badge colorScheme="blue" fontSize="xs">Custom Period</Badge>
            </HStack>
          </CardHeader>
          <CardBody>
            <Box h="320px">
              <Line data={monthlyTrendData} options={chartOptions} />
            </Box>
          </CardBody>
        </Card>
      )}

    </>
  );
}

export default FootfallCharts;

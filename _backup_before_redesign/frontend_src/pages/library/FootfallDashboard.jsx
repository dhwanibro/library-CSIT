import { useState, useEffect, useRef } from 'react';
import {
  Box,
  Card,
  CardBody,
  CardHeader,
  Text,
  VStack,
  HStack,
  Select,
  Button,
  Badge,
  useColorModeValue,
  SimpleGrid,
  Input,
  FormControl,
  FormLabel,
  Icon,
  useToast,
  Spinner,
  Flex,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
} from '@chakra-ui/react';
import { 
  CalendarIcon, 
  ArrowDownTrayIcon,
  EyeIcon,
  TableCellsIcon
} from '@heroicons/react/24/outline';
import libraryService from '../../services/libraryService';
import FootfallStats from '../../components/library/FootfallStats';
import FootfallCharts from '../../components/library/FootfallCharts';
import FootfallAnalytics from '../../components/library/FootfallAnalytics';
import '../../styles/print.css';

/**
 * FootfallDashboard - Parent Component (Composite Design Pattern)
 * 
 * ARCHITECTURE:
 * - This component acts as the central controller for all footfall data and filters
 * - All filters (date, period, batch, gender) are managed here as centralized state
 * - Data fetching happens in a single useEffect that responds to filter changes
 * - All API calls are made from this parent component using Promise.allSettled
 * - Child components are purely presentational and receive filtered data as props
 * 
 * FILTER FLOW:
 * - Time Filters: filterPeriod, selectedDate, selectedMonth, selectedYear, customDateRange
 * - Demographic Filters: selectedBatch, selectedGender (applied to footfall data)
 * - Database Access: Uses date filters only (no demographic filtering)
 * 
 * CHILD COMPONENTS:
 * - FootfallStats: Displays aggregate statistics
 * - FootfallCharts: Renders all visualizations
 * - FootfallAnalytics: Shows detailed analytics and reports
 * 
 * All children receive both data and filter props for context awareness.
 */
function FootfallDashboard() {
  const bgColor = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.600');
  const cardBg = useColorModeValue('gray.50', 'gray.700');
  const toast = useToast();

  // =========================
  // CENTRALIZED STATE MANAGEMENT
  // =========================
  // All filters and data are managed here and passed down to child components
  
  // Filter States
  const [filterPeriod, setFilterPeriod] = useState('day');
  const [selectedBatch, setSelectedBatch] = useState('all');
  const [selectedGender, setSelectedGender] = useState('all');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]); // Default to today
  const [selectedMonth, setSelectedMonth] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  
  const [customDateRange, setCustomDateRange] = useState({ start: '', end: '' });

  // Data States
  const [isLoading, setIsLoading] = useState(false);
  const [footfallData, setFootfallData] = useState(null);
  const [topUsersData, setTopUsersData] = useState([]);
  const [hourlyData, setHourlyData] = useState(null);
  const [weeklyData, setWeeklyData] = useState(null);
  const [monthlyData, setMonthlyData] = useState(null);
  const [durationData, setDurationData] = useState(null);
  const [batchData, setBatchData] = useState(null);
  const [entryExitData, setEntryExitData] = useState(null);
  const [occupancyRateData, setOccupancyRateData] = useState(null);
  const [peakDayData, setPeakDayData] = useState(null);
  const [capacityData, setCapacityData] = useState(null);
  const [availableBatches, setAvailableBatches] = useState([]);
  const [databaseAccessCount, setDatabaseAccessCount] = useState(0);
  
  // Ref for PDF generation
  const dashboardRef = useRef(null);

  // Constants
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 6 }, (_, i) => currentYear - i);
  const months = [
    { value: '01', label: 'January' },
    { value: '02', label: 'February' },
    { value: '03', label: 'March' },
    { value: '04', label: 'April' },
    { value: '05', label: 'May' },
    { value: '06', label: 'June' },
    { value: '07', label: 'July' },
    { value: '08', label: 'August' },
    { value: '09', label: 'September' },
    { value: '10', label: 'October' },
    { value: '11', label: 'November' },
    { value: '12', label: 'December' },
  ];

  // =========================
  // HELPER FUNCTIONS
  // =========================

  const getAcademicPeriodInfo = (dateString) => {
    if (!dateString) return null;
    
    const date = new Date(dateString);
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const dayOfWeek = date.getDay();
    
    let period = '';
    let type = '';
    let color = 'blue';
    
    if (month >= 8 && month <= 12) {
      period = 'Semester 1 (Aug-Dec)';
    } else if (month >= 1 && month <= 5) {
      period = 'Semester 2 (Jan-May)';
    } else {
      period = 'Summer Break (Jun-Jul)';
      type = 'Holiday';
      color = 'orange';
      return { period, type, color };
    }
    
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      type = 'Weekend';
      color = 'purple';
      return { period, type, color };
    }
    
    if ((month === 11 || month === 12) || (month === 4 || month === 5)) {
      type = 'Exam Period';
      color = 'red';
      return { period, type, color };
    }
    
    if ((month === 10 && day >= 10 && day <= 20) || (month === 3 && day >= 10 && day <= 20)) {
      type = 'Mid-Semester Exams';
      color = 'orange';
      return { period, type, color };
    }
    
    type = 'Regular Academic Week';
    color = 'green';
    return { period, type, color };
  };

  const getDateRangeAcademicInfo = () => {
    if (filterPeriod === 'day' && selectedDate) {
      return getAcademicPeriodInfo(selectedDate);
    } else if (filterPeriod === 'month' && selectedMonth && selectedYear) {
      const dateStr = `${selectedYear}-${selectedMonth}-15`;
      return getAcademicPeriodInfo(dateStr);
    } else if (filterPeriod === 'custom' && customDateRange.start) {
      return getAcademicPeriodInfo(customDateRange.start);
    }
    return null;
  };

  const buildReportFilters = () => {
    const formatDate = (year, month, day) => {
      const y = String(year);
      const m = String(month).padStart(2, '0');
      const d = String(day).padStart(2, '0');
      return `${y}-${m}-${d}`;
    };

    let startDate;
    let endDate;

    if (filterPeriod === 'day') {
      startDate = selectedDate;
      endDate = selectedDate;
    } else if (filterPeriod === 'month' && selectedMonth && selectedYear) {
      const monthNum = parseInt(selectedMonth, 10);
      const yearNum = parseInt(selectedYear, 10);
      const lastDay = new Date(yearNum, monthNum, 0).getDate();
      startDate = formatDate(yearNum, monthNum, 1);
      endDate = formatDate(yearNum, monthNum, lastDay);
    } else {
      startDate = customDateRange.start;
      endDate = customDateRange.end;
    }

    return {
      startDate,
      endDate,
      batch: selectedBatch !== 'all' ? selectedBatch : undefined,
      gender: selectedGender !== 'all' ? selectedGender : undefined,
      filterType: filterPeriod,
    };
  };

  const handleDownloadReport = async (format) => {
    try {
      const filters = buildReportFilters();

      if (!filters.startDate || !filters.endDate) {
        toast({
          title: 'Select date range first',
          description: 'Please choose day, month, or custom date range before downloading reports.',
          status: 'warning',
          duration: 3500,
          isClosable: true,
        });
        return;
      }

      if (format === 'Excel Full Data') {
        toast({ title: 'Generating Excel Full Data...', status: 'info', duration: 2000 });
        await libraryService.generateExcelFullData(filters);
        toast({ title: 'Excel Full Data downloaded', status: 'success', duration: 3000 });
        return;
      }

      if (format === 'Excel Summary') {
        toast({ title: 'Generating Excel Summary...', status: 'info', duration: 2000 });
        await libraryService.generateExcelSummary(filters);
        toast({ title: 'Excel Summary downloaded', status: 'success', duration: 3000 });
        return;
      }

      toast({ title: 'Generating PDF Visual Report...', status: 'info', duration: 2000 });
      await libraryService.generatePDFVisualReport(filters);
      toast({ title: 'PDF Visual Report downloaded', status: 'success', duration: 3000 });
    } catch (error) {
      toast({
        title: 'Error generating report',
        description: error.response?.data?.message || error.message,
        status: 'error',
        duration: 5000,
        isClosable: true,
      });
    }
  };

  const handleFilterPeriodChange = (newPeriod) => {
    setFilterPeriod(newPeriod);
    
    // Clear previous filter values when switching period type
    if (newPeriod === 'day') {
      // Clear month and custom range
      setSelectedMonth('');
      setSelectedYear('');
      setCustomDateRange({ start: '', end: '' });
      // Set to today if no date selected
      if (!selectedDate) {
        setSelectedDate(new Date().toISOString().split('T')[0]);
      }
    } else if (newPeriod === 'month') {
      // Clear day and custom range
      setSelectedDate('');
      setCustomDateRange({ start: '', end: '' });
      // Set to current month if not selected
      if (!selectedMonth || !selectedYear) {
        const now = new Date();
        setSelectedMonth(String(now.getMonth() + 1).padStart(2, '0'));
        setSelectedYear(String(now.getFullYear()));
      }
    } else if (newPeriod === 'custom') {
      // Clear day and month
      setSelectedDate('');
      setSelectedMonth('');
      setSelectedYear('');
      // Custom range stays empty until user selects
    }
  };

  const generateFallbackHourlyData = (footfallData) => {
    // Generate realistic hourly distribution pattern
    // Based on typical library usage: low in morning, peak afternoon, decline evening
    const hourLabels = [
      '12 AM', '1 AM', '2 AM', '3 AM', '4 AM', '5 AM', '6 AM', '7 AM',
      '8 AM', '9 AM', '10 AM', '11 AM', '12 PM', '1 PM', '2 PM', '3 PM',
      '4 PM', '5 PM', '6 PM', '7 PM', '8 PM', '9 PM', '10 PM', '11 PM'
    ];
    
    // Distribution percentages (sum to 100%)
    const distributionPattern = [
      0, 0, 0, 0, 0, 0, 0.5, 2,      // 12AM-7AM: minimal
      5, 8, 12, 10, 8, 10, 15, 12,    // 8AM-3PM: building up, peak at 2PM
      10, 8, 5, 2, 1, 0.5, 0, 0       // 4PM-11PM: declining
    ];
    
    const totalSessions = footfallData.reduce((sum, d) => sum + (parseInt(d.total_sessions) || 0), 0);
    
    return hourLabels.map((label, idx) => {
      const entries = Math.round((totalSessions * distributionPattern[idx]) / 100);
      const exits = Math.round(entries * (0.8 + Math.random() * 0.4)); // Exits roughly match entries
      
      return {
        hour: idx,
        hour_label: label,
        entries: entries,
        exits: exits
      };
    });
  };

  const spansMultipleMonths = () => {
    if (!customDateRange.start || !customDateRange.end) return false;
    
    const startDate = new Date(customDateRange.start);
    const endDate = new Date(customDateRange.end);
    
    const startMonth = startDate.getMonth();
    const startYear = startDate.getFullYear();
    const endMonth = endDate.getMonth();
    const endYear = endDate.getFullYear();
    
    if (startYear !== endYear) return true;
    return startMonth !== endMonth;
  };

  // =========================
  // DATA FETCHING (COMPOSITE ROOT)
  // =========================

  // Fetch available batches on component mount
  useEffect(() => {
    const fetchAvailableBatches = async () => {
      try {
        // Fetch batch distribution without any filters to get all available batches
        const batches = await libraryService.getBatchDistribution({
          startDate: '2020-01-01', // Wide date range to get all batches
          endDate: new Date().toISOString().split('T')[0]
        });
        
        // Extract unique batch names and sort them
        const uniqueBatches = batches
          .map(b => b.batch)
          .filter(b => b && b.trim() !== '')
          .sort();
        
        setAvailableBatches(uniqueBatches);
        console.log('✅ Available batches loaded:', uniqueBatches);
      } catch (error) {
        console.error('❌ Error fetching available batches:', error);
        // Set default batches if fetch fails
        setAvailableBatches(['UGLE2024', 'UGLE2023', 'UGLE2022', 'UGLE2025', 'PGB2024', 'PGB2025']);
      }
    };

    fetchAvailableBatches();
  }, []);

  useEffect(() => {
    const fetchAllData = async () => {
      // Only fetch if we have a date selected
      if (!selectedDate && !selectedMonth && !customDateRange.start) {
        return;
      }

      setIsLoading(true);
      
      try {
        // Build filter object
        const filters = {
          batch: selectedBatch !== 'all' ? selectedBatch : undefined,
          gender: selectedGender !== 'all' ? selectedGender : undefined,
        };

        // Determine date range based on filter period
        if (filterPeriod === 'day' && selectedDate) {
          filters.startDate = selectedDate;
          filters.endDate = selectedDate;
        } else if (filterPeriod === 'month' && selectedMonth && selectedYear) {
          const padZero = (num) => String(num).padStart(2, '0');
          // Get the last day of the selected month (month+1, day 0 gives last day of current month)
          const daysInMonth = new Date(selectedYear, parseInt(selectedMonth), 0).getDate();
          filters.startDate = `${selectedYear}-${padZero(parseInt(selectedMonth))}-01`;
          filters.endDate = `${selectedYear}-${padZero(parseInt(selectedMonth))}-${padZero(daysInMonth)}`;
        } else if (filterPeriod === 'custom' && customDateRange.start && customDateRange.end) {
          filters.startDate = customDateRange.start;
          filters.endDate = customDateRange.end;
        } else {
          setIsLoading(false);
          return;
        }

        console.log('🔄 Fetching all footfall data with filters:', filters);
        console.log('🔍 Gender filter value:', selectedGender, '| Batch filter value:', selectedBatch);

        // Fetch all data in parallel
        // Prepare database access params (date-based only, no demographic filters)
        let dbAccessParams = {};
        if (filterPeriod === 'day' && selectedDate) {
          dbAccessParams = { date: selectedDate };
        } else if (filterPeriod === 'custom' && filters.startDate && filters.endDate) {
          dbAccessParams = { startDate: filters.startDate, endDate: filters.endDate };
        } else if (filterPeriod === 'month' && selectedMonth && selectedYear) {
          dbAccessParams = { month: selectedMonth, year: selectedYear };
        }

        const [
          footfallSummary,
          topUsers,
          hourly,
          weekly,
          monthly,
          duration,
          batch,
          occupancyRate,
          peakDay,
          capacity,
          databaseAccess,
        ] = await Promise.allSettled([
          // All footfall-related APIs use filters (includes batch & gender)
          libraryService.getFootfallSummary(filters),
          libraryService.getTopUsers({ ...filters, limit: 10 }),
          filterPeriod === 'day' && selectedDate 
            ? libraryService.getHourlyPattern(selectedDate, filters)
            : Promise.resolve(null),
          libraryService.getWeeklyPattern(filters),
          // Use date range for monthly trend when in custom date range, otherwise use year
          (filterPeriod === 'custom' && filters.startDate && filters.endDate)
            ? libraryService.getMonthlyTrend(filters)
            : libraryService.getMonthlyTrend(selectedYear || currentYear, filters),
          libraryService.getDurationBreakdown(filters),
          libraryService.getBatchDistribution(filters),
          libraryService.getOccupancyRate(filters),
          (filterPeriod === 'month' || filterPeriod === 'custom') ? libraryService.getPeakDay(filters) : Promise.resolve(null),
          libraryService.getCapacityUtilization(filters),
          // Database access uses date-only params (no demographic filters)
          Object.keys(dbAccessParams).length > 0 ? libraryService.getDatabaseAccess(dbAccessParams) : Promise.resolve({ total: 0 }),
        ]);

        // Process footfall summary data
        if (footfallSummary.status === 'fulfilled' && footfallSummary.value && footfallSummary.value.unique_visitors !== undefined) {
          const data = footfallSummary.value;
          const aggregated = {
            total: parseInt(data.total_sessions) || 0,
            uniqueUsers: parseInt(data.unique_visitors) || 0,
            averageDuration: data.avg_duration_minutes 
              ? `${Math.floor(parseFloat(data.avg_duration_minutes) / 60)}h ${Math.round(parseFloat(data.avg_duration_minutes) % 60)}m` 
              : '0h 0m',
            totalHours: parseInt(data.total_hours_minutes) || 0,
            male_count: parseInt(data.male_count) || 0,
            female_count: parseInt(data.female_count) || 0,
          };
          setFootfallData(aggregated);
          console.log('✅ Footfall data loaded:', aggregated);
        } else {
          setFootfallData(null);
          toast({
            title: 'No Data',
            description: 'No footfall data found for the selected filters.',
            status: 'info',
            duration: 3000,
            isClosable: true,
          });
        }

        // Process other data
        if (topUsers.status === 'fulfilled' && topUsers.value) {
          setTopUsersData(topUsers.value);
          console.log('✅ Top users loaded:', topUsers.value.length, 'users');
          console.log('📊 Top users data with gender:', topUsers.value.map(u => ({ name: u.name, gender: u.gender })));
        }

        if (hourly.status === 'fulfilled' && hourly.value) {
          setHourlyData(hourly.value);
          console.log('✅ Hourly data loaded:', hourly.value);
        } else {
          setHourlyData(null);
          if (hourly.status === 'rejected') {
            console.warn('⚠️ Hourly API failed:', hourly.reason);
          }
        }

        if (weekly.status === 'fulfilled' && weekly.value) {
          setWeeklyData(weekly.value);
          console.log('✅ Weekly data loaded');
        }

        if (monthly.status === 'fulfilled' && monthly.value) {
          setMonthlyData(monthly.value);
          console.log('✅ Monthly data loaded:', monthly.value.length, 'months', monthly.value);
        } else {
          setMonthlyData(null);
          console.log('⚠️ Monthly data not available:', monthly.status, monthly.reason);
        }

        if (duration.status === 'fulfilled' && duration.value) {
          setDurationData(duration.value);
          console.log('✅ Duration data loaded');
        }

        if (batch.status === 'fulfilled' && batch.value) {
          setBatchData(batch.value);
          console.log('✅ Batch data loaded:', batch.value);
        }

        if (occupancyRate.status === 'fulfilled' && occupancyRate.value) {
          setOccupancyRateData(occupancyRate.value);
          console.log('✅ Occupancy rate data loaded:', occupancyRate.value);
        }

        if (peakDay.status === 'fulfilled' && peakDay.value) {
          setPeakDayData(peakDay.value);
          console.log('✅ Peak day loaded:', peakDay.value);
        }

        if (capacity.status === 'fulfilled' && capacity.value) {
          setCapacityData(capacity.value);
          console.log('✅ Capacity data loaded:', capacity.value);
        }

        if (databaseAccess.status === 'fulfilled' && databaseAccess.value) {
          const dbData = databaseAccess.value;
          const count = dbData.total !== undefined ? dbData.total : (dbData.access_count !== undefined ? dbData.access_count : 0);
          setDatabaseAccessCount(count);
          console.log('✅ Database access loaded:', count);
        } else {
          setDatabaseAccessCount(0);
        }

      } catch (error) {
        console.error('❌ Error fetching footfall data:', error);
        toast({
          title: 'Error',
          description: 'Failed to fetch footfall data. Please try again.',
          status: 'error',
          duration: 3000,
          isClosable: true,
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchAllData();
  }, [selectedDate, selectedMonth, selectedYear, customDateRange, filterPeriod, selectedBatch, selectedGender]);

  const academicInfo = getDateRangeAcademicInfo();

  // =========================
  // RENDER
  // =========================

  return (
    <Box mt={6}>
      {/* PRINT-ONLY HEADER */}
      <Box className="print-only" display="none" mb={4} style={{ display: 'none' }}>
        <Text fontSize="2xl" fontWeight="bold" mb={2}>FLAME Library Analytics Dashboard</Text>
        <Text fontSize="md" color="gray.600">
          {filterPeriod === 'day' && selectedDate && `Date: ${selectedDate}`}
          {filterPeriod === 'month' && selectedMonth && selectedYear && 
            `Period: ${months.find(m => m.value === selectedMonth)?.label} ${selectedYear}`}
          {filterPeriod === 'custom' && customDateRange.start && customDateRange.end && 
            `Period: ${customDateRange.start} to ${customDateRange.end}`}
          {selectedBatch !== 'all' && ` | Batch: ${selectedBatch}`}
          {selectedGender !== 'all' && ` | Gender: ${selectedGender}`}
        </Text>
        <Text fontSize="sm" color="gray.500">Generated: {new Date().toLocaleString()}</Text>
      </Box>
      
      {/* FILTERS CARD */}
      <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="sm" mb={6} className="no-print">
        <CardHeader>
          <VStack align="start" spacing={0}>
            <Text fontSize="lg" fontWeight="bold">🔍 Filters & Date Selection</Text>
            <Text fontSize="xs" color="gray.500">All visualizations update automatically when filters change</Text>
          </VStack>
        </CardHeader>
        <CardBody pt={0}>
          <VStack spacing={4} align="stretch">
            {/* Time Period Selection */}
            <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
              <Box>
                <Text fontSize="sm" mb={2} fontWeight="medium">Select Filter Type</Text>
                <Select value={filterPeriod} onChange={(e) => handleFilterPeriodChange(e.target.value)}>
                  <option value="day">Specific Day</option>
                  <option value="month">Specific Month</option>
                  <option value="custom">Custom Date Range</option>
                </Select>
              </Box>
              <Box>
                <Text fontSize="sm" mb={2} fontWeight="medium">Batch Filter</Text>
                <Select value={selectedBatch} onChange={(e) => setSelectedBatch(e.target.value)}>
                  <option value="all">All Batches</option>
                  {availableBatches.map(batch => (
                    <option key={batch} value={batch}>
                      {batch}
                    </option>
                  ))}
                </Select>
              </Box>
              <Box>
                <Text fontSize="sm" mb={2} fontWeight="medium">Gender Filter</Text>
                <Select value={selectedGender} onChange={(e) => setSelectedGender(e.target.value)}>
                  <option value="all">All</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </Select>
              </Box>
            </SimpleGrid>

            {/* Academic Period Label */}
            {academicInfo && (
              <Box 
                p={3} 
                bg={`${academicInfo.color}.50`} 
                borderLeft="4px solid"
                borderLeftColor={`${academicInfo.color}.500`}
                borderRadius="md"
              >
                <HStack spacing={3}>
                  <Icon 
                    as={CalendarIcon} 
                    boxSize={5} 
                    color={`${academicInfo.color}.600`}
                  />
                  <Box>
                    <HStack spacing={2}>
                      <Badge colorScheme={academicInfo.color} fontSize="xs" fontWeight="bold">
                        {academicInfo.type}
                      </Badge>
                      <Text fontSize="sm" fontWeight="medium" color={`${academicInfo.color}.700`}>
                        {academicInfo.period}
                      </Text>
                    </HStack>
                  </Box>
                </HStack>
              </Box>
            )}

            {/* Date Selection Based on Period Type */}
            {filterPeriod === 'day' && (
              <Box p={4} bg={cardBg} borderRadius="lg" border="1px solid" borderColor={borderColor}>
                <HStack spacing={4} align="end">
                  <FormControl flex={1}>
                    <FormLabel fontSize="sm">Select Date</FormLabel>
                    <Input 
                      type="date" 
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      max={new Date().toISOString().split('T')[0]}
                    />
                  </FormControl>
                </HStack>
              </Box>
            )}

            {filterPeriod === 'month' && (
              <Box p={4} bg={cardBg} borderRadius="lg" border="1px solid" borderColor={borderColor}>
                <HStack spacing={4} align="end">
                  <FormControl flex={1}>
                    <FormLabel fontSize="sm">Select Month</FormLabel>
                    <Select 
                      placeholder="Choose month"
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                    >
                      {months.map(month => (
                        <option key={month.value} value={month.value}>
                          {month.label}
                        </option>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControl flex={1}>
                    <FormLabel fontSize="sm">Select Year</FormLabel>
                    <Select 
                      placeholder="Choose year"
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(e.target.value)}
                    >
                      {years.map(year => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                    </Select>
                  </FormControl>
                </HStack>
              </Box>
            )}

            {filterPeriod === 'custom' && (
              <Box p={4} bg={cardBg} borderRadius="lg" border="1px solid" borderColor={borderColor}>
                <VStack spacing={3} align="stretch">
                  <HStack justify="space-between">
                    <Text fontSize="sm" fontWeight="bold">Custom Date Range</Text>
                    {customDateRange.start && customDateRange.end && (
                      <Badge colorScheme="blue" fontSize="xs">
                        {Math.ceil((new Date(customDateRange.end) - new Date(customDateRange.start)) / (1000 * 60 * 60 * 24) + 1)} days
                      </Badge>
                    )}
                  </HStack>
                  <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
                    <FormControl>
                      <FormLabel fontSize="sm">Start Date</FormLabel>
                      <Input 
                        type="date" 
                        value={customDateRange.start}
                        onChange={(e) => setCustomDateRange({ ...customDateRange, start: e.target.value })}
                        max={new Date().toISOString().split('T')[0]}
                      />
                    </FormControl>
                    <FormControl>
                      <FormLabel fontSize="sm">End Date</FormLabel>
                      <Input 
                        type="date" 
                        value={customDateRange.end}
                        onChange={(e) => setCustomDateRange({ ...customDateRange, end: e.target.value })}
                        max={new Date().toISOString().split('T')[0]}
                        min={customDateRange.start}
                      />
                    </FormControl>
                  </SimpleGrid>
                </VStack>
              </Box>
            )}

            {/* Current Selection Display */}
            {(selectedDate || selectedMonth || selectedYear || customDateRange.start) && (
              <HStack spacing={2} flexWrap="wrap">
                <Text fontSize="sm" fontWeight="medium">Active Filters:</Text>
                {selectedDate && (
                  <Badge colorScheme="blue" fontSize="sm">
                    📅 Date: {new Date(selectedDate).toLocaleDateString()}
                  </Badge>
                )}
                {selectedMonth && selectedYear && (
                  <Badge colorScheme="purple" fontSize="sm">
                    📅 {months.find(m => m.value === selectedMonth)?.label} {selectedYear}
                  </Badge>
                )}
                {customDateRange.start && customDateRange.end && (
                  <Badge colorScheme="orange" fontSize="sm">
                    📅 {new Date(customDateRange.start).toLocaleDateString()} - {new Date(customDateRange.end).toLocaleDateString()}
                  </Badge>
                )}
                {selectedBatch !== 'all' && (
                  <Badge colorScheme="green" fontSize="sm">
                    👥 Batch: {selectedBatch}
                  </Badge>
                )}
                {selectedGender !== 'all' && (
                  <Badge colorScheme="pink" fontSize="sm">
                    🚻 Gender: {selectedGender}
                  </Badge>
                )}
                <Button 
                  size="xs" 
                  colorScheme="red" 
                  variant="ghost"
                  onClick={() => {
                    setSelectedDate('');
                    setSelectedMonth('');
                    setSelectedYear('');
                    setCustomDateRange({ start: '', end: '' });
                    setSelectedBatch('all');
                    setSelectedGender('all');
                  }}
                >
                  Clear All
                </Button>
              </HStack>
            )}
          </VStack>
        </CardBody>
      </Card>

      {/* Reports & Analytics Section */}
      <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="sm" mb={6}>
        <CardBody>
          <HStack justify="space-between" align="center">
            <HStack spacing={3}>
              <Icon as={CalendarIcon} boxSize={5} color="blue.500" />
              <VStack align="start" spacing={0}>
                <Text fontSize="md" fontWeight="bold">📊 Reports & Analytics</Text>
                <Text fontSize="xs" color="gray.500">Download detailed reports for the selected period</Text>
              </VStack>
            </HStack>
            <Menu>
              <MenuButton 
                as={Button} 
                rightIcon={<ArrowDownTrayIcon width="16px" />} 
                colorScheme="green"
                leftIcon={<Icon as={EyeIcon} boxSize={4} />}
                size="md"
              >
                View & Download Report
              </MenuButton>
              <MenuList>
                <MenuItem 
                  onClick={() => handleDownloadReport('Excel Full Data')}
                  icon={<Icon as={TableCellsIcon} boxSize={5} color="blue.500" />}
                >
                  <VStack align="start" spacing={0}>
                    <Text fontWeight="bold">Excel - Full Data</Text>
                    <Text fontSize="xs" color="gray.500">Complete records with all columns</Text>
                  </VStack>
                </MenuItem>
              </MenuList>
            </Menu>
          </HStack>
        </CardBody>
      </Card>

      {/* Loading State */}
      {isLoading && (
        <Flex justify="center" align="center" minH="200px">
          <VStack spacing={4}>
            <Spinner size="xl" color="green.500" thickness="4px" />
            <Text color="gray.500">Loading footfall data...</Text>
          </VStack>
        </Flex>
      )}

      {/* CHILD COMPONENTS - All receive filtered data */}
      {!isLoading && footfallData && (
        <Box ref={dashboardRef}>
          {console.log('🎨 Rendering child components with data:', { 
            footfallData, 
            topUsersCount: topUsersData?.length,
            batchDataCount: batchData?.length,
            hasHourlyData: !!hourlyData,
            hasWeeklyData: !!weeklyData,
            timestamp: new Date().toISOString()
          })}
          
          {/* Stats Component */}
          <FootfallStats 
            footfallData={footfallData}
            filterPeriod={filterPeriod}
            hourlyData={hourlyData}
            weeklyData={weeklyData}
            peakDayData={peakDayData}
            capacityData={capacityData}
            databaseAccessCount={databaseAccessCount}
            selectedDate={selectedDate}
            selectedBatch={selectedBatch}
            selectedGender={selectedGender}
            onDatabaseAccessUpdate={setDatabaseAccessCount}
            key={`stats-${JSON.stringify(footfallData)}`}
          />

          {/* Charts Component */}
          <FootfallCharts
            hourlyData={hourlyData}
            weeklyData={weeklyData}
            monthlyData={monthlyData}
            footfallData={footfallData}
            occupancyRateData={occupancyRateData}
            filterPeriod={filterPeriod}
            selectedBatch={selectedBatch}
            selectedGender={selectedGender}
            spansMultipleMonths={spansMultipleMonths()}
            key={`charts-${JSON.stringify(footfallData)}`}
          />

          {/* Analytics Component */}
          <FootfallAnalytics
            topUsersData={topUsersData}
            durationData={durationData}
            batchData={batchData}
            filterPeriod={filterPeriod}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            selectedDate={selectedDate}
            selectedBatch={selectedBatch}
            selectedGender={selectedGender}
            months={months}
            key={`analytics-${batchData?.length}-${JSON.stringify(batchData?.[0])}`}
          />
        </Box>
      )}

      {/* Empty State */}
      {!isLoading && !footfallData && (selectedDate || selectedMonth || customDateRange.start) && (
        <Card bg={bgColor} border="1px solid" borderColor={borderColor} p={8}>
          <VStack spacing={4}>
            <Text fontSize="2xl">📊</Text>
            <Text fontSize="lg" fontWeight="bold">No Data Available</Text>
            <Text fontSize="sm" color="gray.500" textAlign="center">
              No footfall data found for the selected filters. Try different date range or filters.
            </Text>
          </VStack>
        </Card>
      )}
    </Box>
  );
}

export default FootfallDashboard;

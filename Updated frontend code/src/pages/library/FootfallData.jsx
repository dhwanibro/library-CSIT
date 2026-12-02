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
  Select,
  Button,
  Divider,
  Icon,
  useColorModeValue,
  Grid,
  GridItem,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Progress,
  Stat,
  StatLabel,
  StatNumber,
  StatHelpText,
  StatArrow,
  Flex,
  Tag,
  Wrap,
  WrapItem,
  Avatar,
  AvatarGroup,
  Input,
  FormControl,
  FormLabel,
  useDisclosure,
  Spinner,
  useToast,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalCloseButton,
  NumberInput,
  NumberInputField,
  NumberInputStepper,
  NumberIncrementStepper,
  NumberDecrementStepper,
} from '@chakra-ui/react';
import ReportPreviewModal from '../../components/reports/ReportPreviewModal';
import libraryService from '../../services/libraryService';
import {
  ChevronDownIcon,
  ArrowDownTrayIcon,
  CalendarIcon,
  ClockIcon,
  UserGroupIcon,
  ChartBarIcon,
  TrophyIcon,
  DocumentTextIcon,
  SparklesIcon,
  EyeIcon,
  TableCellsIcon,
  AcademicCapIcon,
} from '@heroicons/react/24/outline';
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

function FootfallData() {
  const bgColor = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.600');
  const cardBg = useColorModeValue('gray.50', 'gray.700');
  const toast = useToast();

  // Loading and data states
  const [isLoading, setIsLoading] = useState(false);
  const [footfallData, setFootfallData] = useState(null);
  const [topUsersData, setTopUsersData] = useState([]);
  const [databaseAccessCount, setDatabaseAccessCount] = useState(0);
  const [databaseAccessInput, setDatabaseAccessInput] = useState('0');
  const [isSavingDbAccess, setIsSavingDbAccess] = useState(false);
  
  // Chart data states
  const [hourlyData, setHourlyData] = useState(null);
  const [weeklyData, setWeeklyData] = useState(null);
  const [monthlyData, setMonthlyData] = useState(null);
  const [durationData, setDurationData] = useState(null);
  const [batchData, setBatchData] = useState(null);
  
  const [filterPeriod, setFilterPeriod] = useState('day');
  const [selectedBatch, setSelectedBatch] = useState('all');
  const [selectedGender, setSelectedGender] = useState('all');
  const [availableBatches, setAvailableBatches] = useState([]);
  
  // Date selection states
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedMonth, setSelectedMonth] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [customDateRange, setCustomDateRange] = useState({ start: '', end: '' });
  
  // Report modal state
  const { isOpen: isReportOpen, onOpen: onReportOpen, onClose: onReportClose } = useDisclosure();
  const [reportType, setReportType] = useState('');
  const [reportMonth, setReportMonth] = useState({ month: 'October', year: '2025' });
  
  // Database access modal state
  const { isOpen: isDbAccessOpen, onOpen: onDbAccessOpen, onClose: onDbAccessClose } = useDisclosure();

  // Generate years (current year and past 5 years)
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 6 }, (_, i) => currentYear - i);
  
  // Months array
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

  // Function to determine academic period and type for a given date
  const getAcademicPeriodInfo = (dateString) => {
    if (!dateString) return null;
    
    const date = new Date(dateString);
    const month = date.getMonth() + 1; // 1-12
    const day = date.getDate();
    const dayOfWeek = date.getDay(); // 0 = Sunday, 6 = Saturday
    
    let period = '';
    let type = '';
    let color = 'blue';
    
    // Determine semester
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
    
    // Check if weekend
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      type = 'Weekend';
      color = 'purple';
      return { period, type, color };
    }
    
    // Check for exam periods (typical exam months)
    if ((month === 11 || month === 12) || (month === 4 || month === 5)) {
      type = 'Exam Period';
      color = 'red';
      return { period, type, color };
    }
    
    // Check for mid-sem (typically mid-October and mid-March)
    if ((month === 10 && day >= 10 && day <= 20) || (month === 3 && day >= 10 && day <= 20)) {
      type = 'Mid-Semester Exams';
      color = 'orange';
      return { period, type, color };
    }
    
    // Regular academic day
    type = 'Regular Academic Week';
    color = 'green';
    return { period, type, color };
  };

  // Helper function to check if custom date range spans multiple months
  const spansMultipleMonths = () => {
    if (!customDateRange.start || !customDateRange.end) return false;
    
    const startDate = new Date(customDateRange.start);
    const endDate = new Date(customDateRange.end);
    
    const startMonth = startDate.getMonth();
    const startYear = startDate.getFullYear();
    const endMonth = endDate.getMonth();
    const endYear = endDate.getFullYear();
    
    // Different years means definitely multiple months
    if (startYear !== endYear) return true;
    
    // Same year, check if months are different
    return startMonth !== endMonth;
  };

  // Get academic info for selected dates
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

  const academicInfo = getDateRangeAcademicInfo();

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

  // Fetch data from API when filters change
  useEffect(() => {
    const fetchFootfallData = async () => {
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
          // Get first and last day of selected month
          const monthIndex = parseInt(selectedMonth) - 1; // 0-indexed (0=Jan, 11=Dec)
          const lastDay = new Date(selectedYear, monthIndex + 1, 0); // Day 0 of next month = last day of current month
          
          // Format dates using the selected month directly (not from Date object to avoid timezone issues)
          const padZero = (num) => String(num).padStart(2, '0');
          filters.startDate = `${selectedYear}-${padZero(selectedMonth)}-01`;
          filters.endDate = `${selectedYear}-${padZero(selectedMonth)}-${padZero(lastDay.getDate())}`;
        } else if (filterPeriod === 'custom' && customDateRange.start && customDateRange.end) {
          filters.startDate = customDateRange.start;
          filters.endDate = customDateRange.end;
        } else {
          // No valid date range selected
          setIsLoading(false);
          return;
        }

        console.log('Fetching footfall data with filters:', filters);
        console.log('Date range:', filters.startDate, 'to', filters.endDate);

        // Fetch aggregated footfall summary (unique users counted correctly)
        const summaryData = await libraryService.getFootfallSummary(filters);
        console.log('Footfall summary received:', summaryData);
        
        // Process and set the summary data
        if (summaryData && summaryData.unique_visitors !== undefined) {
          const aggregated = {
            total: parseInt(summaryData.total_sessions) || 0,
            uniqueUsers: parseInt(summaryData.unique_visitors) || 0,
            averageDuration: summaryData.avg_duration_minutes ? `${Math.floor(parseFloat(summaryData.avg_duration_minutes) / 60)}h ${Math.round(parseFloat(summaryData.avg_duration_minutes) % 60)}m` : '0h 0m',
            totalHours: parseInt(summaryData.total_hours_minutes) || 0,
            male_count: parseInt(summaryData.male_count) || 0,
            female_count: parseInt(summaryData.female_count) || 0,
          };
          
          setFootfallData(aggregated);
        } else {
          toast({
            title: 'No Data',
            description: 'No footfall data found for the selected filters.',
            status: 'info',
            duration: 3000,
            isClosable: true,
          });
        }

        // Fetch database access count based on filter type
        try {
          let dbAccessParams = {};
          if (filterPeriod === 'day' && selectedDate) {
            dbAccessParams = { date: selectedDate };
          } else if (filterPeriod === 'custom' && filters.startDate && filters.endDate) {
            dbAccessParams = { startDate: filters.startDate, endDate: filters.endDate };
          } else if (filterPeriod === 'month' && selectedMonth && selectedYear) {
            const monthNum = selectedMonth;
            dbAccessParams = { month: monthNum, year: selectedYear };
          } else {
            // Default to today if no filter is selected
            const today = new Date().toISOString().split('T')[0];
            dbAccessParams = { date: today };
          }
          
          if (Object.keys(dbAccessParams).length > 0) {
            const dbAccessData = await libraryService.getDatabaseAccess(dbAccessParams);
            if (dbAccessData.total !== undefined) {
              setDatabaseAccessCount(dbAccessData.total);
            } else if (dbAccessData.access_count !== undefined) {
              setDatabaseAccessCount(dbAccessData.access_count);
            } else {
              setDatabaseAccessCount(0);
            }
          }
        } catch (err) {
          console.warn('Failed to fetch database access:', err.message);
          setDatabaseAccessCount(0);
        }

        // Fetch top users
        console.log('Fetching top users with filters:', { ...filters, limit: 10 });
        const topUsers = await libraryService.getTopUsers({ ...filters, limit: 10 });
        console.log('Top users received:', topUsers);
        setTopUsersData(topUsers);

        // Fetch chart data - each in its own try-catch to prevent one failure from breaking others
        // Hourly pattern (only for single day)
        if (filterPeriod === 'day' && selectedDate) {
          try {
            const hourly = await libraryService.getHourlyPattern(selectedDate, filters);
            setHourlyData(hourly);
          } catch (err) {
            console.warn('Failed to fetch hourly pattern:', err.message);
          }
        }

        // Weekly pattern
        try {
          const weekly = await libraryService.getWeeklyPattern(filters);
          setWeeklyData(weekly);
        } catch (err) {
          console.warn('Failed to fetch weekly pattern:', err.message);
        }

        // Monthly trend (for selected year or current year)
        try {
          const year = selectedYear || currentYear;
          const monthly = await libraryService.getMonthlyTrend(year, filters);
          setMonthlyData(monthly);
        } catch (err) {
          console.warn('Failed to fetch monthly trend:', err.message);
        }

        // Duration breakdown
        try {
          const duration = await libraryService.getDurationBreakdown(filters);
          setDurationData(duration);
        } catch (err) {
          console.warn('Failed to fetch duration breakdown:', err.message);
        }

        // Batch distribution
        try {
          const batch = await libraryService.getBatchDistribution(filters);
          console.log('Batch distribution received:', batch);
          setBatchData(batch);
        } catch (err) {
          console.warn('Failed to fetch batch distribution:', err.message);
        }

      } catch (error) {
        console.error('Error fetching footfall data:', error);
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

    fetchFootfallData();
  }, [selectedDate, selectedMonth, selectedYear, customDateRange, filterPeriod, selectedBatch, selectedGender]);

  // Mock data - in production this would come from API (fallback for when no data is loaded yet)
  const mockFootfallData = {
    total: 1247,
    growth: 12.5,
    peakHour: '2:00 PM - 3:00 PM',
    peakDay: 'Tuesday',
    averageDuration: '2h 45m',
    totalHours: 3429,
    uniqueUsers: 892,
    repeatVisitors: 355,
    newVisitors: 537,
    avgVisitsPerUser: 1.4,
    capacityUtilization: 68.5,
    peakCapacity: 95.2,
  };

  // Use real data if available, otherwise use mock data
  const displayData = footfallData ? {
    total: footfallData.total || 0,
    uniqueUsers: footfallData.uniqueUsers || 0,
    averageDuration: footfallData.averageDuration || '0h 0m',
    totalHours: Math.floor((footfallData.totalHours || 0) / 60), // Convert minutes to hours
    male_count: footfallData.male_count || 0,
    female_count: footfallData.female_count || 0,
    growth: mockFootfallData.growth, // Keep mock for now
    peakHour: mockFootfallData.peakHour,
    peakDay: mockFootfallData.peakDay,
    repeatVisitors: mockFootfallData.repeatVisitors,
    newVisitors: mockFootfallData.newVisitors,
    avgVisitsPerUser: mockFootfallData.avgVisitsPerUser,
    capacityUtilization: mockFootfallData.capacityUtilization,
    peakCapacity: mockFootfallData.peakCapacity,
  } : mockFootfallData;

  // Batch Distribution Data - use real data if available
  const batchColors = ['blue', 'green', 'purple', 'orange', 'pink', 'cyan', 'red', 'teal', 'yellow', 'indigo'];
  const displayBatchData = batchData && batchData.length > 0
    ? batchData.map((b, idx) => ({
        batch: b.batch || b.batch_name || b.name || 'Unknown',
        count: b.sessions || b.count || b.total_sessions || b.session_count || 0,
        percentage: b.percentage || parseFloat(b.percentage_of_total) || 0,
        color: batchColors[idx % batchColors.length]
      }))
    : [
        { batch: 'UG1', count: 245, percentage: 19.6, color: 'blue' },
        { batch: 'UG2', count: 289, percentage: 23.2, color: 'green' },
        { batch: 'UG3', count: 198, percentage: 15.9, color: 'purple' },
        { batch: 'UG4', count: 213, percentage: 17.1, color: 'orange' },
        { batch: 'PG1', count: 134, percentage: 10.7, color: 'pink' },
        { batch: 'PG2', count: 98, percentage: 7.9, color: 'cyan' },
        { batch: 'PHD', count: 52, percentage: 4.2, color: 'red' },
        { batch: 'Staff', count: 18, percentage: 1.4, color: 'teal' },
      ];
  
  console.log('Batch data state:', batchData);
  console.log('Display batch data:', displayBatchData);

  // Map API top users data with colors
  const colorScheme = ['gold', 'silver', 'bronze', 'blue', 'green', 'purple', 'orange', 'pink', 'cyan', 'teal'];
  const displayTopUsers = (topUsersData && topUsersData.length > 0)
    ? topUsersData.map((user, idx) => ({
        name: user.name || 'Unknown',
        rollNo: user.employee_code || user.roll_no || user.student_no || 'N/A',
        batch: user.batch || 'N/A',
        duration: user.duration || '0h',
        visits: user.total_visits || 0,
        avgDurationMinutes: parseFloat(user.avg_duration_per_visit || user.avg_duration_minutes || 0),
        color: colorScheme[idx] || 'gray'
      }))
    : [
        { name: 'Rahul Kumar', rollNo: 'UG2-2023-045', batch: 'UG2', duration: '156h', visits: 87, avgDurationMinutes: 107, color: 'gold' },
        { name: 'Ananya Singh', rollNo: 'UG1-2024-012', batch: 'UG1', duration: '142h', visits: 79, avgDurationMinutes: 108, color: 'silver' },
        { name: 'Arjun Mehta', rollNo: 'UG3-2022-089', batch: 'UG3', duration: '138h', visits: 76, avgDurationMinutes: 109, color: 'bronze' },
        { name: 'Priya Sharma', rollNo: 'PG1-2023-023', batch: 'PG1', duration: '134h', visits: 74, avgDurationMinutes: 109, color: 'blue' },
        { name: 'Vikram Reddy', rollNo: 'UG4-2021-056', batch: 'UG4', duration: '129h', visits: 71, avgDurationMinutes: 109, color: 'green' },
        { name: 'Sneha Patel', rollNo: 'UG2-2023-034', batch: 'UG2', duration: '125h', visits: 68, avgDurationMinutes: 110, color: 'purple' },
        { name: 'Karthik Raj', rollNo: 'PG2-2023-015', batch: 'PG2', duration: '121h', visits: 65, avgDurationMinutes: 112, color: 'orange' },
        { name: 'Divya Menon', rollNo: 'UG1-2024-078', batch: 'UG1', duration: '118h', visits: 63, avgDurationMinutes: 112, color: 'pink' },
        { name: 'Aditya Verma', rollNo: 'PHD-2020-007', batch: 'PHD', duration: '115h', visits: 60, avgDurationMinutes: 115, color: 'cyan' },
        { name: 'Neha Gupta', rollNo: 'UG3-2022-091', batch: 'UG3', duration: '112h', visits: 58, avgDurationMinutes: 116, color: 'teal' },
      ];

  // Stay Duration Data - use real data if available
  const stayDurationData = durationData && durationData.length > 0 
    ? durationData.map(d => ({
        duration: d.duration_range || d.duration,
        count: d.count || 0,
        percentage: d.percentage || 0
      }))
    : [
        { duration: '< 1 hour', count: 234, percentage: 18.8 },
        { duration: '1-2 hours', count: 387, percentage: 31.0 },
        { duration: '2-3 hours', count: 298, percentage: 23.9 },
        { duration: '3-4 hours', count: 189, percentage: 15.2 },
        { duration: '4-5 hours', count: 97, percentage: 7.8 },
        { duration: '> 5 hours', count: 42, percentage: 3.4 },
      ];

  // Peak Hours Data - use real data if available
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

  const genderData = {
    labels: ['Male', 'Female'],
    datasets: [
      {
        data: [displayData.male_count || 0, displayData.female_count || 0],
        backgroundColor: ['rgba(59, 130, 246, 0.8)', 'rgba(236, 72, 153, 0.8)'],
        borderColor: ['rgba(59, 130, 246, 1)', 'rgba(236, 72, 153, 1)'],
        borderWidth: 2,
      },
    ],
  };

  // Weekly Trend Data - use real data if available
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

  // Monthly Trend Data - use real data if available
  const monthlyTrendData = monthlyData && monthlyData.length > 0 ? {
    labels: monthlyData.map(m => {
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return monthNames[parseInt(m.month) - 1] || m.month;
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

  const entryExitData = {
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

  const batchComparisonData = {
    labels: ['UG1', 'UG2', 'UG3', 'UG4', 'PG1', 'PG2', 'PHD', 'Staff'],
    datasets: [
      {
        label: 'This Period',
        data: [245, 289, 198, 213, 134, 98, 52, 18],
        backgroundColor: 'rgba(48, 73, 69, 0.8)',
        borderColor: 'rgba(48, 73, 69, 1)',
        borderWidth: 2,
      },
      {
        label: 'Previous Period',
        data: [223, 267, 189, 201, 145, 102, 48, 21],
        backgroundColor: 'rgba(156, 163, 175, 0.8)',
        borderColor: 'rgba(156, 163, 175, 1)',
        borderWidth: 2,
      },
    ],
  };

  const occupancyData = {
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

  const dayWiseComparisonData = {
    labels: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    datasets: [
      {
        label: 'Avg This Month',
        data: [1123, 1456, 1289, 1398, 1534, 987, 456],
        backgroundColor: 'rgba(59, 130, 246, 0.8)',
        borderColor: 'rgba(59, 130, 246, 1)',
        borderWidth: 2,
      },
      {
        label: 'Avg Last Month',
        data: [1089, 1398, 1256, 1345, 1478, 934, 423],
        backgroundColor: 'rgba(156, 163, 175, 0.8)',
        borderColor: 'rgba(156, 163, 175, 1)',
        borderWidth: 2,
      },
    ],
  };

  const handleDownloadReport = async (format) => {
    try {
      // Build filter object
      const filters = {
        startDate: filterPeriod === 'day' ? selectedDate : 
                  filterPeriod === 'month' ? (() => {
                    const padZero = (num) => String(num).padStart(2, '0');
                    return `${selectedYear}-${padZero(selectedMonth)}-01`;
                  })() :
                  customDateRange.start,
        endDate: filterPeriod === 'day' ? selectedDate :
                filterPeriod === 'month' ? (() => {
                  const monthIndex = parseInt(selectedMonth) - 1;
                  const lastDay = new Date(selectedYear, monthIndex + 1, 0);
                  const padZero = (num) => String(num).padStart(2, '0');
                  return `${selectedYear}-${padZero(selectedMonth)}-${padZero(lastDay.getDate())}`;
                })() :
                customDateRange.end,
        batch: selectedBatch !== 'all' ? selectedBatch : undefined,
        gender: selectedGender !== 'all' ? selectedGender : undefined,
        filterType: filterPeriod
      };

      if (format === 'Excel Full Data' || format === 'PDF Summary' || format === 'Excel Summary') {
        // Determine month and year for report modal
        let month = 'October';
        let year = '2025';
        
        if (selectedMonth && selectedYear) {
          const monthName = months.find(m => m.value === selectedMonth)?.label || 'October';
          month = monthName;
          year = selectedYear;
        } else if (selectedDate) {
          const date = new Date(selectedDate);
          month = date.toLocaleString('default', { month: 'long' });
          year = date.getFullYear().toString();
        }
        
        setReportMonth({ month, year });

        if (format === 'Excel Full Data') {
          setReportType('excel-full');
        } else if (format === 'PDF Summary') {
          setReportType('pdf');
        } else {
          setReportType('excel-summary');
        }

        onReportOpen();
      }
    } catch (error) {
      toast({ 
        title: 'Error generating report', 
        description: error.message, 
        status: 'error', 
        duration: 5000 
      });
    }
  };

  const getMedalIcon = (index) => {
    if (index === 0) return '🥇';
    if (index === 1) return '🥈';
    if (index === 2) return '🥉';
    return `${index + 1}.`;
  };

  // Handle database access save
  const handleSaveDatabaseAccess = async () => {
    try {
      setIsSavingDbAccess(true);
      const count = parseInt(databaseAccessInput) || 0;
      const dateToSave = selectedDate; // This is already validated to be a specific day
      
      await libraryService.saveDatabaseAccess(dateToSave, count);
      setDatabaseAccessCount(count);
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
    setDatabaseAccessInput(databaseAccessCount.toString());
    onDbAccessOpen();
  };

  return (
    <Box mt={6}>
      {/* Loading State */}
      {isLoading && (
        <Flex justify="center" align="center" minH="200px">
          <VStack spacing={4}>
            <Spinner size="xl" color="green.500" thickness="4px" />
            <Text color="gray.500">Loading footfall data...</Text>
          </VStack>
        </Flex>
      )}

      {/* Filters Section */}
      <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="sm" mb={6}>
        <CardHeader>
          <HStack justify="space-between" flexWrap="wrap" gap={4}>
            <VStack align="start" spacing={0}>
              <Text fontSize="lg" fontWeight="bold">🔍 Filters & Reports</Text>
              <Text fontSize="xs" color="gray.500">Filter data and generate monthly reports</Text>
            </VStack>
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
        </CardHeader>
        <CardBody pt={0}>
          <VStack spacing={4} align="stretch">
            {/* Time Period Selection */}
            <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
              <Box>
                <Text fontSize="sm" mb={2} fontWeight="medium">Select Filter Type</Text>
                <Select value={filterPeriod} onChange={(e) => setFilterPeriod(e.target.value)}>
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
                    as={academicInfo.type === 'Weekend' ? ClockIcon : 
                        academicInfo.type.includes('Exam') ? DocumentTextIcon : 
                        academicInfo.type === 'Holiday' ? SparklesIcon : CalendarIcon} 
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
                  <Button colorScheme="blue" leftIcon={<Icon as={CalendarIcon} boxSize={4} />}>
                    Apply
                  </Button>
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
                  <Button colorScheme="blue" leftIcon={<Icon as={CalendarIcon} boxSize={4} />}>
                    Apply
                  </Button>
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
                  <Button 
                    colorScheme="blue" 
                    leftIcon={<Icon as={CalendarIcon} boxSize={4} />}
                    alignSelf="end"
                    size="sm"
                    isDisabled={!customDateRange.start || !customDateRange.end}
                  >
                    Apply Date Range
                  </Button>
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
                {selectedYear && !selectedMonth && (
                  <Badge colorScheme="green" fontSize="sm">
                    📅 Year: {selectedYear}
                  </Badge>
                )}
                {customDateRange.start && customDateRange.end && (
                  <Badge colorScheme="orange" fontSize="sm">
                    📅 {new Date(customDateRange.start).toLocaleDateString()} - {new Date(customDateRange.end).toLocaleDateString()}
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
                  }}
                >
                  Clear All
                </Button>
              </HStack>
            )}
          </VStack>
        </CardBody>
      </Card>

      {/* Overview Stats - Row 1 */}
      <SimpleGrid columns={{ base: 1, sm: 2, md: 3, lg: 4, xl: 5 }} spacing={6} mb={6}>
        <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md" _hover={{ shadow: 'lg', transform: 'translateY(-2px)' }} transition="all 0.2s">
          <CardBody>
            <Stat>
              <HStack justify="space-between" mb={2}>
                <StatLabel fontSize="sm" fontWeight="medium">Total Footfall</StatLabel>
                <Icon as={UserGroupIcon} boxSize={5} color="blue.400" />
              </HStack>
              <StatNumber fontSize="3xl" color="blue.500" fontWeight="bold">{displayData.total.toLocaleString()}</StatNumber>
              <StatHelpText>
                <StatArrow type="increase" />
                {displayData.growth}% from last period
              </StatHelpText>
              <Progress value={displayData.growth} colorScheme="blue" size="xs" mt={2} borderRadius="full" />
            </Stat>
          </CardBody>
        </Card>

        <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md" _hover={{ shadow: 'lg', transform: 'translateY(-2px)' }} transition="all 0.2s">
          <CardBody>
            <Stat>
              <HStack justify="space-between" mb={2}>
                <StatLabel fontSize="sm" fontWeight="medium">Unique Users</StatLabel>
                <Icon as={UserGroupIcon} boxSize={5} color="purple.400" />
              </HStack>
              <StatNumber fontSize="3xl" color="purple.500" fontWeight="bold">{displayData.uniqueUsers}</StatNumber>
              <StatHelpText>
                <HStack spacing={2} fontSize="xs">
                  <Badge colorScheme="green">{displayData.newVisitors} new</Badge>
                  <Badge colorScheme="blue">{displayData.repeatVisitors} repeat</Badge>
                </HStack>
              </StatHelpText>
              <Text fontSize="xs" color="gray.500" mt={2}>Avg {displayData.avgVisitsPerUser} visits/user</Text>
            </Stat>
          </CardBody>
        </Card>

        <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md" _hover={{ shadow: 'lg', transform: 'translateY(-2px)' }} transition="all 0.2s">
          <CardBody>
            <Stat>
              <HStack justify="space-between" mb={2}>
                <StatLabel fontSize="sm" fontWeight="medium">Total Hours</StatLabel>
                <Icon as={ClockIcon} boxSize={5} color="green.400" />
              </HStack>
              <StatNumber fontSize="3xl" color="green.500" fontWeight="bold">{displayData.totalHours.toLocaleString()}h</StatNumber>
              <StatHelpText>
                Avg: {displayData.averageDuration} per visit
              </StatHelpText>
              <Text fontSize="xs" color="gray.500" mt={2}>Study time tracked</Text>
            </Stat>
          </CardBody>
        </Card>

        <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md" _hover={{ shadow: 'lg', transform: 'translateY(-2px)' }} transition="all 0.2s">
          <CardBody>
            <Stat>
              <HStack justify="space-between" mb={2}>
                <StatLabel fontSize="sm" fontWeight="medium">Capacity Usage</StatLabel>
                <Icon as={ChartBarIcon} boxSize={5} color="orange.400" />
              </HStack>
              <StatNumber fontSize="3xl" color="orange.500" fontWeight="bold">{displayData.capacityUtilization}%</StatNumber>
              <StatHelpText>
                Peak: {displayData.peakCapacity}%
              </StatHelpText>
              <Progress value={displayData.capacityUtilization} colorScheme="orange" size="xs" mt={2} borderRadius="full" />
            </Stat>
          </CardBody>
        </Card>

        <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md" _hover={{ shadow: 'lg', transform: 'translateY(-2px)' }} transition="all 0.2s" minW="200px">
          <CardBody>
            <Stat>
              <HStack justify="space-between" mb={2}>
                <HStack flex={1}>
                  <StatLabel fontSize="sm" fontWeight="medium">Database Access</StatLabel>
                  {filterPeriod === 'day' && selectedDate && (
                    <Button 
                      size="xs" 
                      variant="ghost" 
                      colorScheme="teal"
                      onClick={handleOpenDbAccessEdit}
                      leftIcon={<Text fontSize="xs">✏️</Text>}
                    >
                      Edit
                    </Button>
                  )}
                </HStack>
                <Icon as={AcademicCapIcon} boxSize={5} color="teal.400" />
              </HStack>
              <StatNumber fontSize="3xl" color="teal.500" fontWeight="bold">{databaseAccessCount.toLocaleString()}</StatNumber>
              <StatHelpText>
                {filterPeriod === 'day' && selectedDate ? (
                  <Text fontSize="xs">Site visits on {new Date(selectedDate).toLocaleDateString()}</Text>
                ) : filterPeriod === 'month' && selectedMonth && selectedYear ? (
                  <Text fontSize="xs">Total for the month</Text>
                ) : filterPeriod === 'custom' ? (
                  <Text fontSize="xs">Total for date range</Text>
                ) : (
                  <Text fontSize="xs">Site visits</Text>
                )}
              </StatHelpText>
            </Stat>
          </CardBody>
        </Card>
      </SimpleGrid>

      {/* Overview Stats - Row 2 */}
      <SimpleGrid columns={{ base: 1, md: 3 }} spacing={6} mb={6}>
        <Card bg="blue.50" border="2px solid" borderColor="blue.200" shadow="md">
          <CardBody>
            <VStack align="start" spacing={2}>
              <HStack>
                <Icon as={ClockIcon} boxSize={6} color="blue.600" />
                <Text fontSize="sm" fontWeight="bold" color="blue.800">PEAK HOUR</Text>
              </HStack>
              <Text fontSize="2xl" fontWeight="bold" color="blue.600">{displayData.peakHour}</Text>
              <HStack justify="space-between" w="100%">
                <Text fontSize="sm" color="blue.700">267 visitors</Text>
                <Badge colorScheme="blue">Highest</Badge>
              </HStack>
            </VStack>
          </CardBody>
        </Card>

        {/* Peak Day - Only show for date range and month filters */}
        {filterPeriod !== 'day' && (
          <Card bg="green.50" border="2px solid" borderColor="green.200" shadow="md">
            <CardBody>
              <VStack align="start" spacing={2}>
                <HStack>
                  <Icon as={CalendarIcon} boxSize={6} color="green.600" />
                  <Text fontSize="sm" fontWeight="bold" color="green.800">PEAK DAY</Text>
                </HStack>
                <Text fontSize="2xl" fontWeight="bold" color="green.600">{displayData.peakDay}</Text>
                <HStack justify="space-between" w="100%">
                  <Text fontSize="sm" color="green.700">1,534 visitors</Text>
                  <Badge colorScheme="green">Busiest</Badge>
                </HStack>
              </VStack>
            </CardBody>
          </Card>
        )}

        <Card bg="purple.50" border="2px solid" borderColor="purple.200" shadow="md">
          <CardBody>
            <VStack align="start" spacing={2}>
              <HStack>
                <Icon as={ClockIcon} boxSize={6} color="purple.600" />
                <Text fontSize="sm" fontWeight="bold" color="purple.800">AVG STAY TIME</Text>
              </HStack>
              <Text fontSize="2xl" fontWeight="bold" color="purple.600">{displayData.averageDuration}</Text>
              <HStack justify="space-between" w="100%">
                <Text fontSize="sm" color="purple.700">Per visit</Text>
                <Badge colorScheme="purple">Engagement</Badge>
              </HStack>
            </VStack>
          </CardBody>
        </Card>
      </SimpleGrid>

      {/* Charts Row 1 - Peak Hours & Gender */}
      <Grid templateColumns={{ base: '1fr', lg: '2fr 1fr' }} gap={6} mb={6}>
        {/* Peak Hours Chart */}
        <GridItem>
          <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md">
            <CardHeader>
              <HStack justify="space-between">
                <VStack align="start" spacing={0}>
                  <Text fontSize="md" fontWeight="bold">📊 Peak Hours Analysis</Text>
                  <Text fontSize="xs" color="gray.500">Hourly footfall distribution</Text>
                </VStack>
                <Badge colorScheme="blue" fontSize="xs">Today</Badge>
              </HStack>
            </CardHeader>
            <CardBody>
              <Box h="300px">
                <Bar
                  data={peakHoursData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: { display: false },
                      title: { display: false },
                    },
                    scales: {
                      y: { 
                        beginAtZero: true,
                        ticks: { font: { size: 11 } },
                      },
                      x: {
                        ticks: { font: { size: 11 } },
                      },
                    },
                  }}
                />
              </Box>
            </CardBody>
          </Card>
        </GridItem>

        {/* Gender Distribution */}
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
                  <Text fontSize="xl" fontWeight="bold" color="blue.600">687</Text>
                  <Text fontSize="xs" color="gray.600">Male (55%)</Text>
                </Box>
                <Box textAlign="center" p={3} bg="pink.50" borderRadius="md">
                  <Text fontSize="xl" fontWeight="bold" color="pink.600">560</Text>
                  <Text fontSize="xs" color="gray.600">Female (45%)</Text>
                </Box>
              </SimpleGrid>
            </CardBody>
          </Card>
        </GridItem>
      </Grid>

      {/* Charts Row 2 - Entry/Exit & Purpose */}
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
                <Bar
                  data={entryExitData}
                  options={{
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
                  }}
                />
              </Box>
            </CardBody>
          </Card>
        </GridItem>

        <GridItem>
          <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md">
            <CardHeader>
              <VStack align="start" spacing={0}>
                <Text fontSize="md" fontWeight="bold">⏰ Hourly Footfall Distribution</Text>
                <Text fontSize="xs" color="gray.500">Visitor concentration by time slot</Text>
              </VStack>
            </CardHeader>
            <CardBody>
              <VStack spacing={3} align="stretch">
                {[
                  { time: '8-10 AM', count: 134, percentage: 10.7, color: 'blue' },
                  { time: '10-12 PM', count: 354, percentage: 28.4, color: 'green' },
                  { time: '12-2 PM', count: 240, percentage: 19.2, color: 'purple' },
                  { time: '2-4 PM', count: 501, percentage: 40.2, color: 'orange' },
                  { time: '4-6 PM', count: 354, percentage: 28.4, color: 'pink' },
                  { time: '6-8 PM', count: 210, percentage: 16.8, color: 'cyan' },
                ].map((slot, idx) => (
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
                      value={slot.percentage}
                      colorScheme={slot.color}
                      size="sm"
                      borderRadius="full"
                      hasStripe
                    />
                  </Box>
                ))}
              </VStack>
              <Divider my={3} />
              <HStack justify="space-around" fontSize="xs">
                <VStack spacing={0}>
                  <Text fontWeight="bold" color="orange.600">Peak Slot</Text>
                  <Text>2-4 PM</Text>
                </VStack>
                <VStack spacing={0}>
                  <Text fontWeight="bold" color="blue.600">Low Slot</Text>
                  <Text>8-10 AM</Text>
                </VStack>
              </HStack>
            </CardBody>
          </Card>
        </GridItem>
      </Grid>

      {/* Occupancy Rate Over Time */}
      <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md" mb={6}>
        <CardHeader>
          <HStack justify="space-between">
            <VStack align="start" spacing={0}>
              <Text fontSize="md" fontWeight="bold">📈 Occupancy Rate Over Time</Text>
              <Text fontSize="xs" color="gray.500">Real-time capacity utilization tracking</Text>
            </VStack>
            <HStack>
              <Badge colorScheme="purple" fontSize="xs">Current: 68.5%</Badge>
              <Badge colorScheme="red" fontSize="xs">Threshold: 80%</Badge>
            </HStack>
          </HStack>
        </CardHeader>
        <CardBody>
          <Box h="300px">
            <Line
              data={occupancyData}
              options={{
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
                    max: 100,
                    ticks: { font: { size: 11 } },
                  },
                  x: {
                    ticks: { font: { size: 11 } },
                  }
                },
              }}
            />
          </Box>
        </CardBody>
      </Card>

      {/* Monthly Trend - Only show for custom date ranges spanning multiple months */}
      {filterPeriod === 'custom' && spansMultipleMonths() && (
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
              <Line
                data={monthlyTrendData}
                options={{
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
                }}
              />
            </Box>
          </CardBody>
        </Card>
      )}

      {/* Weekly Trend - Renamed to "Time Period Analysis" for non-day filters */}
      {filterPeriod !== 'day' && (
        <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md" mb={6}>
          <CardHeader>
            <HStack justify="space-between">
              <VStack align="start" spacing={0}>
                <Text fontSize="md" fontWeight="bold">📈 {filterPeriod === 'month' ? 'Monthly Pattern Analysis' : 'Time Period Analysis'}</Text>
                <Text fontSize="xs" color="gray.500">
                  {filterPeriod === 'month' ? 'Day-wise pattern for the month' : 'Day-wise visitor pattern'}
                </Text>
              </VStack>
              <Badge colorScheme="green" fontSize="xs">
                {filterPeriod === 'month' ? 'Selected Month' : 'Selected Period'}
              </Badge>
            </HStack>
          </CardHeader>
          <CardBody>
            <Box h="300px">
              <Line
                data={weeklyTrendData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: false },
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
                }}
              />
            </Box>
          </CardBody>
        </Card>
      )}

      {/* Comparison Charts Row */}
      <Grid templateColumns={{ base: '1fr', lg: '1fr 1fr' }} gap={6} mb={6}>
        {/* Day-wise Comparison */}
        <GridItem>
          <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md">
            <CardHeader>
              <VStack align="start" spacing={0}>
                <Text fontSize="md" fontWeight="bold">📊 Day-wise Comparison</Text>
                <Text fontSize="xs" color="gray.500">Current vs Previous Month</Text>
              </VStack>
            </CardHeader>
            <CardBody>
              <Box h="300px">
                <Bar
                  data={dayWiseComparisonData}
                  options={{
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
                  }}
                />
              </Box>
            </CardBody>
          </Card>
        </GridItem>

        {/* Batch Comparison */}
        <GridItem>
          <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md">
            <CardHeader>
              <VStack align="start" spacing={0}>
                <Text fontSize="md" fontWeight="bold">📚 Batch-wise Comparison</Text>
                <Text fontSize="xs" color="gray.500">Current vs Previous Period</Text>
              </VStack>
            </CardHeader>
            <CardBody>
              <Box h="300px">
                <Bar
                  data={batchComparisonData}
                  options={{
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
                  }}
                />
              </Box>
            </CardBody>
          </Card>
        </GridItem>
      </Grid>

      {/* Batch-wise Distribution */}
      <Card bg={bgColor} border="1px solid" borderColor={borderColor} shadow="md" mb={6}>
        <CardHeader>
          <HStack justify="space-between">
            <VStack align="start" spacing={0}>
              <Text fontSize="md" fontWeight="bold">📚 Batch-wise Footfall Distribution</Text>
              <Text fontSize="xs" color="gray.500">Detailed breakdown by academic batch</Text>
            </VStack>
            <HStack>
              <Badge colorScheme="blue">Total: {displayBatchData.reduce((sum, item) => sum + item.count, 0)}</Badge>
            </HStack>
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
                  <Text fontSize="sm" fontWeight="bold" color={`${item.color}.600`}>{item.percentage}%</Text>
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
                    <Icon 
                      as={ClockIcon} 
                      boxSize={8} 
                      color="purple.500"
                    />
                    <Text 
                      fontWeight="bold" 
                      fontSize="lg" 
                      color={useColorModeValue('gray.900', 'white')}
                    >
                      {item.duration}
                    </Text>
                    <Text fontSize="3xl" fontWeight="bold" color="purple.600">
                      {item.count}
                    </Text>
                    <HStack spacing={2}>
                      <Text fontSize="sm" fontWeight="medium" color="purple.600">{item.percentage}%</Text>
                      <Text 
                        fontSize="xs" 
                        color={useColorModeValue('gray.600', 'gray.400')}
                      >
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
          
          {/* Stay Duration Insights */}
          <Box mt={6} p={4} bg="purple.50" borderRadius="lg" border="1px solid" borderColor="purple.200">
            <HStack spacing={8} justify="space-around" flexWrap="wrap">
              <VStack>
                <Text fontSize="xs" color="gray.600" fontWeight="medium">MOST COMMON</Text>
                <Text fontSize="xl" fontWeight="bold" color="purple.600">1-2 hours</Text>
                <Badge colorScheme="purple" fontSize="xs">31% of visits</Badge>
              </VStack>
              <Divider orientation="vertical" h="50px" display={{ base: 'none', md: 'block' }} />
              <VStack>
                <Text fontSize="xs" color="gray.600" fontWeight="medium">AVERAGE DURATION</Text>
                <Text fontSize="xl" fontWeight="bold" color="purple.600">2h 45m</Text>
                <Badge colorScheme="green" fontSize="xs">Healthy engagement</Badge>
              </VStack>
              <Divider orientation="vertical" h="50px" display={{ base: 'none', md: 'block' }} />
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
              <Badge colorScheme="blue" fontSize="xs">Total: 1,280 hours</Badge>
              <Badge colorScheme="green" fontSize="xs">667 visits</Badge>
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
                        <Avatar 
                          size="sm" 
                          name={user.name}
                          bg={`${user.color}.500`}
                        />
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
                        <Text fontWeight="bold" color="green.600" fontSize="md">{user.duration}</Text>
                        {idx === 0 && <Badge colorScheme="gold" fontSize="xs">Highest</Badge>}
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
          
          {/* Top Users Summary - Dynamic */}
          {displayTopUsers.length > 0 && (
            <Box mt={6} p={4} bg="yellow.50" borderRadius="lg" border="1px solid" borderColor="yellow.200">
              <SimpleGrid columns={{ base: 1, md: 4 }} spacing={4}>
                <VStack>
                  <Icon as={TrophyIcon} boxSize={6} color="yellow.600" />
                  <Text fontSize="xs" color="gray.600" fontWeight="bold">TOP PERFORMER</Text>
                  <Text fontSize="md" fontWeight="bold" color="yellow.700">{displayTopUsers[0].name}</Text>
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
        monthData={reportMonth}
      />

      {/* Database Access Edit Modal */}
      <Modal isOpen={isDbAccessOpen} onClose={onDbAccessClose}>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Edit Database Access</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <VStack spacing={4} align="stretch">
              <Text fontSize="sm" color="gray.600">
                Enter the database/site access count for {selectedDate ? new Date(selectedDate).toLocaleDateString() : 'this date'}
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

export default FootfallData;

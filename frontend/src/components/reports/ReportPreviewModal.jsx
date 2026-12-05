import { useState } from 'react';
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalCloseButton,
  ModalFooter,
  Button,
  VStack,
  HStack,
  Box,
  Text,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Badge,
  SimpleGrid,
  Stat,
  StatLabel,
  StatNumber,
  StatHelpText,
  Divider,
  Icon,
  useColorModeValue,
  Tabs,
  TabList,
  TabPanels,
  Tab,
  TabPanel,
  Progress,
  Card,
  CardBody,
} from '@chakra-ui/react';
import {
  ArrowDownTrayIcon,
  EyeIcon,
  DocumentTextIcon,
  ChartBarIcon,
  TableCellsIcon,
} from '@heroicons/react/24/outline';
import { Bar, Line, Doughnut } from 'react-chartjs-2';

function ReportPreviewModal({ isOpen, onClose, reportType, monthData }) {
  const bgColor = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.600');
  const cardBg = useColorModeValue('gray.50', 'gray.700');

  // Mock data for demonstration - Expanded for comprehensive reports
  const fullData = [
    { id: 1, name: 'Rahul Kumar', rollNo: 'UG2-2023-045', batch: 'UG2', date: '2025-10-01', entryTime: '09:15 AM', exitTime: '12:30 PM', duration: '3h 15m', purpose: 'Study', gender: 'Male' },
    { id: 2, name: 'Ananya Singh', rollNo: 'UG1-2024-012', batch: 'UG1', date: '2025-10-01', entryTime: '10:00 AM', exitTime: '02:45 PM', duration: '4h 45m', purpose: 'Research', gender: 'Female' },
    { id: 3, name: 'Arjun Mehta', rollNo: 'UG3-2022-089', batch: 'UG3', date: '2025-10-01', entryTime: '11:30 AM', exitTime: '03:15 PM', duration: '3h 45m', purpose: 'Group Discussion', gender: 'Male' },
    { id: 4, name: 'Priya Sharma', rollNo: 'PG1-2023-023', batch: 'PG1', date: '2025-10-02', entryTime: '08:45 AM', exitTime: '01:30 PM', duration: '4h 45m', purpose: 'Research', gender: 'Female' },
    { id: 5, name: 'Vikram Reddy', rollNo: 'UG4-2021-056', batch: 'UG4', date: '2025-10-02', entryTime: '09:00 AM', exitTime: '11:45 AM', duration: '2h 45m', purpose: 'Book Issue', gender: 'Male' },
    { id: 6, name: 'Sneha Patel', rollNo: 'UG2-2023-034', batch: 'UG2', date: '2025-10-03', entryTime: '10:15 AM', exitTime: '04:30 PM', duration: '6h 15m', purpose: 'Study', gender: 'Female' },
    { id: 7, name: 'Karthik Raj', rollNo: 'PG2-2023-015', batch: 'PG2', date: '2025-10-03', entryTime: '02:00 PM', exitTime: '06:00 PM', duration: '4h 00m', purpose: 'Research', gender: 'Male' },
    { id: 8, name: 'Divya Menon', rollNo: 'UG1-2024-078', batch: 'UG1', date: '2025-10-04', entryTime: '09:30 AM', exitTime: '12:00 PM', duration: '2h 30m', purpose: 'Reading', gender: 'Female' },
    { id: 9, name: 'Aditya Verma', rollNo: 'PHD-2020-007', batch: 'PHD', date: '2025-10-04', entryTime: '10:00 AM', exitTime: '05:30 PM', duration: '7h 30m', purpose: 'Research', gender: 'Male' },
    { id: 10, name: 'Neha Gupta', rollNo: 'UG3-2022-091', batch: 'UG3', date: '2025-10-05', entryTime: '11:00 AM', exitTime: '02:15 PM', duration: '3h 15m', purpose: 'Study', gender: 'Female' },
    { id: 11, name: 'Rohan Joshi', rollNo: 'UG1-2024-045', batch: 'UG1', date: '2025-10-06', entryTime: '08:30 AM', exitTime: '11:45 AM', duration: '3h 15m', purpose: 'Study', gender: 'Male' },
    { id: 12, name: 'Ishita Rao', rollNo: 'UG2-2023-067', batch: 'UG2', date: '2025-10-06', entryTime: '01:00 PM', exitTime: '05:30 PM', duration: '4h 30m', purpose: 'Group Discussion', gender: 'Female' },
    { id: 13, name: 'Amit Desai', rollNo: 'UG4-2021-089', batch: 'UG4', date: '2025-10-07', entryTime: '09:45 AM', exitTime: '01:00 PM', duration: '3h 15m', purpose: 'Research', gender: 'Male' },
    { id: 14, name: 'Kavya Iyer', rollNo: 'PG1-2023-034', batch: 'PG1', date: '2025-10-07', entryTime: '10:30 AM', exitTime: '03:45 PM', duration: '5h 15m', purpose: 'Study', gender: 'Female' },
    { id: 15, name: 'Siddharth Nair', rollNo: 'UG3-2022-056', batch: 'UG3', date: '2025-10-08', entryTime: '11:00 AM', exitTime: '02:30 PM', duration: '3h 30m', purpose: 'Reading', gender: 'Male' },
    { id: 16, name: 'Meera Kapoor', rollNo: 'PG2-2023-023', batch: 'PG2', date: '2025-10-08', entryTime: '02:15 PM', exitTime: '06:45 PM', duration: '4h 30m', purpose: 'Research', gender: 'Female' },
    { id: 17, name: 'Varun Shetty', rollNo: 'PHD-2020-012', batch: 'PHD', date: '2025-10-09', entryTime: '09:00 AM', exitTime: '04:30 PM', duration: '7h 30m', purpose: 'Research', gender: 'Male' },
    { id: 18, name: 'Tanvi Malhotra', rollNo: 'UG1-2024-089', batch: 'UG1', date: '2025-10-09', entryTime: '10:45 AM', exitTime: '01:15 PM', duration: '2h 30m', purpose: 'Book Issue', gender: 'Female' },
    { id: 19, name: 'Akash Pandey', rollNo: 'UG2-2023-078', batch: 'UG2', date: '2025-10-10', entryTime: '08:15 AM', exitTime: '12:45 PM', duration: '4h 30m', purpose: 'Study', gender: 'Male' },
    { id: 20, name: 'Riya Das', rollNo: 'UG4-2021-023', batch: 'UG4', date: '2025-10-10', entryTime: '01:30 PM', exitTime: '05:00 PM', duration: '3h 30m', purpose: 'Group Discussion', gender: 'Female' },
  ];

  const numericalSummary = {
    totalFootfall: 1247,
    uniqueUsers: 892,
    totalHours: 3429,
    avgDuration: '2h 45m',
    peakHour: '2:00 PM - 3:00 PM',
    peakDay: 'Tuesday',
    capacityUtilization: 68.5,
    newVisitors: 537,
    repeatVisitors: 355,
    avgVisitsPerUser: 1.4,
    peakCapacity: 95.2,
    batchWise: [
      { batch: 'UG1', count: 245, percentage: 19.6, growth: '+8.2%' },
      { batch: 'UG2', count: 289, percentage: 23.2, growth: '+10.5%' },
      { batch: 'UG3', count: 198, percentage: 15.9, growth: '+4.8%' },
      { batch: 'UG4', count: 213, percentage: 17.1, growth: '+6.0%' },
      { batch: 'PG1', count: 134, percentage: 10.7, growth: '-7.5%' },
      { batch: 'PG2', count: 98, percentage: 7.9, growth: '-3.9%' },
      { batch: 'PHD', count: 52, percentage: 4.2, growth: '+8.3%' },
      { batch: 'Staff', count: 18, percentage: 1.4, growth: '-14.3%' },
    ],
    genderWise: {
      male: 687,
      female: 560,
      malePercentage: 55,
      femalePercentage: 45,
    },
    durationWise: [
      { duration: '< 1 hour', count: 234, percentage: 18.8, avgTime: '45 min' },
      { duration: '1-2 hours', count: 387, percentage: 31.0, avgTime: '1h 30m' },
      { duration: '2-3 hours', count: 298, percentage: 23.9, avgTime: '2h 25m' },
      { duration: '3-4 hours', count: 189, percentage: 15.2, avgTime: '3h 20m' },
      { duration: '4-5 hours', count: 97, percentage: 7.8, avgTime: '4h 30m' },
      { duration: '> 5 hours', count: 42, percentage: 3.4, avgTime: '6h 15m' },
    ],
    hourlyDistribution: [
      { time: '8-10 AM', count: 134, percentage: 10.7 },
      { time: '10-12 PM', count: 354, percentage: 28.4 },
      { time: '12-2 PM', count: 240, percentage: 19.2 },
      { time: '2-4 PM', count: 501, percentage: 40.2 },
      { time: '4-6 PM', count: 354, percentage: 28.4 },
      { time: '6-8 PM', count: 210, percentage: 16.8 },
    ],
    weekdayData: [
      { day: 'Monday', visits: 1123, avgDuration: '2h 35m', peakHour: '2-4 PM' },
      { day: 'Tuesday', visits: 1456, avgDuration: '2h 50m', peakHour: '2-4 PM' },
      { day: 'Wednesday', visits: 1289, avgDuration: '2h 45m', peakHour: '10-12 PM' },
      { day: 'Thursday', visits: 1398, avgDuration: '2h 55m', peakHour: '2-4 PM' },
      { day: 'Friday', visits: 1534, avgDuration: '3h 05m', peakHour: '2-4 PM' },
      { day: 'Saturday', visits: 987, avgDuration: '2h 20m', peakHour: '10-12 PM' },
      { day: 'Sunday', visits: 456, avgDuration: '1h 50m', peakHour: '10-12 PM' },
    ],
    topUsers: [
      { rank: 1, name: 'Rahul Kumar', rollNo: 'UG2-2023-045', batch: 'UG2', visits: 87, hours: 156, avgPerVisit: '1.8h' },
      { rank: 2, name: 'Ananya Singh', rollNo: 'UG1-2024-012', batch: 'UG1', visits: 79, hours: 142, avgPerVisit: '1.8h' },
      { rank: 3, name: 'Arjun Mehta', rollNo: 'UG3-2022-089', batch: 'UG3', visits: 76, hours: 138, avgPerVisit: '1.8h' },
      { rank: 4, name: 'Priya Sharma', rollNo: 'PG1-2023-023', batch: 'PG1', visits: 74, hours: 134, avgPerVisit: '1.8h' },
      { rank: 5, name: 'Vikram Reddy', rollNo: 'UG4-2021-056', batch: 'UG4', visits: 71, hours: 129, avgPerVisit: '1.8h' },
      { rank: 6, name: 'Sneha Patel', rollNo: 'UG2-2023-034', batch: 'UG2', visits: 68, hours: 125, avgPerVisit: '1.8h' },
      { rank: 7, name: 'Karthik Raj', rollNo: 'PG2-2023-015', batch: 'PG2', visits: 65, hours: 121, avgPerVisit: '1.9h' },
      { rank: 8, name: 'Divya Menon', rollNo: 'UG1-2024-078', batch: 'UG1', visits: 63, hours: 118, avgPerVisit: '1.9h' },
      { rank: 9, name: 'Aditya Verma', rollNo: 'PHD-2020-007', batch: 'PHD', visits: 60, hours: 115, avgPerVisit: '1.9h' },
      { rank: 10, name: 'Neha Gupta', rollNo: 'UG3-2022-091', batch: 'UG3', visits: 58, hours: 112, avgPerVisit: '1.9h' },
    ],
    dailyStats: Array.from({ length: 31 }, (_, i) => ({
      date: i + 1,
      visits: Math.floor(Math.random() * 200) + 200,
      uniqueUsers: Math.floor(Math.random() * 150) + 150,
      avgDuration: `${Math.floor(Math.random() * 2) + 2}h ${Math.floor(Math.random() * 60)}m`,
    })),
  };

  const chartData = {
    peakHours: {
      labels: ['8 AM', '9 AM', '10 AM', '11 AM', '12 PM', '1 PM', '2 PM', '3 PM', '4 PM', '5 PM', '6 PM', '7 PM'],
      datasets: [{
        label: 'Footfall',
        data: [45, 89, 156, 198, 142, 98, 234, 267, 198, 156, 123, 87],
        backgroundColor: 'rgba(48, 73, 69, 0.8)',
        borderColor: 'rgba(48, 73, 69, 1)',
        borderWidth: 2,
      }],
    },
    batchWise: {
      labels: ['UG1', 'UG2', 'UG3', 'UG4', 'PG1', 'PG2', 'PHD', 'Staff'],
      datasets: [{
        label: 'Visits',
        data: [245, 289, 198, 213, 134, 98, 52, 18],
        backgroundColor: [
          'rgba(59, 130, 246, 0.8)',
          'rgba(34, 197, 94, 0.8)',
          'rgba(168, 85, 247, 0.8)',
          'rgba(251, 146, 60, 0.8)',
          'rgba(236, 72, 153, 0.8)',
          'rgba(6, 182, 212, 0.8)',
          'rgba(239, 68, 68, 0.8)',
          'rgba(20, 184, 166, 0.8)',
        ],
        borderWidth: 2,
      }],
    },
    dailyTrend: {
      labels: Array.from({ length: 31 }, (_, i) => `${i + 1}`),
      datasets: [{
        label: 'Daily Footfall',
        data: [234, 267, 298, 312, 289, 256, 198, 289, 334, 356, 398, 412, 434, 398, 367, 345, 323, 298, 312, 334, 356, 378, 398, 412, 389, 367, 345, 298, 267, 234, 212],
        borderColor: 'rgba(48, 73, 69, 1)',
        backgroundColor: 'rgba(48, 73, 69, 0.1)',
        tension: 0.4,
        fill: true,
      }],
    },
    gender: {
      labels: ['Male', 'Female'],
      datasets: [{
        data: [687, 560],
        backgroundColor: ['rgba(59, 130, 246, 0.8)', 'rgba(236, 72, 153, 0.8)'],
        borderColor: ['rgba(59, 130, 246, 1)', 'rgba(236, 72, 153, 1)'],
        borderWidth: 2,
      }],
    },
  };

  const handleDownload = () => {
    if (reportType === 'excel-full') {
      // Download Excel with full data
      downloadExcelFullData();
    } else if (reportType === 'excel-summary') {
      // Download Excel with numerical summary
      downloadExcelSummary();
    } else if (reportType === 'pdf') {
      // Download PDF with visualizations
      downloadPDFReport();
    }
  };

  const downloadExcelFullData = () => {
    const csvRows = [
      "ID,Name,Roll No,Batch,Date,Entry Time,Exit Time,Duration,Purpose,Gender",
      ...fullData.map(row =>
        `${row.id},${row.name},${row.rollNo},${row.batch},${row.date},${row.entryTime},${row.exitTime},${row.duration},${row.purpose},${row.gender}`
      )
    ].join("\n");

    const blob = new Blob([csvRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `library_footfall_full_data_${monthData.month}_${monthData.year}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const downloadExcelSummary = () => {
    // Comprehensive Excel summary with all detailed data
    let csvContent = "";
    csvContent += "=================================\n";
    csvContent += "LIBRARY FOOTFALL - COMPREHENSIVE NUMERICAL SUMMARY\n";
    csvContent += `Month: ${monthData.month} ${monthData.year}\n`;
    csvContent += "=================================\n\n";
    
    // OVERVIEW METRICS
    csvContent += "OVERVIEW METRICS\n";
    csvContent += "Metric,Value\n";
    csvContent += `Total Footfall,${numericalSummary.totalFootfall}\n`;
    csvContent += `Unique Users,${numericalSummary.uniqueUsers}\n`;
    csvContent += `Total Hours,${numericalSummary.totalHours}\n`;
    csvContent += `Average Duration,${numericalSummary.avgDuration}\n`;
    csvContent += `New Visitors,${numericalSummary.newVisitors}\n`;
    csvContent += `Repeat Visitors,${numericalSummary.repeatVisitors}\n`;
    csvContent += `Avg Visits Per User,${numericalSummary.avgVisitsPerUser}\n`;
    csvContent += `Peak Capacity,${numericalSummary.peakCapacity}%\n`;
    csvContent += `Peak Hour,${numericalSummary.peakHour}\n`;
    csvContent += `Peak Day,${numericalSummary.peakDay}\n`;
    csvContent += `Capacity Utilization,${numericalSummary.capacityUtilization}%\n\n`;
    
    // BATCH-WISE DISTRIBUTION WITH GROWTH
    csvContent += "BATCH-WISE DISTRIBUTION\n";
    csvContent += "Batch,Count,Percentage,Growth\n";
    numericalSummary.batchWise.forEach(batch => {
      csvContent += `${batch.batch},${batch.count},${batch.percentage}%,${batch.growth}\n`;
    });
    csvContent += "\n";
    
    // DURATION-WISE ANALYSIS WITH AVERAGES
    csvContent += "DURATION-WISE ANALYSIS\n";
    csvContent += "Duration,Count,Percentage,Avg Time\n";
    numericalSummary.durationWise.forEach(dur => {
      csvContent += `${dur.duration},${dur.count},${dur.percentage}%,${dur.avgTime}\n`;
    });
    csvContent += "\n";
    
    // HOURLY DISTRIBUTION
    csvContent += "HOURLY DISTRIBUTION\n";
    csvContent += "Time Slot,Count,Percentage\n";
    numericalSummary.hourlyDistribution.forEach(slot => {
      csvContent += `${slot.time},${slot.count},${slot.percentage}%\n`;
    });
    csvContent += "\n";
    
    // GENDER DISTRIBUTION
    csvContent += "GENDER DISTRIBUTION\n";
    csvContent += "Gender,Count,Percentage\n";
    csvContent += `Male,${numericalSummary.genderWise.male},${numericalSummary.genderWise.malePercentage}%\n`;
    csvContent += `Female,${numericalSummary.genderWise.female},${numericalSummary.genderWise.femalePercentage}%\n\n`;
    
    // WEEKDAY ANALYSIS
    csvContent += "WEEKDAY ANALYSIS\n";
    csvContent += "Day,Visits,Avg Duration,Peak Hour\n";
    numericalSummary.weekdayData.forEach(day => {
      csvContent += `${day.day},${day.visits},${day.avgDuration},${day.peakHour}\n`;
    });
    csvContent += "\n";
    
    // TOP 10 USERS
    csvContent += "TOP 10 USERS - DETAILED\n";
    csvContent += "Rank,Name,Roll No,Batch,Visits,Hours,Avg Per Visit\n";
    numericalSummary.topUsers.forEach(user => {
      csvContent += `${user.rank},${user.name},${user.rollNo},${user.batch},${user.visits},${user.hours}h,${user.avgPerVisit}\n`;
    });
    csvContent += "\n";
    
    // DAILY STATISTICS (FULL MONTH)
    csvContent += "DAILY STATISTICS - FULL MONTH\n";
    csvContent += "Date,Visits,Unique Users,Avg Duration\n";
    numericalSummary.dailyStats.forEach(stat => {
      csvContent += `Oct ${stat.date},${stat.visits},${stat.uniqueUsers},${stat.avgDuration}\n`;
    });
    csvContent += "\n";
    
    csvContent += "=================================\n";
    csvContent += "End of Report\n";
    csvContent += "=================================\n";
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `library_footfall_comprehensive_summary_${monthData.month}_${monthData.year}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const downloadPDFReport = async () => {
    const element = document.getElementById('pdf-visual-summary');
    if (!element) return;
    try {
      const html2pdf = (await import('html2pdf.js')).default;
      const opt = {
        margin: [10, 10, 10, 10],
        filename: `library_footfall_visual_summary_${monthData.month}_${monthData.year}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };
      await html2pdf().set(opt).from(element).save();
    } catch (error) {
      console.error('PDF generation failed:', error);
    }
  };

  const renderFullDataPreview = () => (
    <Box>
      <HStack mb={4} justify="space-between">
        <VStack align="start" spacing={0}>
          <Text fontSize="lg" fontWeight="bold">📊 Full Data Export</Text>
          <Text fontSize="sm" color="gray.500">Complete records with all columns</Text>
        </VStack>
        <Badge colorScheme="blue" fontSize="md">{fullData.length} records shown | {numericalSummary.totalFootfall} total</Badge>
      </HStack>
      
      <Box overflowX="auto" maxH="400px" overflowY="auto" border="1px solid" borderColor={borderColor} borderRadius="md">
        <Table size="sm" variant="striped">
          <Thead position="sticky" top={0} bg={bgColor} zIndex={1}>
            <Tr>
              <Th>ID</Th>
              <Th>Name</Th>
              <Th>Roll No</Th>
              <Th>Batch</Th>
              <Th>Date</Th>
              <Th>Entry Time</Th>
              <Th>Exit Time</Th>
              <Th>Duration</Th>
              <Th>Purpose</Th>
              <Th>Gender</Th>
            </Tr>
          </Thead>
          <Tbody>
            {fullData.map((row) => (
              <Tr key={row.id}>
                <Td>{row.id}</Td>
                <Td fontWeight="medium">{row.name}</Td>
                <Td>{row.rollNo}</Td>
                <Td><Badge colorScheme="blue">{row.batch}</Badge></Td>
                <Td>{row.date}</Td>
                <Td>{row.entryTime}</Td>
                <Td>{row.exitTime}</Td>
                <Td fontWeight="bold">{row.duration}</Td>
                <Td>{row.purpose}</Td>
                <Td><Badge colorScheme={row.gender === 'Male' ? 'blue' : 'pink'}>{row.gender}</Badge></Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </Box>
      
      <Box mt={4} p={3} bg="blue.50" borderRadius="md">
        <HStack>
          <Icon as={DocumentTextIcon} color="blue.600" boxSize={5} />
          <Text fontSize="sm" color="blue.800">
            This preview shows {fullData.length} sample records. Full export will contain all {numericalSummary.totalFootfall} records for {monthData.month} {monthData.year} with complete details.
          </Text>
        </HStack>
      </Box>
    </Box>
  );

  const renderNumericalSummary = () => (
    <Box maxH="70vh" overflowY="auto">
      <HStack mb={4} justify="space-between" position="sticky" top={0} bg={bgColor} zIndex={1} pb={2}>
        <VStack align="start" spacing={0}>
          <Text fontSize="lg" fontWeight="bold">📈 Comprehensive Numerical Summary</Text>
          <Text fontSize="sm" color="gray.500">Detailed statistical overview and metrics</Text>
        </VStack>
        <Badge colorScheme="purple" fontSize="md">Monthly Report - {monthData.month} {monthData.year}</Badge>
      </HStack>

      <VStack spacing={6} align="stretch">
        {/* Overview Metrics - Extended */}
        <Box>
          <Text fontSize="md" fontWeight="bold" mb={3} color="gray.700">📊 Overview Metrics</Text>
          <SimpleGrid columns={{ base: 2, md: 4 }} spacing={4} mb={4}>
            <Card bg={cardBg}>
              <CardBody>
                <Stat>
                  <StatLabel fontSize="xs">Total Footfall</StatLabel>
                  <StatNumber fontSize="2xl" color="blue.600">{numericalSummary.totalFootfall}</StatNumber>
                  <StatHelpText fontSize="xs">visits this month</StatHelpText>
                </Stat>
              </CardBody>
            </Card>
            <Card bg={cardBg}>
              <CardBody>
                <Stat>
                  <StatLabel fontSize="xs">Unique Users</StatLabel>
                  <StatNumber fontSize="2xl" color="purple.600">{numericalSummary.uniqueUsers}</StatNumber>
                  <StatHelpText fontSize="xs">{numericalSummary.newVisitors} new visitors</StatHelpText>
                </Stat>
              </CardBody>
            </Card>
            <Card bg={cardBg}>
              <CardBody>
                <Stat>
                  <StatLabel fontSize="xs">Total Hours</StatLabel>
                  <StatNumber fontSize="2xl" color="green.600">{numericalSummary.totalHours}h</StatNumber>
                  <StatHelpText fontSize="xs">study time logged</StatHelpText>
                </Stat>
              </CardBody>
            </Card>
            <Card bg={cardBg}>
              <CardBody>
                <Stat>
                  <StatLabel fontSize="xs">Avg Duration</StatLabel>
                  <StatNumber fontSize="2xl" color="orange.600">{numericalSummary.avgDuration}</StatNumber>
                  <StatHelpText fontSize="xs">per visit</StatHelpText>
                </Stat>
              </CardBody>
            </Card>
          </SimpleGrid>
          <SimpleGrid columns={{ base: 2, md: 4 }} spacing={4}>
            <Box p={3} bg="blue.50" borderRadius="md" textAlign="center">
              <Text fontSize="xs" color="gray.600" fontWeight="bold">Peak Hour</Text>
              <Text fontSize="lg" fontWeight="bold" color="blue.700">{numericalSummary.peakHour}</Text>
            </Box>
            <Box p={3} bg="green.50" borderRadius="md" textAlign="center">
              <Text fontSize="xs" color="gray.600" fontWeight="bold">Peak Day</Text>
              <Text fontSize="lg" fontWeight="bold" color="green.700">{numericalSummary.peakDay}</Text>
            </Box>
            <Box p={3} bg="purple.50" borderRadius="md" textAlign="center">
              <Text fontSize="xs" color="gray.600" fontWeight="bold">Capacity Usage</Text>
              <Text fontSize="lg" fontWeight="bold" color="purple.700">{numericalSummary.capacityUtilization}%</Text>
            </Box>
            <Box p={3} bg="orange.50" borderRadius="md" textAlign="center">
              <Text fontSize="xs" color="gray.600" fontWeight="bold">Avg Visits/User</Text>
              <Text fontSize="lg" fontWeight="bold" color="orange.700">{numericalSummary.avgVisitsPerUser}</Text>
            </Box>
          </SimpleGrid>
        </Box>

        <Divider />

        {/* Batch-wise Distribution with Growth */}
        <Box>
          <Text fontSize="md" fontWeight="bold" mb={3} color="gray.700">📚 Batch-wise Distribution (with Growth)</Text>
          <Box maxH="300px" overflowY="auto" border="1px solid" borderColor={borderColor} borderRadius="md">
            <Table size="sm">
              <Thead position="sticky" top={0} bg={cardBg}>
                <Tr>
                  <Th>Batch</Th>
                  <Th isNumeric>Count</Th>
                  <Th isNumeric>Percentage</Th>
                  <Th>Growth</Th>
                </Tr>
              </Thead>
              <Tbody>
                {numericalSummary.batchWise.map((batch, idx) => (
                  <Tr key={idx}>
                    <Td><Badge colorScheme="blue">{batch.batch}</Badge></Td>
                    <Td isNumeric fontWeight="bold">{batch.count}</Td>
                    <Td isNumeric>{batch.percentage}%</Td>
                    <Td>
                      <Badge colorScheme={batch.growth.startsWith('+') ? 'green' : 'red'}>
                        {batch.growth}
                      </Badge>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </Box>
        </Box>

        <Divider />

        {/* Duration-wise Analysis */}
        <Box>
          <Text fontSize="md" fontWeight="bold" mb={3} color="gray.700">⏱️ Duration-wise Analysis</Text>
          <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
            {numericalSummary.durationWise.map((item, idx) => (
              <Box key={idx} p={3} bg={cardBg} borderRadius="md">
                <HStack justify="space-between" mb={2}>
                  <VStack align="start" spacing={0}>
                    <Text fontSize="sm" fontWeight="bold">{item.duration}</Text>
                    <Text fontSize="xs" color="gray.500">Avg: {item.avgTime}</Text>
                  </VStack>
                  <VStack align="end" spacing={0}>
                    <Text fontSize="lg" fontWeight="bold" color="purple.600">{item.count}</Text>
                    <Text fontSize="xs" color="gray.500">{item.percentage}%</Text>
                  </VStack>
                </HStack>
                <Progress value={item.percentage} colorScheme="purple" size="sm" borderRadius="full" />
              </Box>
            ))}
          </SimpleGrid>
        </Box>

        <Divider />

        {/* Hourly Distribution */}
        <Box>
          <Text fontSize="md" fontWeight="bold" mb={3} color="gray.700">⏰ Hourly Distribution</Text>
          <VStack spacing={2} align="stretch">
            {numericalSummary.hourlyDistribution.map((slot, idx) => (
              <HStack key={idx} justify="space-between" p={2} bg={cardBg} borderRadius="md">
                <Badge colorScheme="blue" fontSize="sm">{slot.time}</Badge>
                <HStack>
                  <Text fontSize="sm" fontWeight="bold">{slot.count} visits</Text>
                  <Badge colorScheme="green">{slot.percentage}%</Badge>
                </HStack>
              </HStack>
            ))}
          </VStack>
        </Box>

        <Divider />

        {/* Gender Distribution */}
        <Box>
          <Text fontSize="md" fontWeight="bold" mb={3} color="gray.700">🚻 Gender Distribution</Text>
          <SimpleGrid columns={2} spacing={4}>
            <Box p={4} bg="blue.50" borderRadius="md" textAlign="center" border="2px solid" borderColor="blue.200">
              <Text fontSize="xs" color="gray.600" fontWeight="bold">MALE</Text>
              <Text fontSize="4xl" fontWeight="bold" color="blue.600">{numericalSummary.genderWise.male}</Text>
              <Text fontSize="md" fontWeight="bold" color="blue.500">{numericalSummary.genderWise.malePercentage}%</Text>
            </Box>
            <Box p={4} bg="pink.50" borderRadius="md" textAlign="center" border="2px solid" borderColor="pink.200">
              <Text fontSize="xs" color="gray.600" fontWeight="bold">FEMALE</Text>
              <Text fontSize="4xl" fontWeight="bold" color="pink.600">{numericalSummary.genderWise.female}</Text>
              <Text fontSize="md" fontWeight="bold" color="pink.500">{numericalSummary.genderWise.femalePercentage}%</Text>
            </Box>
          </SimpleGrid>
        </Box>

        <Divider />

        {/* Weekday Analysis */}
        <Box>
          <Text fontSize="md" fontWeight="bold" mb={3} color="gray.700">📅 Weekday Analysis</Text>
          <Box maxH="250px" overflowY="auto" border="1px solid" borderColor={borderColor} borderRadius="md">
            <Table size="sm">
              <Thead position="sticky" top={0} bg={cardBg}>
                <Tr>
                  <Th>Day</Th>
                  <Th isNumeric>Visits</Th>
                  <Th>Avg Duration</Th>
                  <Th>Peak Hour</Th>
                </Tr>
              </Thead>
              <Tbody>
                {numericalSummary.weekdayData.map((day, idx) => (
                  <Tr key={idx}>
                    <Td fontWeight="bold">{day.day}</Td>
                    <Td isNumeric>{day.visits}</Td>
                    <Td>{day.avgDuration}</Td>
                    <Td><Badge colorScheme="orange">{day.peakHour}</Badge></Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </Box>
        </Box>

        <Divider />

        {/* Top 10 Users - Full List */}
        <Box>
          <Text fontSize="md" fontWeight="bold" mb={3} color="gray.700">🏆 Top 10 Users (Detailed)</Text>
          <Box maxH="350px" overflowY="auto" border="1px solid" borderColor={borderColor} borderRadius="md">
            <Table size="sm">
              <Thead position="sticky" top={0} bg={cardBg}>
                <Tr>
                  <Th>Rank</Th>
                  <Th>Name</Th>
                  <Th>Roll No</Th>
                  <Th>Batch</Th>
                  <Th isNumeric>Visits</Th>
                  <Th isNumeric>Hours</Th>
                  <Th>Avg/Visit</Th>
                </Tr>
              </Thead>
              <Tbody>
                {numericalSummary.topUsers.map((user, idx) => (
                  <Tr key={idx} bg={idx < 3 ? 'yellow.50' : 'transparent'}>
                    <Td>
                      {idx < 3 ? (
                        <Text fontSize="lg">{['🥇', '🥈', '🥉'][idx]}</Text>
                      ) : (
                        <Badge>{user.rank}</Badge>
                      )}
                    </Td>
                    <Td fontWeight="bold">{user.name}</Td>
                    <Td fontSize="xs">{user.rollNo}</Td>
                    <Td><Badge colorScheme="blue">{user.batch}</Badge></Td>
                    <Td isNumeric fontWeight="bold">{user.visits}</Td>
                    <Td isNumeric><Badge colorScheme="green">{user.hours}h</Badge></Td>
                    <Td>{user.avgPerVisit}</Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </Box>
        </Box>

        <Divider />

        {/* Daily Statistics Summary */}
        <Box>
          <Text fontSize="md" fontWeight="bold" mb={3} color="gray.700">📊 Daily Statistics (Full Month)</Text>
          <Box maxH="300px" overflowY="auto" border="1px solid" borderColor={borderColor} borderRadius="md">
            <Table size="sm">
              <Thead position="sticky" top={0} bg={cardBg}>
                <Tr>
                  <Th>Date</Th>
                  <Th isNumeric>Visits</Th>
                  <Th isNumeric>Unique Users</Th>
                  <Th>Avg Duration</Th>
                </Tr>
              </Thead>
              <Tbody>
                {numericalSummary.dailyStats.map((stat, idx) => (
                  <Tr key={idx}>
                    <Td fontWeight="bold">Oct {stat.date}</Td>
                    <Td isNumeric>{stat.visits}</Td>
                    <Td isNumeric>{stat.uniqueUsers}</Td>
                    <Td>{stat.avgDuration}</Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </Box>
        </Box>
      </VStack>
    </Box>
  );

  const renderVisualSummary = () => {
    // Additional chart data for comprehensive visualization
    const hourlyDistributionChart = {
      labels: numericalSummary.hourlyDistribution.map(slot => slot.time),
      datasets: [{
        label: 'Visits',
        data: numericalSummary.hourlyDistribution.map(slot => slot.count),
        backgroundColor: 'rgba(139, 92, 246, 0.8)',
        borderColor: 'rgba(139, 92, 246, 1)',
        borderWidth: 2,
      }],
    };

    const weekdayChart = {
      labels: numericalSummary.weekdayData.map(day => day.day),
      datasets: [{
        label: 'Visits',
        data: numericalSummary.weekdayData.map(day => day.visits),
        backgroundColor: [
          'rgba(239, 68, 68, 0.8)',
          'rgba(251, 146, 60, 0.8)',
          'rgba(250, 204, 21, 0.8)',
          'rgba(34, 197, 94, 0.8)',
          'rgba(59, 130, 246, 0.8)',
          'rgba(168, 85, 247, 0.8)',
          'rgba(236, 72, 153, 0.8)',
        ],
        borderWidth: 2,
      }],
    };

    const durationChart = {
      labels: numericalSummary.durationWise.map(d => d.duration),
      datasets: [{
        label: 'Users',
        data: numericalSummary.durationWise.map(d => d.count),
        backgroundColor: [
          'rgba(239, 68, 68, 0.8)',
          'rgba(251, 146, 60, 0.8)',
          'rgba(250, 204, 21, 0.8)',
          'rgba(34, 197, 94, 0.8)',
          'rgba(6, 182, 212, 0.8)',
          'rgba(168, 85, 247, 0.8)',
        ],
        borderColor: [
          'rgba(239, 68, 68, 1)',
          'rgba(251, 146, 60, 1)',
          'rgba(250, 204, 21, 1)',
          'rgba(34, 197, 94, 1)',
          'rgba(6, 182, 212, 1)',
          'rgba(168, 85, 247, 1)',
        ],
        borderWidth: 2,
      }],
    };

    return (
      <Box id="pdf-visual-summary" maxH="70vh" overflowY="auto">
        <HStack mb={4} justify="space-between" position="sticky" top={0} bg="white" zIndex={1} pb={2}>
          <VStack align="start" spacing={0}>
            <Text fontSize="lg" fontWeight="bold">📊 Comprehensive Visual Summary</Text>
            <Text fontSize="sm" color="gray.500">Complete charts and graphical analysis</Text>
          </VStack>
          <Badge colorScheme="green" fontSize="md">PDF Report</Badge>
        </HStack>

        <VStack spacing={6} align="stretch">
          {/* Key Metrics Overview */}
          <SimpleGrid columns={{ base: 2, md: 4 }} spacing={4}>
            <Box p={4} bg="blue.50" borderRadius="md" textAlign="center" border="2px solid" borderColor="blue.200">
              <Text fontSize="xs" color="gray.600" fontWeight="bold">TOTAL FOOTFALL</Text>
              <Text fontSize="2xl" fontWeight="bold" color="blue.600">{numericalSummary.totalFootfall}</Text>
            </Box>
            <Box p={4} bg="green.50" borderRadius="md" textAlign="center" border="2px solid" borderColor="green.200">
              <Text fontSize="xs" color="gray.600" fontWeight="bold">UNIQUE USERS</Text>
              <Text fontSize="2xl" fontWeight="bold" color="green.600">{numericalSummary.uniqueUsers}</Text>
            </Box>
            <Box p={4} bg="purple.50" borderRadius="md" textAlign="center" border="2px solid" borderColor="purple.200">
              <Text fontSize="xs" color="gray.600" fontWeight="bold">AVG DURATION</Text>
              <Text fontSize="2xl" fontWeight="bold" color="purple.600">{numericalSummary.avgDuration}</Text>
            </Box>
            <Box p={4} bg="orange.50" borderRadius="md" textAlign="center" border="2px solid" borderColor="orange.200">
              <Text fontSize="xs" color="gray.600" fontWeight="bold">CAPACITY</Text>
              <Text fontSize="2xl" fontWeight="bold" color="orange.600">{numericalSummary.capacityUtilization}%</Text>
            </Box>
          </SimpleGrid>

          {/* Daily Trend - Full Month */}
          <Box p={4} bg={cardBg} borderRadius="md" border="2px solid" borderColor="green.100">
            <Text fontSize="md" fontWeight="bold" mb={3}>📈 Daily Footfall Trend (Full Month)</Text>
            <Box h="280px">
              <Line
                data={chartData.dailyTrend}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { 
                    legend: { 
                      display: true, 
                      position: 'top',
                      labels: { font: { size: 10 } }
                    },
                  },
                  scales: { 
                    y: { 
                      beginAtZero: true,
                      ticks: { font: { size: 10 } }
                    },
                    x: { 
                      ticks: { font: { size: 10 } }
                    }
                  },
                }}
              />
            </Box>
          </Box>

          {/* Hourly Distribution */}
          <Box p={4} bg={cardBg} borderRadius="md" border="2px solid" borderColor="purple.100">
            <Text fontSize="md" fontWeight="bold" mb={3}>⏰ Hourly Distribution</Text>
            <Box h="280px">
              <Bar
                data={hourlyDistributionChart}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { 
                    legend: { display: false },
                  },
                  scales: { 
                    y: { 
                      beginAtZero: true,
                      ticks: { font: { size: 10 } }
                    },
                    x: { 
                      ticks: { font: { size: 10 } }
                    }
                  },
                }}
              />
            </Box>
          </Box>

          {/* Peak Hours Analysis */}
          <Box p={4} bg={cardBg} borderRadius="md" border="2px solid" borderColor="blue.100">
            <Text fontSize="md" fontWeight="bold" mb={3}>🔥 Peak Hours Analysis (Hour-by-hour)</Text>
            <Box h="280px">
              <Bar
                data={chartData.peakHours}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { 
                    legend: { display: false },
                  },
                  scales: { 
                    y: { 
                      beginAtZero: true,
                      ticks: { font: { size: 10 } }
                    },
                    x: { 
                      ticks: { font: { size: 10 } }
                    }
                  },
                }}
              />
            </Box>
          </Box>

          {/* Weekday Comparison */}
          <Box p={4} bg={cardBg} borderRadius="md" border="2px solid" borderColor="orange.100">
            <Text fontSize="md" fontWeight="bold" mb={3}>📅 Weekday Comparison</Text>
            <Box h="280px">
              <Bar
                data={weekdayChart}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { 
                    legend: { display: false },
                  },
                  scales: { 
                    y: { 
                      beginAtZero: true,
                      ticks: { font: { size: 10 } }
                    },
                    x: { 
                      ticks: { font: { size: 10 } }
                    }
                  },
                }}
              />
            </Box>
          </Box>

          {/* Batch and Gender Distribution */}
          <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
            <Box p={4} bg={cardBg} borderRadius="md" border="2px solid" borderColor="blue.100">
              <Text fontSize="md" fontWeight="bold" mb={3}>🎓 Batch-wise Distribution</Text>
              <Box h="260px">
                <Bar
                  data={chartData.batchWise}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { 
                      legend: { display: false },
                    },
                    scales: { 
                      y: { 
                        beginAtZero: true,
                        ticks: { font: { size: 10 } }
                      },
                      x: { 
                        ticks: { font: { size: 10 } }
                      }
                    },
                  }}
                />
              </Box>
            </Box>
            <Box p={4} bg={cardBg} borderRadius="md" border="2px solid" borderColor="pink.100">
              <Text fontSize="md" fontWeight="bold" mb={3}>🚻 Gender Distribution</Text>
              <Box h="260px" w="100%" maxW="260px" mx="auto">
                <Doughnut
                  data={chartData.gender}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { 
                      legend: { 
                        position: 'bottom',
                        labels: { font: { size: 10 } }
                      },
                    },
                  }}
                />
              </Box>
            </Box>
          </SimpleGrid>

          {/* Duration-wise Analysis */}
          <Box p={4} bg={cardBg} borderRadius="md" border="2px solid" borderColor="cyan.100">
            <Text fontSize="md" fontWeight="bold" mb={3}>⏱️ Duration-wise Analysis</Text>
            <Box h="300px">
              <Doughnut
                data={durationChart}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { 
                    legend: { 
                      position: 'right',
                      labels: { font: { size: 10 } }
                    },
                  },
                }}
              />
            </Box>
          </Box>

          {/* Peak Information Cards */}
          <Box p={4} bg="green.50" borderRadius="md" border="2px solid" borderColor="green.200">
            <Text fontSize="md" fontWeight="bold" mb={3} color="green.800">📍 Peak Information</Text>
            <SimpleGrid columns={{ base: 2, md: 4 }} spacing={4}>
              <VStack>
                <Text fontSize="xs" color="gray.600" fontWeight="bold">PEAK HOUR</Text>
                <Text fontSize="md" fontWeight="bold" color="green.700">{numericalSummary.peakHour}</Text>
              </VStack>
              <VStack>
                <Text fontSize="xs" color="gray.600" fontWeight="bold">PEAK DAY</Text>
                <Text fontSize="md" fontWeight="bold" color="green.700">{numericalSummary.peakDay}</Text>
              </VStack>
              <VStack>
                <Text fontSize="xs" color="gray.600" fontWeight="bold">TOTAL HOURS</Text>
                <Text fontSize="md" fontWeight="bold" color="green.700">{numericalSummary.totalHours}h</Text>
              </VStack>
              <VStack>
                <Text fontSize="xs" color="gray.600" fontWeight="bold">AVG/USER</Text>
                <Text fontSize="md" fontWeight="bold" color="green.700">{numericalSummary.avgVisitsPerUser}</Text>
              </VStack>
            </SimpleGrid>
          </Box>

          {/* Top 3 Users Summary */}
          <Box p={4} bg="yellow.50" borderRadius="md" border="2px solid" borderColor="yellow.300">
            <Text fontSize="md" fontWeight="bold" mb={3} color="orange.800">🏆 Top 3 Users</Text>
            <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
              {numericalSummary.topUsers.slice(0, 3).map((user, idx) => (
                <Box key={idx} p={3} bg="white" borderRadius="md" textAlign="center" border="1px solid" borderColor="yellow.300">
                  <Text fontSize="xl" mb={1}>{['🥇', '🥈', '🥉'][idx]}</Text>
                  <Text fontSize="sm" fontWeight="bold" color="gray.700">{user.name}</Text>
                  <Text fontSize="xs" color="gray.500">{user.rollNo}</Text>
                  <Badge colorScheme="blue" mt={1} fontSize="xs">{user.batch}</Badge>
                  <Text fontSize="md" fontWeight="bold" color="orange.600" mt={2}>{user.visits} visits</Text>
                  <Text fontSize="xs" color="gray.600">{user.hours}h total</Text>
                </Box>
              ))}
            </SimpleGrid>
          </Box>
        </VStack>
      </Box>
    );
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="6xl" scrollBehavior="inside">
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>
          <HStack>
            <Icon 
              as={reportType === 'excel-full' ? TableCellsIcon : 
                  reportType === 'excel-summary' ? DocumentTextIcon : 
                  ChartBarIcon} 
              boxSize={6} 
              color="blue.500" 
            />
            <VStack align="start" spacing={0}>
              <Text>
                {reportType === 'excel-full' ? '📊 Excel - Full Data' : 
                 reportType === 'excel-summary' ? '📈 Excel - Numerical Summary' : 
                 '📄 PDF - Visual Summary'}
              </Text>
              <Text fontSize="sm" fontWeight="normal" color="gray.500">
                {monthData.month} {monthData.year} Report Preview
              </Text>
            </VStack>
          </HStack>
        </ModalHeader>
        <ModalCloseButton />
        
        <ModalBody>
          {reportType === 'excel-full' && renderFullDataPreview()}
          {reportType === 'excel-summary' && renderNumericalSummary()}
          {reportType === 'pdf' && renderVisualSummary()}
        </ModalBody>

        <ModalFooter>
          <HStack spacing={3}>
            <Button variant="ghost" onClick={onClose}>
              Close Preview
            </Button>
            <Button 
              colorScheme="blue" 
              leftIcon={<Icon as={ArrowDownTrayIcon} boxSize={4} />}
              onClick={handleDownload}
            >
              Download Report
            </Button>
          </HStack>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export default ReportPreviewModal;

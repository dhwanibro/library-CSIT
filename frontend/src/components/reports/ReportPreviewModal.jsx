// ReportPreviewModal — preview of a footfall report for the dashboard's current filters.
// Every number comes from GET /api/library/report-preview; downloads use the server generators.
import { useState } from 'react'
import PropTypes from 'prop-types'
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
  SimpleGrid,
  Icon,
  Progress,
  Spinner,
  Center,
  Flex,
  useToast,
} from '@chakra-ui/react'
import { ArrowDownTrayIcon, DocumentTextIcon, ChartBarIcon, TableCellsIcon } from '@heroicons/react/24/outline'
import { useReportPreview } from '../../hooks/useReportPreview'
import libraryService from '../../services/libraryService'

const TYPES = {
  'excel-full': { title: 'Excel — full data', icon: TableCellsIcon, download: 'generateExcelFullData' },
  'excel-summary': { title: 'Excel — numerical summary', icon: DocumentTextIcon, download: 'generateExcelSummary' },
  pdf: { title: 'PDF — visual summary', icon: ChartBarIcon, download: 'generatePDFVisualReport' },
}

const fmtNum = (n, d = 0) => (n == null ? '—' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: d }))
const fmtMinutes = (m) => (m == null ? '—' : `${Math.floor(m / 60)}h ${Math.round(m % 60)}m`)
const fmtDate = (iso) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

function Section({ title, children }) {
  return (
    <Box>
      <Text fontWeight={600} mb={3}>
        {title}
      </Text>
      {children}
    </Box>
  )
}
Section.propTypes = { title: PropTypes.string.isRequired, children: PropTypes.node }

function Stat({ label, value, hint }) {
  return (
    <Box bg="gray.50" borderRadius="12px" p={4}>
      <Text fontSize="xs" color="gray.500">
        {label}
      </Text>
      <Text fontSize="xl" fontWeight={700}>
        {value}
      </Text>
      {hint && (
        <Text fontSize="xs" color="gray.500">
          {hint}
        </Text>
      )}
    </Box>
  )
}
Stat.propTypes = { label: PropTypes.string.isRequired, value: PropTypes.node, hint: PropTypes.node }

function Bars({ rows, labelKey, valueKey = 'count', pctKey = 'percentage' }) {
  if (!rows?.length) return <Text fontSize="sm" color="gray.500">No data for this period.</Text>
  return (
    <VStack align="stretch" spacing={3}>
      {rows.map((r) => (
        <Box key={r[labelKey]}>
          <Flex justify="space-between" fontSize="sm" mb={1}>
            <Text>{r[labelKey]}</Text>
            <Text color="gray.600">
              {fmtNum(r[valueKey])} · {fmtNum(r[pctKey], 1)}%
            </Text>
          </Flex>
          <Progress value={Number(r[pctKey]) || 0} size="sm" colorScheme="teal" borderRadius="full" />
        </Box>
      ))}
    </VStack>
  )
}
Bars.propTypes = { rows: PropTypes.array, labelKey: PropTypes.string.isRequired, valueKey: PropTypes.string, pctKey: PropTypes.string }

function SummaryStats({ s, gender }) {
  return (
    <SimpleGrid columns={{ base: 2, md: 4 }} spacing={3}>
      <Stat label="Total visits" value={fmtNum(s.total_sessions)} />
      <Stat label="Unique visitors" value={fmtNum(s.unique_visitors)} hint={`${fmtNum(gender.male)} male · ${fmtNum(gender.female)} female`} />
      <Stat label="Total hours" value={fmtNum(s.total_hours)} hint={`Average stay ${fmtMinutes(s.avg_duration_minutes)}`} />
      <Stat label="Peak occupancy" value={fmtNum(s.peak_occupancy)} hint={`${fmtNum(s.peak_utilization_percent, 1)}% of 430 seats`} />
      <Stat label="Busiest hour" value={s.peak_hour_label} />
      <Stat label="Busiest day" value={s.peak_day} />
      <Stat label="Average occupancy" value={`${fmtNum(s.avg_utilization_percent, 1)}%`} hint="of seats, in hours with visitors" />
    </SimpleGrid>
  )
}
SummaryStats.propTypes = { s: PropTypes.object.isRequired, gender: PropTypes.object.isRequired }

function FullData({ data }) {
  return (
    <VStack align="stretch" spacing={6}>
      <SummaryStats s={data.summary} gender={data.gender} />
      <Section title="Daily footfall">
        <Box overflowX="auto">
          <Table size="sm">
            <Thead>
              <Tr>
                <Th>Date</Th>
                <Th isNumeric>Visits</Th>
                <Th isNumeric>Unique visitors</Th>
                <Th isNumeric>Average stay</Th>
              </Tr>
            </Thead>
            <Tbody>
              {data.daily.map((d) => (
                <Tr key={d.date}>
                  <Td>{fmtDate(d.date)}</Td>
                  <Td isNumeric>{fmtNum(d.visits)}</Td>
                  <Td isNumeric>{fmtNum(d.unique_visitors)}</Td>
                  <Td isNumeric>{fmtMinutes(d.avg_duration_minutes)}</Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </Box>
      </Section>
      <Section title={`Latest visits (${data.sample_sessions.length} shown; the download has every visit)`}>
        <Box overflowX="auto">
          <Table size="sm">
            <Thead>
              <Tr>
                <Th>Name</Th>
                <Th>Student no.</Th>
                <Th>Batch</Th>
                <Th>Date</Th>
                <Th>In</Th>
                <Th>Out</Th>
                <Th isNumeric>Stay</Th>
              </Tr>
            </Thead>
            <Tbody>
              {data.sample_sessions.map((v, i) => (
                <Tr key={`${v.student_no}-${v.date}-${v.entry_time}-${i}`}>
                  <Td>{v.name}</Td>
                  <Td>{v.student_no}</Td>
                  <Td>{v.batch || '—'}</Td>
                  <Td>{fmtDate(v.date)}</Td>
                  <Td>{v.entry_time}</Td>
                  <Td>{v.exit_time || 'Inside'}</Td>
                  <Td isNumeric>{fmtMinutes(v.duration_minutes)}</Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </Box>
      </Section>
    </VStack>
  )
}
FullData.propTypes = { data: PropTypes.object.isRequired }

function NumericalSummary({ data }) {
  return (
    <VStack align="stretch" spacing={6}>
      <SummaryStats s={data.summary} gender={data.gender} />
      <SimpleGrid columns={{ base: 1, md: 2 }} spacing={6}>
        <Section title="By batch">
          <Bars rows={data.batches} labelKey="batch" />
        </Section>
        <Section title="Length of stay">
          <Bars rows={data.duration} labelKey="bucket" />
        </Section>
      </SimpleGrid>
      <Section title="By weekday">
        <Table size="sm">
          <Thead>
            <Tr>
              <Th>Day</Th>
              <Th isNumeric>Visits</Th>
              <Th isNumeric>Average stay</Th>
            </Tr>
          </Thead>
          <Tbody>
            {data.weekdays.map((w) => (
              <Tr key={w.day_name}>
                <Td>{w.day_name}</Td>
                <Td isNumeric>{fmtNum(w.visits)}</Td>
                <Td isNumeric>{fmtMinutes(w.avg_duration_minutes)}</Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </Section>
    </VStack>
  )
}
NumericalSummary.propTypes = { data: PropTypes.object.isRequired }

function VisualSummary({ data }) {
  const maxHourly = Math.max(1, ...data.hourly.map((h) => h.count))
  return (
    <VStack align="stretch" spacing={6}>
      <SummaryStats s={data.summary} gender={data.gender} />
      <Section title="Visitors by hour of arrival">
        {data.hourly.length === 0 ? (
          <Text fontSize="sm" color="gray.500">No data for this period.</Text>
        ) : (
          <HStack align="end" spacing={1} h="140px">
            {data.hourly.map((h) => (
              <VStack key={h.hour} spacing={1} flex="1" justify="end" h="full">
                <Box w="full" bg="teal.500" borderRadius="3px" h={`${(h.count / maxHourly) * 100}%`} title={`${h.hour_label}: ${h.count}`} />
                <Text fontSize="9px" color="gray.500" whiteSpace="nowrap">
                  {h.hour_label}
                </Text>
              </VStack>
            ))}
          </HStack>
        )}
      </Section>
      <Section title="Top 10 visitors by time spent">
        {data.top_users.length === 0 ? (
          <Text fontSize="sm" color="gray.500">No data for this period.</Text>
        ) : (
          <Table size="sm">
            <Thead>
              <Tr>
                <Th>#</Th>
                <Th>Name</Th>
                <Th>Batch</Th>
                <Th isNumeric>Visits</Th>
                <Th isNumeric>Total time</Th>
              </Tr>
            </Thead>
            <Tbody>
              {data.top_users.map((u) => (
                <Tr key={u.rank}>
                  <Td>{u.rank}</Td>
                  <Td>{u.name}</Td>
                  <Td>{u.batch || '—'}</Td>
                  <Td isNumeric>{fmtNum(u.visits)}</Td>
                  <Td isNumeric>{fmtMinutes(u.total_minutes)}</Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
      </Section>
    </VStack>
  )
}
VisualSummary.propTypes = { data: PropTypes.object.isRequired }

function ReportPreviewModal({ isOpen, onClose, reportType, filters }) {
  const type = TYPES[reportType] || TYPES['excel-summary']
  const { data, loading, error, reload } = useReportPreview(filters, isOpen && !!filters?.startDate)
  const [downloading, setDownloading] = useState(false)
  const toast = useToast()

  const range =
    filters?.startDate && filters?.endDate
      ? filters.startDate === filters.endDate
        ? fmtDate(filters.startDate)
        : `${fmtDate(filters.startDate)} – ${fmtDate(filters.endDate)}`
      : 'No period selected'

  const handleDownload = async () => {
    setDownloading(true)
    try {
      await libraryService[type.download](filters)
      toast({ title: 'Report downloaded', status: 'success', duration: 2500 })
    } catch (err) {
      toast({ title: 'Could not generate the report', description: err.message, status: 'error', duration: 4000 })
    } finally {
      setDownloading(false)
    }
  }

  let body
  if (!filters?.startDate) {
    body = <Text color="gray.500">Choose a day, month or date range first.</Text>
  } else if (loading && !data) {
    body = (
      <Center py={16}>
        <Spinner color="teal.500" />
      </Center>
    )
  } else if (error) {
    body = (
      <Center py={12} flexDirection="column" gap={3}>
        <Text>Couldn’t load the preview. {error.message}</Text>
        <Button size="sm" variant="outline" onClick={reload}>
          Retry
        </Button>
      </Center>
    )
  } else if (data) {
    body =
      reportType === 'excel-full' ? <FullData data={data} /> : reportType === 'pdf' ? <VisualSummary data={data} /> : <NumericalSummary data={data} />
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="5xl" scrollBehavior="inside">
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>
          <HStack spacing={3}>
            <Icon as={type.icon} boxSize={6} color="teal.600" />
            <Box>
              <Text>{type.title}</Text>
              <Text fontSize="sm" fontWeight={400} color="gray.500">
                {range}
                {filters?.batch && filters.batch !== 'all' ? ` · ${filters.batch}` : ''}
                {filters?.gender && filters.gender !== 'all' ? ` · ${filters.gender}` : ''}
              </Text>
            </Box>
          </HStack>
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody>{body}</ModalBody>
        <ModalFooter gap={3}>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button
            colorScheme="teal"
            leftIcon={<Icon as={ArrowDownTrayIcon} boxSize={4} />}
            onClick={handleDownload}
            isLoading={downloading}
            loadingText="Generating…"
            isDisabled={!filters?.startDate || !!error}
          >
            Download
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}

ReportPreviewModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  reportType: PropTypes.string,
  filters: PropTypes.shape({
    startDate: PropTypes.string,
    endDate: PropTypes.string,
    batch: PropTypes.string,
    gender: PropTypes.string,
    filterType: PropTypes.string,
  }),
}

export default ReportPreviewModal

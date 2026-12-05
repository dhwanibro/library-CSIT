// Monthly report — the library's own monthly report sheet, as an interactive page (LS-3, LS-5, W4/W6)
import { useMemo, useState } from 'react'
import {
  Box,
  Button,
  Flex,
  Grid,
  HStack,
  Icon,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  Badge,
  ButtonGroup,
  Progress,
} from '@chakra-ui/react'
import { ArrowDownTrayIcon, UsersIcon, UserIcon, ArrowUpTrayIcon, ArrowDownOnSquareIcon, InformationCircleIcon } from '@heroicons/react/24/outline'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Legend, LineChart, Line } from 'recharts'
import StatTile, { Panel, PanelHeader } from '../components/common/StatTile'
import { report, LAST, monthLabel, series, fmt, pctChange } from '../data/reportHelpers'

const COLORS = { teal: '#1f6f69', gold: '#e59e0b', slate: '#6b7480', light: '#9fcac5' }
const tooltipStyle = { borderRadius: 10, border: '1px solid #dcdfe3', fontSize: 12 }
const axis = { tickLine: false, axisLine: false, fontSize: 11, tick: { fill: '#6b7480' } }

function Change({ now, prev, label }) {
  const p = pctChange(now, prev)
  if (p == null) return null
  return (
    <Text fontSize="xs" color={p >= 0 ? 'green.600' : 'red.500'}>
      {p >= 0 ? '▲' : '▼'} {Math.abs(p).toFixed(0)}% <Text as="span" color="ink.500">{label}</Text>
    </Text>
  )
}

function downloadCsv(idx) {
  const m = report.months[idx]
  const rows = [['Section', 'Metric', monthLabel(m, { month: 'long', year: 'numeric' })]]
  report.collection.forEach((s) => rows.push(['Library collection', s.label, s.values[idx] ?? '']))
  report.subjects.forEach((s) => rows.push(['Collection by subject (DDC)', `${s.classNo} ${s.label}`, s.values[idx] ?? '']))
  report.usage.forEach((s) => rows.push(['Library usage', s.label, s.values[idx] ?? '']))
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `library-monthly-report-${m}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

function MonthlyReport() {
  const [idx, setIdx] = useState(LAST)
  const [range, setRange] = useState(24)
  const m = report.months[idx]
  const prev = idx - 1
  const lastYear = report.months.indexOf(`${Number(m.slice(0, 4)) - 1}${m.slice(4)}`)
  const v = (group, key) => series(group, key)[idx]
  const vAt = (group, key, i) => (i >= 0 ? series(group, key)[i] : null)

  const trend = useMemo(() => {
    const start = Math.max(0, idx - range + 1)
    return report.months.slice(start, idx + 1).map((mm, j) => {
      const i = start + j
      return {
        month: monthLabel(mm, { month: 'short', year: '2-digit' }),
        Students: series('usage', 'students_per_day')[i],
        Faculty: series('usage', 'faculty_per_day')[i],
        Staff: series('usage', 'staff_per_day')[i],
        Issued: series('usage', 'library_items_issued_per_day')[i],
        Returned: series('usage', 'library_items_returned_per_day')[i],
        Titles: series('collection', 'titles')[i],
        Volumes: series('collection', 'volumes')[i],
      }
    })
  }, [idx, range])

  const subjects = useMemo(
    () => report.subjects.map((s) => ({ name: `${s.classNo} ${s.label.replace('Computer Science Knowledge & Systems', 'Computer Sci. & General')}`, books: s.values[idx] })).sort((a, b) => b.books - a.books),
    [idx],
  )

  const withTx = v('usage', 'books_with_transactions')
  const withoutTx = v('usage', 'books_without_transactions')
  const txShare = withTx && withoutTx ? (withTx / (withTx + withoutTx)) * 100 : null

  const monthOptions = [...report.months].map((mm, i) => ({ mm, i })).reverse()

  return (
    <Stack spacing={6}>
      <Flex justify="space-between" align={{ base: 'start', md: 'center' }} direction={{ base: 'column', md: 'row' }} gap={3}>
        <Box>
          <Text fontSize="2xl" fontWeight={700} letterSpacing="-0.02em">
            {monthLabel(m, { month: 'long', year: 'numeric' })}
          </Text>
          <HStack spacing={1.5} color="ink.500" fontSize="sm">
            <Icon as={InformationCircleIcon} boxSize={4} />
            <Text>From the library’s monthly report · {report.months.length} months on record since {monthLabel(report.months[0])}</Text>
          </HStack>
        </Box>
        <HStack>
          <Select value={idx} onChange={(e) => setIdx(Number(e.target.value))} bg="white" size="md" w="200px" aria-label="Month">
            {monthOptions.map(({ mm, i }) => (
              <option key={mm} value={i}>
                {monthLabel(mm, { month: 'long', year: 'numeric' })}
              </option>
            ))}
          </Select>
          <Button leftIcon={<Icon as={ArrowDownTrayIcon} boxSize={4} />} variant="outline" bg="white" onClick={() => downloadCsv(idx)}>
            CSV
          </Button>
        </HStack>
      </Flex>

      <SimpleGrid columns={{ base: 1, sm: 2, xl: 4 }} spacing={4}>
        <StatTile
          emphasis
          label="Users per day"
          value={fmt(v('usage', 'users_per_day'))}
          icon={UsersIcon}
          hint={`${fmt(v('usage', 'students_per_day'))} students · ${fmt(v('usage', 'faculty_per_day'), 1)} faculty · ${fmt(v('usage', 'staff_per_day'), 1)} staff`}
        />
        <StatTile
          label="Unique users in the month"
          value={fmt(v('usage', 'unique_users_during_the_month'))}
          icon={UserIcon}
          footer={
            <Box mt={2}>
              <Change now={v('usage', 'unique_users_during_the_month')} prev={vAt('usage', 'unique_users_during_the_month', lastYear)} label="vs last year" />
            </Box>
          }
        />
        <StatTile
          label="Items issued per day"
          value={fmt(v('usage', 'library_items_issued_per_day'), 1)}
          icon={ArrowUpTrayIcon}
          accent="gold"
          footer={
            <Box mt={2}>
              <Change now={v('usage', 'library_items_issued_per_day')} prev={vAt('usage', 'library_items_issued_per_day', prev)} label="vs previous month" />
            </Box>
          }
        />
        <StatTile
          label="Items returned per day"
          value={fmt(v('usage', 'library_items_returned_per_day'), 1)}
          icon={ArrowDownOnSquareIcon}
          accent="gold"
          footer={
            <Box mt={2}>
              <Change now={v('usage', 'library_items_returned_per_day')} prev={vAt('usage', 'library_items_returned_per_day', prev)} label="vs previous month" />
            </Box>
          }
        />
      </SimpleGrid>

      <Panel>
        <PanelHeader
          title="Daily users, month by month"
          subtitle="Average people per day — the summer break (May–July) shows clearly"
          right={
            <ButtonGroup size="xs" isAttached variant="outline">
              {[12, 24, 60].map((r) => (
                <Button key={r} onClick={() => setRange(r)} bg={range === r ? 'brand.50' : 'white'} color={range === r ? 'brand.700' : 'ink.600'}>
                  {r === 60 ? '5 yrs' : `${r} mo`}
                </Button>
              ))}
            </ButtonGroup>
          }
        />
        <Box h="280px">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="gStudents" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLORS.teal} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={COLORS.teal} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#eceef0" />
              <XAxis dataKey="month" {...axis} minTickGap={16} />
              <YAxis {...axis} />
              <Tooltip contentStyle={tooltipStyle} formatter={(val) => fmt(val, 1)} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Area type="monotone" dataKey="Students" stroke={COLORS.teal} strokeWidth={2} fill="url(#gStudents)" />
              <Area type="monotone" dataKey="Faculty" stroke={COLORS.gold} strokeWidth={2} fill="transparent" />
              <Area type="monotone" dataKey="Staff" stroke={COLORS.slate} strokeWidth={1.5} fill="transparent" />
            </AreaChart>
          </ResponsiveContainer>
        </Box>
      </Panel>

      <Grid templateColumns={{ base: '1fr', xl: '1fr 1fr' }} gap={4}>
        <Panel>
          <PanelHeader title="Circulation per day" subtitle="Items issued and returned, daily average" />
          <Box h="240px">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#eceef0" />
                <XAxis dataKey="month" {...axis} minTickGap={16} />
                <YAxis {...axis} />
                <Tooltip contentStyle={tooltipStyle} formatter={(val) => fmt(val, 1)} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="Issued" stroke={COLORS.teal} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="Returned" stroke={COLORS.gold} strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </Box>
        </Panel>

        <Panel>
          <PanelHeader title="Time spent in the library" subtitle="Average people per day by length of stay" />
          <Table size="sm">
            <Thead>
              <Tr>
                <Th textTransform="none" letterSpacing={0} color="ink.500">
                  Stay
                </Th>
                <Th isNumeric textTransform="none" letterSpacing={0} color="ink.500">
                  Students
                </Th>
                <Th isNumeric textTransform="none" letterSpacing={0} color="ink.500">
                  Faculty
                </Th>
              </Tr>
            </Thead>
            <Tbody>
              {[1, 2, 3].map((h) => (
                <Tr key={h}>
                  <Td>More than {h} hour{h > 1 ? 's' : ''}</Td>
                  <Td isNumeric fontWeight={600}>
                    {fmt(v('usage', `students_spending_more_than_${h}_hour_per_day`), 1)}
                  </Td>
                  <Td isNumeric>{fmt(v('usage', `faculty_spending_more_than_${h}_hour_per_day`), 1)}</Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
          <Box mt={5}>
            <Text fontSize="sm" fontWeight={600} mb={2}>
              Unique users this month
            </Text>
            <SimpleGrid columns={3} spacing={3}>
              {[
                ['Undergraduate', 'unique_undergraduate_students_during_the_month'],
                ['Postgraduate', 'unique_post_graduate_students_during_the_month'],
                ['Faculty', 'unique_faculty_during_the_month'],
              ].map(([label, key]) => (
                <Box key={key} bg="ink.50" borderRadius="10px" p={3}>
                  <Text fontSize="xs" color="ink.500">
                    {label}
                  </Text>
                  <Text fontSize="xl" fontWeight={700}>
                    {fmt(v('usage', key))}
                  </Text>
                </Box>
              ))}
            </SimpleGrid>
          </Box>
        </Panel>
      </Grid>

      <Grid templateColumns={{ base: '1fr', xl: '3fr 2fr' }} gap={4}>
        <Panel>
          <PanelHeader title="Collection by subject" subtitle="Dewey Decimal classes · number of books" />
          <Box h="340px">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjects} layout="vertical" margin={{ top: 0, right: 24, left: 8, bottom: 0 }}>
                <CartesianGrid horizontal={false} stroke="#eceef0" />
                <XAxis type="number" {...axis} />
                <YAxis type="category" dataKey="name" {...axis} width={190} />
                <Tooltip contentStyle={tooltipStyle} formatter={(val) => [fmt(val), 'Books']} cursor={{ fill: 'rgba(31,111,105,0.06)' }} />
                <Bar dataKey="books" fill={COLORS.teal} radius={[0, 4, 4, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </Box>
        </Panel>

        <Panel>
          <PanelHeader
            title="Library collection"
            subtitle={`As of ${monthLabel(m, { month: 'long', year: 'numeric' })}`}
            right={<Badge colorScheme="green">+{fmt((v('collection', 'titles') || 0) - (vAt('collection', 'titles', lastYear) || 0))} titles in 12 mo</Badge>}
          />
          <Table size="sm">
            <Tbody>
              {report.collection.map((s) => (
                <Tr key={s.key}>
                  <Td pl={0} color="ink.600">
                    {s.label}
                  </Td>
                  <Td isNumeric pr={0} fontWeight={600}>
                    {fmt(s.values[idx])}
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
          {txShare != null && (
            <Box mt={5}>
              <Flex justify="space-between" fontSize="sm" mb={1.5}>
                <Text fontWeight={600}>Books ever borrowed</Text>
                <Text color="ink.600">{txShare.toFixed(0)}%</Text>
              </Flex>
              <Progress value={txShare} colorScheme="brand" size="sm" borderRadius="full" bg="ink.100" />
              <Text fontSize="xs" color="ink.500" mt={1.5}>
                {fmt(withTx)} books have at least one transaction; {fmt(withoutTx)} have never been issued.
              </Text>
            </Box>
          )}
        </Panel>
      </Grid>

      <Text fontSize="xs" color="ink.400">
        Source: {report.source}. Figures will update automatically once the Koha and gate data feeds are connected (A3 · C15, C17).
      </Text>
    </Stack>
  )
}

export default MonthlyReport

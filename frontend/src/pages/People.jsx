// People lookup (admins only): find a student, faculty or staff member and see their library visits.
// Every search and profile view is recorded by the API (people_lookup_audit).
import { useCallback, useEffect, useMemo, useState } from 'react'
import PropTypes from 'prop-types'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Badge,
  Box,
  Button,
  Flex,
  Grid,
  Heading,
  HStack,
  Icon,
  Input,
  InputGroup,
  InputLeftElement,
  Select,
  Skeleton,
  Stack,
  Table,
  TableContainer,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
} from '@chakra-ui/react'
import { MagnifyingGlassIcon, ShieldCheckIcon, ClockIcon, CalendarDaysIcon, ArrowRightEndOnRectangleIcon, ChartBarIcon } from '@heroicons/react/24/outline'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts'
import peopleService from '../services/peopleService'
import StatTile, { Panel, PanelHeader } from '../components/common/StatTile'
import { authService } from '../services/authService'
import { fmt, monthLabel } from '../data/reportHelpers'

const TYPE_LABEL = { student: 'Student', faculty: 'Faculty', staff: 'Staff & others' }
const TYPE_COLOR = { student: 'teal', faculty: 'purple', staff: 'gray' }
const IST = { timeZone: 'Asia/Kolkata' }

const dateText = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { ...IST, day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const timeText = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { ...IST, hour: 'numeric', minute: '2-digit' }) : '—')
const stayText = (min) => (min == null ? '—' : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`)
function relativeDay(iso) {
  if (!iso) return 'Never'
  const day = (d) => new Date(new Date(d).toLocaleDateString('en-CA', IST)).getTime()
  const diff = Math.round((day(Date.now()) - day(iso)) / 86400000)
  if (diff === 0) return `Today, ${timeText(iso)}`
  if (diff === 1) return `Yesterday, ${timeText(iso)}`
  if (diff < 7) return `${diff} days ago`
  return dateText(iso)
}

function useDebounced(value, ms) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

// ---------------------------------------------------------------- search results
function Results({ state, selected, onOpen }) {
  if (state.loading) return <Stack>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h="44px" borderRadius="md" />)}</Stack>
  if (state.error) return <Text color="red.600" fontSize="sm">{state.error}</Text>
  if (!state.data) return <Text color="ink.500" fontSize="sm">Type at least 2 letters of a name, or an ID or email.</Text>
  if (!state.data.results.length) return <Text color="ink.500" fontSize="sm">No one matches “{state.data.query}”.</Text>
  const { results, total } = state.data
  return (
    <Box>
      <TableContainer>
        <Table size="sm">
          <Thead>
            <Tr>
              <Th>Name</Th>
              <Th display={{ base: 'none', md: 'table-cell' }}>Batch</Th>
              <Th>Last visit</Th>
              <Th isNumeric display={{ base: 'none', sm: 'table-cell' }}>Visits · 30 d</Th>
            </Tr>
          </Thead>
          <Tbody>
            {results.map((r) => (
              <Tr
                key={r.employee_code}
                onClick={() => onOpen(r.employee_code)}
                onKeyDown={(e) => (e.key === 'Enter' ? onOpen(r.employee_code) : null)}
                tabIndex={0}
                cursor="pointer"
                bg={selected === r.employee_code ? 'brand.50' : undefined}
                _hover={{ bg: 'ink.50' }}
              >
                <Td>
                  <HStack spacing={2}>
                    <Text fontWeight={600} fontSize="sm">{r.name}</Text>
                    {r.inside_now && <Badge colorScheme="green" fontSize="2xs">Inside</Badge>}
                  </HStack>
                  <Text fontSize="xs" color="ink.500">{r.employee_code} · {TYPE_LABEL[r.type]}</Text>
                </Td>
                <Td display={{ base: 'none', md: 'table-cell' }} fontSize="sm">{r.batch}</Td>
                <Td fontSize="sm">{relativeDay(r.last_visit)}</Td>
                <Td isNumeric display={{ base: 'none', sm: 'table-cell' }} fontSize="sm">{fmt(r.visits_30d)}</Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </TableContainer>
      {total > results.length && (
        <Text fontSize="xs" color="ink.500" mt={2}>Showing {results.length} of {fmt(total)}. Type more of the name to narrow it down.</Text>
      )}
    </Box>
  )
}
const asyncShape = PropTypes.shape({ data: PropTypes.object, error: PropTypes.string, loading: PropTypes.bool })
Results.propTypes = { state: asyncShape.isRequired, selected: PropTypes.string, onOpen: PropTypes.func.isRequired }

// ---------------------------------------------------------------- profile
function Profile({ state, onRetry }) {
  if (state.loading) {
    return (
      <Stack spacing={4}>
        <Skeleton h="80px" borderRadius="card" />
        <Grid templateColumns="repeat(2, minmax(0,1fr))" gap={4}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h="110px" borderRadius="card" />)}</Grid>
        <Skeleton h="220px" borderRadius="card" />
      </Stack>
    )
  }
  if (state.error) {
    return (
      <Panel>
        <Text color="red.600" fontSize="sm" mb={3}>{state.error}</Text>
        <Button size="sm" onClick={onRetry}>Try again</Button>
      </Panel>
    )
  }
  if (!state.data) {
    return (
      <Panel h="100%" display="flex" alignItems="center" justifyContent="center" minH="240px">
        <Text color="ink.500" fontSize="sm" textAlign="center">Choose someone from the results to see their library visits.</Text>
      </Panel>
    )
  }
  const { person, summary: s, monthly, recent } = state.data
  const chart = monthly.map((m) => ({ ...m, label: monthLabel(m.month) }))
  return (
    <Stack spacing={4}>
      <Panel>
        <Flex justify="space-between" align="start" gap={3} wrap="wrap">
          <Box minW={0}>
            <Heading size="md">{person.name}</Heading>
            <Text color="ink.500" fontSize="sm" mt={1}>
              {person.employee_code}
              {person.student_no && person.student_no !== person.employee_code ? ` · ${person.student_no}` : ''}
              {person.email ? ` · ${person.email}` : ''}
            </Text>
            <HStack mt={2} spacing={2} wrap="wrap">
              <Badge colorScheme={TYPE_COLOR[person.type]}>{TYPE_LABEL[person.type]}</Badge>
              <Badge variant="outline">{person.batch}</Badge>
              {person.designation && <Badge variant="outline">{person.designation}</Badge>}
              {person.status && person.status !== 'Active' && <Badge colorScheme="orange">{person.status}</Badge>}
            </HStack>
          </Box>
          {s.inside_now ? (
            <Badge colorScheme="green" px={3} py={1} borderRadius="full">● In the library since {timeText(s.current_entry_time)}</Badge>
          ) : (
            <Badge colorScheme="gray" px={3} py={1} borderRadius="full">Not in the library</Badge>
          )}
        </Flex>
      </Panel>

      <Grid templateColumns={{ base: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))', '2xl': 'repeat(4, minmax(0,1fr))' }} gap={4}>
        <StatTile label="Visits" value={fmt(s.total_visits)} icon={ArrowRightEndOnRectangleIcon} hint={`${fmt(s.visits_30d)} in the last 30 days`} />
        <StatTile label="Hours in the library" value={fmt(s.total_hours, 1)} unit="h" icon={ClockIcon} accent="gold" hint={`${fmt(s.hours_30d, 1)} h in the last 30 days`} />
        <StatTile label="Average stay" value={s.avg_stay_minutes == null ? '—' : stayText(s.avg_stay_minutes)} icon={ChartBarIcon} hint="Completed visits" />
        <StatTile label="Last visit" value={relativeDay(s.last_visit)} icon={CalendarDaysIcon} accent="gold" hint={s.first_visit ? `First seen ${dateText(s.first_visit)}` : 'No visits recorded'} />
      </Grid>

      <Panel>
        <PanelHeader title="Visits per month" subtitle="Last 12 months" />
        <Box h="200px">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E8ECEB" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} interval={0} angle={-30} textAnchor="end" height={40} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <ChartTooltip formatter={(v, n, p) => [`${v} visits · ${p.payload.hours} h`, p.payload.label]} labelFormatter={() => ''} />
              <Bar dataKey="visits" fill="#1F6F64" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Box>
      </Panel>

      <Panel>
        <PanelHeader title="Recent visits" subtitle={recent.length ? `Latest ${recent.length}` : undefined} />
        {recent.length ? (
          <TableContainer>
            <Table size="sm">
              <Thead>
                <Tr>
                  <Th>Date</Th>
                  <Th>In</Th>
                  <Th>Out</Th>
                  <Th isNumeric>Stay</Th>
                </Tr>
              </Thead>
              <Tbody>
                {recent.map((v) => (
                  <Tr key={v.entry_time}>
                    <Td fontSize="sm">{dateText(v.entry_time)}</Td>
                    <Td fontSize="sm">{timeText(v.entry_time)}</Td>
                    <Td fontSize="sm">
                      {v.status === 'active' ? <Badge colorScheme="green">Inside</Badge> : v.status === 'anomaly' ? <Badge colorScheme="orange" title="No exit punch before closing">No exit</Badge> : timeText(v.exit_time)}
                    </Td>
                    <Td isNumeric fontSize="sm">{v.status === 'anomaly' ? '—' : stayText(v.duration_minutes)}</Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </TableContainer>
        ) : (
          <Text color="ink.500" fontSize="sm">No visits recorded yet.</Text>
        )}
      </Panel>
    </Stack>
  )
}
Profile.propTypes = { state: asyncShape.isRequired, onRetry: PropTypes.func.isRequired }

// ---------------------------------------------------------------- page
function People() {
  const navigate = useNavigate()
  const { code } = useParams()
  const isAdmin = authService.getCurrentUser()?.role === 'admin'
  const [q, setQ] = useState('')
  const [type, setType] = useState('all')
  const debounced = useDebounced(q.trim(), 300)
  const [results, setResults] = useState({ data: null, error: null, loading: false })
  const [profile, setProfile] = useState({ data: null, error: null, loading: false })

  useEffect(() => {
    if (!isAdmin || debounced.length < 2) {
      setResults({ data: null, error: null, loading: false })
      return undefined
    }
    let cancelled = false
    setResults((r) => ({ ...r, loading: true, error: null }))
    peopleService
      .search({ q: debounced, type })
      .then((data) => !cancelled && setResults({ data, error: null, loading: false }))
      .catch((e) => !cancelled && setResults({ data: null, error: e.message, loading: false }))
    return () => {
      cancelled = true
    }
  }, [debounced, type, isAdmin])

  const loadProfile = useCallback(() => {
    if (!code || !isAdmin) {
      setProfile({ data: null, error: null, loading: false })
      return undefined
    }
    let cancelled = false
    setProfile({ data: null, error: null, loading: true })
    peopleService
      .getPerson(code)
      .then((data) => !cancelled && setProfile({ data, error: null, loading: false }))
      .catch((e) => !cancelled && setProfile({ data: null, error: e.status === 404 ? 'No one with that ID is in the library records.' : e.message, loading: false }))
    return () => {
      cancelled = true
    }
  }, [code, isAdmin])
  useEffect(() => loadProfile(), [loadProfile])

  const open = useCallback((c) => navigate(`/people/${encodeURIComponent(c)}`), [navigate])
  const note = useMemo(
    () => (
      <HStack spacing={1.5} color="ink.500" fontSize="xs">
        <Icon as={ShieldCheckIcon} boxSize={4} />
        <Text>Admins only. Every search and profile view is recorded.</Text>
      </HStack>
    ),
    [],
  )

  if (!isAdmin) {
    return (
      <Panel maxW="560px">
        <PanelHeader title="People lookup" />
        <Text fontSize="sm" color="ink.600">Only admin accounts can look people up. Ask the library admin if you need access.</Text>
      </Panel>
    )
  }

  return (
    <Stack spacing={5}>
      <Flex justify="space-between" align={{ base: 'start', md: 'center' }} direction={{ base: 'column', md: 'row' }} gap={2}>
        <Box>
          <Heading size="lg">People lookup</Heading>
          <Text color="ink.500" mt={1}>Find a student, faculty or staff member and see their library visits.</Text>
        </Box>
        {note}
      </Flex>

      <Grid templateColumns={{ base: 'minmax(0,1fr)', xl: 'minmax(340px,0.9fr) minmax(0,1.4fr)' }} gap={5} alignItems="start">
        <Panel>
          <Stack spacing={3} mb={4}>
            <InputGroup>
              <InputLeftElement pointerEvents="none">
                <Icon as={MagnifyingGlassIcon} boxSize={4} color="ink.400" />
              </InputLeftElement>
              <Input
                autoFocus
                placeholder="Name, ID or email"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search people"
                maxLength={100}
              />
            </InputGroup>
            <Select value={type} onChange={(e) => setType(e.target.value)} aria-label="Who to search" size="sm">
              <option value="all">Everyone</option>
              <option value="student">Students</option>
              <option value="faculty">Faculty</option>
              <option value="staff">Staff & others</option>
            </Select>
          </Stack>
          <Results state={results} selected={code} onOpen={open} />
        </Panel>
        <Profile state={profile} onRetry={loadProfile} />
      </Grid>
    </Stack>
  )
}

export default People

// Overview — W2 (A2): the questions the library asks most, with zero clicks after login.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { Link as RouterLink } from 'react-router-dom'
import {
  Badge,
  Box,
  Button,
  Flex,
  Grid,
  Heading,
  HStack,
  Icon,
  IconButton,
  Link,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Tooltip,
  Progress,
} from '@chakra-ui/react'
import {
  UsersIcon,
  ArrowRightEndOnRectangleIcon,
  UserIcon,
  ClockIcon,
  ArrowPathIcon,
  BookOpenIcon,
  ArrowTopRightOnSquareIcon,
  ChartBarIcon,
  ArrowRightIcon,
  ArrowTrendingUpIcon,
  ArrowTrendingDownIcon,
  ArrowUturnLeftIcon,
  ArrowsRightLeftIcon,
  BookmarkIcon,
} from '@heroicons/react/24/outline'
import { ComposedChart, Bar, Cell, Line, XAxis, YAxis, Tooltip as ChartTooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import libraryService from '../services/libraryService'
import kohaService from '../services/kohaService'
import { authService } from '../services/authService'
import StatTile, { Panel, PanelHeader } from '../components/common/StatTile'
import { lastIndex, seriesOf, sameMonthLastYear, monthLabel, fmt, pctChange } from '../data/reportHelpers'
import { useMonthlyReport } from '../hooks/useMonthlyReport'
import { LIBRARY_LINKS } from '../data/libraryFaq'

const REFRESH_MS = 30 * 1000
const OPEN_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0]
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const isoDaysAgo = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
// position of an hour within the opening day (9 AM = 0 … midnight = 15)
const slot = (h) => (h + 15) % 24

// Average entries per hour on the same weekday over the last 4 weeks (A1 · US-04)
async function loadUsualDay() {
  const days = await Promise.all([7, 14, 21, 28].map((n) => libraryService.getHourlyPattern(isoDaysAgo(n)).catch(() => null)))
  const valid = days.filter((d) => Array.isArray(d) && d.length)
  if (!valid.length) return null
  const sums = new Map()
  valid.forEach((rows) => rows.forEach((r) => sums.set(Number(r.hour), (sums.get(Number(r.hour)) || 0) + Number(r.entries ?? r.entry_count ?? 0))))
  return new Map([...sums.entries()].map(([h, v]) => [h, Math.round(v / valid.length)]))
}

const hourLabel = (h) => {
  const n = Number(h)
  if (Number.isNaN(n)) return String(h)
  const suffix = n >= 12 ? 'pm' : 'am'
  const hh = n % 12 === 0 ? 12 : n % 12
  return `${hh}${suffix}`
}

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

// Loads one endpoint and keeps the last good value if a refresh fails (A2 · W2 state B)
function useLive(fetcher) {
  const [state, setState] = useState({ data: null, error: null, loading: true, at: null })
  const load = useCallback(async () => {
    try {
      const data = await fetcher()
      setState({ data, error: null, loading: false, at: new Date() })
    } catch (error) {
      setState((s) => ({ ...s, error, loading: false }))
    }
  }, [fetcher])
  return [state, load]
}

// Circulation today, from Koha (A3 · LS-2). Hidden until Koha is connected; never shows made-up zeros.
function CirculationToday({ circ, coll, onRetry }) {
  const c = circ.data
  const k = coll.data
  const notConnected = (!c || c.status === 'not_configured') && (!k || k.status === 'not_configured')
  if (notConnected && !circ.error && !coll.error) return null
  const circOk = c && c.status !== 'not_configured'
  const waiting = c?.status === 'no_data'
  const stale = c?.status === 'stale' || k?.status === 'stale'
  const at = c?.as_of || k?.as_of
  const tile = { loading: circ.loading && !c, error: circ.error && !c ? circ.error : null, onRetry }
  const value = (v) => (circOk && !waiting && v != null ? fmt(v) : '—')
  const showCollection = k && k.status !== 'not_configured'
  return (
    <Box>
      <Flex justify="space-between" align="baseline" mb={3} gap={2} wrap="wrap">
        <Text fontWeight={600}>Circulation today</Text>
        <Badge colorScheme={stale || circ.error ? 'orange' : 'gray'} variant="subtle" px={2.5} py={0.5} borderRadius="full" fontWeight={500}>
          From Koha
          {waiting ? ' · waiting for the first sync' : ''}
          {at ? ` · ${stale ? 'last updated' : 'updated'} ${new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : ''}
        </Badge>
      </Flex>
      <Grid templateColumns={{ base: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))', xl: `repeat(${showCollection ? 4 : 3}, minmax(0,1fr))` }} gap={4}>
        <StatTile label="Issued today" value={value(c?.issued)} icon={ArrowRightEndOnRectangleIcon} hint="Checkouts since opening" {...tile} />
        <StatTile label="Returned today" value={value(c?.returned)} icon={ArrowUturnLeftIcon} accent="gold" {...tile} />
        <StatTile label="Renewed today" value={value(c?.renewals)} icon={ArrowsRightLeftIcon} {...tile} />
        {showCollection && (
          <StatTile
            label="On loan now"
            value={k.on_loan != null ? fmt(k.on_loan) : '—'}
            icon={BookmarkIcon}
            accent="gold"
            hint={k.items != null ? `of ${fmt(k.items)} items · ${fmt(k.titles)} titles` : 'Waiting for the first sync'}
            loading={coll.loading && !k}
            error={coll.error && !k ? coll.error : null}
            onRetry={onRetry}
          />
        )}
      </Grid>
    </Box>
  )
}

const liveShape = PropTypes.shape({ data: PropTypes.object, error: PropTypes.any, loading: PropTypes.bool })
CirculationToday.propTypes = { circ: liveShape.isRequired, coll: liveShape.isRequired, onRetry: PropTypes.func.isRequired }

function Trend({ value, suffix = 'vs same month last year' }) {
  if (value == null) return null
  const up = value >= 0
  return (
    <HStack spacing={1} fontSize="xs" color={up ? 'green.600' : 'red.500'}>
      <Icon as={up ? ArrowTrendingUpIcon : ArrowTrendingDownIcon} boxSize={3.5} />
      <Text>
        {up ? '+' : ''}
        {value.toFixed(0)}% <Text as="span" color="ink.500">{suffix}</Text>
      </Text>
    </HStack>
  )
}

Trend.propTypes = { value: PropTypes.number, suffix: PropTypes.string }

function Overview() {
  const user = authService.getCurrentUser()
  const [occ, loadOcc] = useLive(useCallback(() => libraryService.getLiveOccupancy(), []))
  const [hourly, loadHourly] = useLive(useCallback(() => libraryService.getHourlyEntries(), []))
  const [peak, loadPeak] = useLive(useCallback(() => libraryService.getPeakHour(), []))
  const [batches, loadBatches] = useLive(useCallback(() => libraryService.getBatchLiveCount(), []))
  const [circ, loadCirc] = useLive(useCallback(() => kohaService.getCirculationSummary(), []))
  const [coll, loadColl] = useLive(useCallback(() => kohaService.getCollectionSummary(), []))
  const loadKoha = useCallback(() => Promise.all([loadCirc(), loadColl()]), [loadCirc, loadColl])
  const [usual, setUsual] = useState(null)
  useEffect(() => {
    loadUsualDay().then(setUsual).catch(() => setUsual(null))
  }, [])
  const [refreshing, setRefreshing] = useState(false)
  const timer = useRef(null)

  const refreshAll = useCallback(async () => {
    setRefreshing(true)
    await Promise.all([loadOcc(), loadHourly(), loadPeak(), loadBatches(), loadKoha()])
    setRefreshing(false)
  }, [loadOcc, loadHourly, loadPeak, loadBatches, loadKoha])

  useEffect(() => {
    refreshAll()
    timer.current = setInterval(refreshAll, REFRESH_MS)
    return () => clearInterval(timer.current)
  }, [refreshAll])

  const o = occ.data || {}
  const liveOk = !occ.error && !occ.loading
  const anyError = occ.error || hourly.error

  const hourlyData = useMemo(() => {
    const rows = Array.isArray(hourly.data) ? hourly.data : []
    const byHour = new Map(rows.map((r) => [Number(r.hour), Number(r.entry_count ?? r.count ?? 0)]))
    const nowSlot = slot(new Date().getHours())
    const beforeOpening = new Date().getHours() >= 2 && new Date().getHours() < 9
    // Today's bars stop at the current hour (no fake zeros for hours that haven't happened yet);
    // the dashed line shows a usual day for the whole opening period.
    return OPEN_HOURS.map((h) => ({
      hour: hourLabel(h),
      today: !beforeOpening && slot(h) <= nowSlot ? byHour.get(h) || 0 : null,
      usual: usual ? usual.get(h) ?? 0 : null,
      isNow: !beforeOpening && slot(h) === nowSlot,
    }))
  }, [hourly.data, usual])

  // "So far today vs a usual <weekday> by this time"
  const comparison = useMemo(() => {
    if (!usual) return null
    const done = hourlyData.filter((d) => d.today != null && !d.isNow)
    if (!done.length) return null
    const t = done.reduce((a, d) => a + d.today, 0)
    const u = done.reduce((a, d) => a + (d.usual || 0), 0)
    if (!u) return null
    const pct = Math.round(((t - u) / u) * 100)
    return { pct, text: Math.abs(pct) < 5 ? 'about the same as' : pct > 0 ? `${pct}% busier than` : `${-pct}% quieter than` }
  }, [hourlyData, usual])
  const weekday = WEEKDAYS[new Date().getDay()]

  const batchRows = Array.isArray(batches.data) ? batches.data.slice(0, 6) : []
  const batchMax = Math.max(1, ...batchRows.map((b) => Number(b.total_count) || 0))

  // Monthly report (latest month the library has reported), from GET /api/reports/monthly
  const { report, loading: reportLoading, error: reportError, reload: reloadReport } = useMonthlyReport()
  const LAST = lastIndex(report)
  const m = report?.months?.[LAST]
  const lastYearIdx = sameMonthLastYear(report, LAST)
  const usersPerDay = seriesOf(report, 'usage', 'users_per_day')
  const uniqueUsers = seriesOf(report, 'usage', 'unique_users_during_the_month')
  const issuedPerDay = seriesOf(report, 'usage', 'library_items_issued_per_day')
  const titles = seriesOf(report, 'collection', 'titles')[LAST]
  const volumes = seriesOf(report, 'collection', 'volumes')[LAST]
  const reportTile = { loading: reportLoading && !report, error: reportError && !report ? reportError : null, onRetry: reloadReport }

  const updatedAt = occ.at ? occ.at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : null

  return (
    <Stack spacing={6}>
      <Flex justify="space-between" align={{ base: 'start', md: 'center' }} direction={{ base: 'column', md: 'row' }} gap={3}>
        <Box>
          <Heading size="lg">
            {greeting()}
            {user?.username ? `, ${user.username.split(/[ .@]/)[0]}` : ''}
          </Heading>
          <Text color="ink.500" mt={1}>
            Here’s the library today.
          </Text>
        </Box>
        <HStack spacing={2}>
          {anyError ? (
            <Badge colorScheme="orange" px={2.5} py={1} borderRadius="full">
              ● Data delayed{updatedAt ? ` · last ${updatedAt}` : ''}
            </Badge>
          ) : (
            <Badge colorScheme="green" px={2.5} py={1} borderRadius="full">
              ● Live{updatedAt ? ` · updated ${updatedAt}` : ''}
            </Badge>
          )}
          <Tooltip label="Refresh now">
            <IconButton
              size="sm"
              variant="outline"
              colorScheme="gray"
              bg="white"
              aria-label="Refresh"
              icon={<Icon as={ArrowPathIcon} boxSize={4} />}
              onClick={refreshAll}
              isLoading={refreshing && !occ.loading}
            />
          </Tooltip>
        </HStack>
      </Flex>

      {/* Live KPIs */}
      <Grid templateColumns={{ base: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))', xl: 'repeat(4, minmax(0,1fr))' }} gap={4}>
        <StatTile
          emphasis
          label="In the library now"
          value={fmt(o.currently_active)}
          unit="people"
          icon={UsersIcon}
          loading={occ.loading}
          error={occ.error && !occ.data}
          onRetry={loadOcc}
          to="/live"
          hint={liveOk ? 'See who’s inside →' : undefined}
        />
        <StatTile label="Entries today" value={fmt(o.total_sessions)} icon={ArrowRightEndOnRectangleIcon} loading={occ.loading} error={occ.error && !occ.data} onRetry={loadOcc} hint="Gate entries since opening" />
        <StatTile label="Unique visitors today" value={fmt(o.unique_visitors)} icon={UserIcon} accent="gold" loading={occ.loading} error={occ.error && !occ.data} onRetry={loadOcc} hint="Each person counted once" />
        <StatTile
          label="Average stay today"
          value={o.avg_duration_minutes != null ? fmt(Number(o.avg_duration_minutes)) : '—'}
          unit="min"
          icon={ClockIcon}
          accent="gold"
          loading={occ.loading}
          error={occ.error && !occ.data}
          onRetry={loadOcc}
          hint={o.max_duration_minutes ? `Longest: ${fmt(Math.round(o.max_duration_minutes / 6) / 10, 1)} h` : undefined}
        />
      </Grid>

      <Grid templateColumns={{ base: 'minmax(0,1fr)', lg: 'minmax(0,1.75fr) minmax(260px,1fr)' }} gap={4} alignItems="stretch">
          <Panel>
            <PanelHeader
              title="Entries by hour"
              subtitle={
                comparison
                  ? `So far today is ${comparison.text} a usual ${weekday}`
                  : `Today vs a usual ${weekday} (average of the last 4 weeks)`
              }
              right={
                <HStack spacing={3} fontSize="xs" color="ink.500" flexShrink={0}>
                  <HStack spacing={1.5}>
                    <Box w="10px" h="10px" borderRadius="3px" bg="brand.500" />
                    <Text>Today</Text>
                  </HStack>
                  {usual && (
                    <HStack spacing={1.5}>
                      <Box w="14px" borderTop="2px dashed" borderColor="gold.500" />
                      <Text>Usual {weekday}</Text>
                    </HStack>
                  )}
                </HStack>
              }
            />
            {hourly.loading ? (
              <Skeleton h="240px" borderRadius="12px" />
            ) : hourly.error && !hourly.data ? (
              <Flex h="240px" align="center" justify="center" direction="column" gap={2} color="ink.500">
                <Text>Hourly data is unavailable right now.</Text>
                <Button size="sm" variant="outline" onClick={loadHourly}>
                  Retry
                </Button>
              </Flex>
            ) : (
              <Box h="240px">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={hourlyData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#eceef0" />
                    <XAxis dataKey="hour" tickLine={false} axisLine={false} fontSize={11} tick={{ fill: '#6b7480' }} interval="preserveStartEnd" minTickGap={8} />
                    <YAxis tickLine={false} axisLine={false} fontSize={11} tick={{ fill: '#6b7480' }} allowDecimals={false} />
                    <ChartTooltip
                      cursor={{ fill: 'rgba(31,111,105,0.06)' }}
                      contentStyle={{ borderRadius: 10, border: '1px solid #dcdfe3', fontSize: 12 }}
                      formatter={(v, name) => [v == null ? '—' : v, name]}
                    />
                    <Bar name="Today" dataKey="today" fill="#1f6f69" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false}>
                      {/* the current hour is still filling up, so it's drawn lighter */}
                      {hourlyData.map((d) => (
                        <Cell key={d.hour} fill={d.isNow ? '#6fada7' : '#1f6f69'} />
                      ))}
                    </Bar>
                    {usual && (
                      <Line
                        name={`Usual ${weekday}`}
                        dataKey="usual"
                        type="monotone"
                        stroke="#e59e0b"
                        strokeWidth={2}
                        strokeDasharray="5 4"
                        dot={false}
                        isAnimationActive={false}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </Box>
            )}
            {peak.data?.peak_count ? (
              <Text fontSize="xs" color="ink.500" mt={3}>
                Busiest hour so far: <b>{peak.data.peak_time || hourLabel(peak.data.peak_hour)}</b> with {fmt(peak.data.peak_count)} entries
              </Text>
            ) : null}
          </Panel>

          <Panel>
            <PanelHeader
              title="Inside now, by batch"
              subtitle="Checked in right now"
              right={
                <Button as={RouterLink} to="/live" size="xs" variant="ghost" rightIcon={<Icon as={ArrowRightIcon} boxSize={3} />}>
                  Details
                </Button>
              }
            />
            {batches.loading ? (
              <Stack spacing={3}>
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} h="22px" />
                ))}
              </Stack>
            ) : batches.error && !batches.data ? (
              <Text fontSize="sm" color="ink.500">
                Batch data is unavailable right now.
              </Text>
            ) : batchRows.length === 0 ? (
              <Text fontSize="sm" color="ink.500">
                No one is checked in at the moment.
              </Text>
            ) : (
              <Stack spacing={3.5}>
                {batchRows.map((b) => (
                  <Box key={b.batch}>
                    <Flex justify="space-between" fontSize="sm" mb={1}>
                      <Text fontWeight={500}>{b.batch}</Text>
                      <Text color="ink.600" fontWeight={600}>
                        {fmt(b.total_count)}
                      </Text>
                    </Flex>
                    <Progress value={(Number(b.total_count) / batchMax) * 100} size="sm" colorScheme="brand" borderRadius="full" bg="ink.100" />
                  </Box>
                ))}
              </Stack>
            )}
          </Panel>
        
      </Grid>

      <CirculationToday circ={circ} coll={coll} onRetry={loadKoha} />

      {/* From the monthly report */}
      <Box>
        <Flex justify="space-between" align="baseline" mb={3}>
          <Text fontWeight={600}>
            Monthly report{m ? ` · ${monthLabel(m, { month: 'long', year: 'numeric' })}` : ''}
          </Text>
          <Button as={RouterLink} to="/reports" size="sm" variant="link" rightIcon={<Icon as={ArrowRightIcon} boxSize={3} />}>
            Full report
          </Button>
        </Flex>
        <Grid templateColumns={{ base: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))', xl: 'repeat(4, minmax(0,1fr))' }} gap={4}>
          <StatTile label="Total titles" value={fmt(titles)} icon={BookOpenIcon} to="/reports" hint={`${fmt(volumes)} volumes (copies)`} {...reportTile} />
          <StatTile
            label="Users per day"
            {...reportTile}
            value={fmt(usersPerDay[LAST])}
            icon={UsersIcon}
            to="/reports"
            footer={<Box mt={2}><Trend value={pctChange(usersPerDay[LAST], usersPerDay[lastYearIdx])} /></Box>}
          />
          <StatTile
            label="Unique users in the month"
            {...reportTile}
            value={fmt(uniqueUsers[LAST])}
            icon={UserIcon}
            accent="gold"
            to="/reports"
            footer={<Box mt={2}><Trend value={pctChange(uniqueUsers[LAST], uniqueUsers[lastYearIdx])} /></Box>}
          />
          <StatTile
            label="Items issued per day"
            {...reportTile}
            value={fmt(issuedPerDay[LAST], 1)}
            icon={ChartBarIcon}
            accent="gold"
            to="/reports"
            footer={<Box mt={2}><Trend value={pctChange(issuedPerDay[LAST], issuedPerDay[lastYearIdx])} /></Box>}
          />
        </Grid>
      </Box>

      {/* Quick links */}
      <Panel>
        <PanelHeader title="Quick links" subtitle="Library systems the team uses every day" />
        <SimpleGrid columns={{ base: 1, md: 3 }} spacing={3}>
          {[
            { name: 'Library catalogue (OPAC)', url: LIBRARY_LINKS.opac, note: 'Search titles and check availability' },
            { name: 'Live circulation tracking', url: LIBRARY_LINKS.liveCirculation, note: 'Campus network only · uses its own login' },
            { name: 'Library website & e-resources', url: LIBRARY_LINKS.website, note: 'Off-Campus Access for databases' },
          ].map((l) => (
            <Link
              key={l.name}
              href={l.url}
              isExternal
              _hover={{ textDecoration: 'none', borderColor: 'brand.200', bg: 'brand.50' }}
              border="1px solid"
              borderColor="ink.100"
              borderRadius="12px"
              p={4}
              display="block"
              transition="all .15s"
            >
              <HStack justify="space-between">
                <Text fontWeight={600} fontSize="sm">
                  {l.name}
                </Text>
                <Icon as={ArrowTopRightOnSquareIcon} boxSize={4} color="ink.400" />
              </HStack>
              <Text fontSize="xs" color="ink.500" mt={1}>
                {l.note}
              </Text>
            </Link>
          ))}
        </SimpleGrid>
      </Panel>
    </Stack>
  )
}

export default Overview

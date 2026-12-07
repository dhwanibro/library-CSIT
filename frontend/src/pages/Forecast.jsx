// Forecast — expected visitors for the next two weeks and hour by hour for a chosen day.
// Learned from the library's own gate data (see backend/services/forecast.js). With too little
// history the page says how much more is needed instead of showing guesses.
import { useCallback, useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import { Badge, Box, Button, Flex, Grid, Heading, HStack, Progress, Skeleton, Stack, Text, Tooltip, Wrap, WrapItem } from '@chakra-ui/react'
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts'
import forecastService from '../services/forecastService'
import { Panel, PanelHeader } from '../components/common/StatTile'
import { fmt } from '../data/reportHelpers'

const shortDay = (ymd) => new Date(`${ymd}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
const dayName = (ymd, today) => {
  if (ymd === today) return 'Today'
  const t = new Date(`${today}T00:00:00`)
  t.setDate(t.getDate() + 1)
  const tomorrow = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
  return ymd === tomorrow ? 'Tomorrow' : shortDay(ymd)
}

function NotEnoughHistory({ data }) {
  const pct = Math.min(100, Math.round(((data.history_days || 0) / 21) * 100))
  return (
    <Panel maxW="720px">
      <PanelHeader title="Not enough history yet" subtitle="Forecasts appear once there are three of each weekday to learn from" />
      <Text fontSize="sm" color="ink.600" mb={3}>
        The database has <b>{fmt(data.history_days || 0)} day{data.history_days === 1 ? '' : 's'}</b> of gate data
        {data.history_from ? ` (since ${shortDay(data.history_from)})` : ''}. Forecasts need at least 21.
      </Text>
      <Progress value={pct} size="sm" colorScheme="teal" borderRadius="full" mb={4} />
      <Text fontSize="sm" color="ink.600">
        To get forecasts now, import past footfall from the gate system with <code>backend/sync/historical_backfill.py</code>{' '}
        (see NEXT_STEPS.md). Otherwise they start on their own in {Math.max(0, 21 - (data.history_days || 0))} days.
      </Text>
    </Panel>
  )
}
NotEnoughHistory.propTypes = { data: PropTypes.object.isRequired }

function Hourly({ date, today }) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const load = useCallback(() => {
    setState({ data: null, error: null, loading: true })
    forecastService
      .getHourly(date)
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((e) => setState({ data: null, error: e.message, loading: false }))
  }, [date])
  useEffect(() => load(), [load])

  const d = state.data
  return (
    <Panel>
      <PanelHeader
        title={`Hour by hour · ${dayName(date, today)}`}
        subtitle={d?.status === 'ok' ? `Expected people inside at half past each hour, from the last ${d.based_on_dates.length} ${d.weekday}s` : undefined}
      />
      {state.loading && <Skeleton h="220px" borderRadius="md" />}
      {state.error && (
        <HStack>
          <Text color="red.600" fontSize="sm">{state.error}</Text>
          <Button size="xs" onClick={load}>Retry</Button>
        </HStack>
      )}
      {d && d.status !== 'ok' && <Text fontSize="sm" color="ink.500">Not enough {d.weekday}s in the history yet for an hourly forecast.</Text>}
      {d && d.status === 'ok' && !d.hours.length && <Text fontSize="sm" color="ink.500">The library looks closed on {d.weekday}s.</Text>}
      {d && d.status === 'ok' && d.hours.length > 0 && (
        <>
          <Box h="220px">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.hours} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E8ECEB" />
                <XAxis dataKey="hour_label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} interval={0} angle={-35} textAnchor="end" height={44} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <ChartTooltip
                  formatter={(v, n, p) => [`~${v} inside (${p.payload.low}–${p.payload.high}) · ${p.payload.percent_of_capacity}% of seats`, p.payload.hour_label]}
                  labelFormatter={() => ''}
                />
                <Bar dataKey="expected_inside" fill="#1F6F64" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </Box>
          <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={3} mt={3}>
            {d.peak && (
              <Box bg="gold.50" borderRadius="10px" p={3}>
                <Text fontSize="xs" color="ink.500">Busiest</Text>
                <Text fontSize="sm" fontWeight={600}>
                  Around {d.peak.hour_label}: ~{fmt(d.peak.expected_inside)} people ({d.peak.percent_of_capacity}% of {fmt(d.capacity)} seats)
                </Text>
              </Box>
            )}
            {d.quietest?.length > 0 && (
              <Box bg="brand.50" borderRadius="10px" p={3}>
                <Text fontSize="xs" color="ink.500">Quietest daytime hours</Text>
                <Text fontSize="sm" fontWeight={600}>{d.quietest.map((h) => h.hour_label).join(', ')}</Text>
              </Box>
            )}
          </Grid>
        </>
      )}
    </Panel>
  )
}
Hourly.propTypes = { date: PropTypes.string.isRequired, today: PropTypes.string.isRequired }

function Forecast() {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const [selected, setSelected] = useState(null)
  const load = useCallback(() => {
    setState({ data: null, error: null, loading: true })
    forecastService
      .getDaily(14)
      .then((data) => {
        setState({ data, error: null, loading: false })
        setSelected((s) => s || data.today)
      })
      .catch((e) => setState({ data: null, error: e.message, loading: false }))
  }, [])
  useEffect(() => load(), [load])

  const d = state.data
  const chart = (d?.days || []).map((x) => ({ ...x, label: shortDay(x.date), range: x.low != null ? [x.low, x.high] : null }))
  const known = chart.filter((x) => x.expected_visitors != null && !x.likely_closed)
  const avg = known.length ? known.reduce((a, x) => a + x.expected_visitors, 0) / known.length : 0
  const acc = d?.accuracy

  return (
    <Stack spacing={5}>
      <Flex justify="space-between" align={{ base: 'start', md: 'center' }} direction={{ base: 'column', md: 'row' }} gap={2}>
        <Box>
          <Heading size="lg">Forecast</Heading>
          <Text color="ink.500" mt={1}>Expected visitors in the next two weeks, learned from the library’s own gate data.</Text>
        </Box>
        {acc?.typical_error_percent != null && (
          <Tooltip label={`Each of the last ${acc.days_tested} open days was forecast as if it were tomorrow and compared with what happened. ${acc.within_range_percent}% fell inside the likely range.`}>
            <Badge colorScheme="teal" px={2.5} py={1} borderRadius="full">
              Usually within ±{acc.typical_error_percent}% · checked on {acc.days_tested} recent days
            </Badge>
          </Tooltip>
        )}
      </Flex>

      {state.loading && <Skeleton h="320px" borderRadius="card" />}
      {state.error && (
        <Panel>
          <Text color="red.600" fontSize="sm" mb={3}>{state.error}</Text>
          <Button size="sm" onClick={load}>Try again</Button>
        </Panel>
      )}
      {d && d.status !== 'ok' && <NotEnoughHistory data={d} />}

      {d && d.status === 'ok' && (
        <>
          <Panel>
            <PanelHeader title="Visitors per day" subtitle="Line: expected different people · shaded: likely range · click a day for its hours" />
            <Box h="260px">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={chart}
                  margin={{ top: 4, right: 8, left: -12, bottom: 0 }}
                  onClick={(e) => e?.activePayload?.[0]?.payload?.date && setSelected(e.activePayload[0].payload.date)}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E8ECEB" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} interval={0} angle={-35} textAnchor="end" height={50} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <ChartTooltip
                    formatter={(v, n, p) => (n === 'range' ? [`${p.payload.low}–${p.payload.high}`, 'Likely range'] : [fmt(v), 'Expected visitors'])}
                  />
                  <Area dataKey="range" stroke="none" fill="#1F6F64" fillOpacity={0.15} isAnimationActive={false} />
                  <Line dataKey="expected_visitors" stroke="#1F6F64" strokeWidth={2.5} dot={{ r: 3 }} connectNulls={false} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </Box>
            <Wrap spacing={2} mt={3}>
              {chart.map((x) => {
                const busy = x.expected_visitors != null && avg && x.expected_visitors >= avg * 1.2
                return (
                  <WrapItem key={x.date}>
                    <Button
                      size="xs"
                      variant={selected === x.date ? 'solid' : 'outline'}
                      colorScheme={busy ? 'orange' : 'teal'}
                      onClick={() => setSelected(x.date)}
                      title={x.expected_visitors == null ? 'Not enough history for this weekday' : undefined}
                    >
                      {dayName(x.date, d.today)}
                      {x.likely_closed ? ' · closed?' : x.expected_visitors != null ? ` · ${fmt(x.expected_visitors)}` : ' · —'}
                    </Button>
                  </WrapItem>
                )
              })}
            </Wrap>
            <Text fontSize="xs" color="ink.500" mt={3}>
              Orange = noticeably busier than the fortnight’s average. Holidays, exams and term breaks aren’t known to the forecast, so check those days yourself.
            </Text>
          </Panel>
          {selected && <Hourly date={selected} today={d.today} />}
          <Text fontSize="xs" color="ink.500">
            How it works: each day is forecast from the same weekday over the last 8 weeks (recent weeks count more); the range is
            where most of those days fell. Based on {fmt(d.history_days)} days of gate data since {shortDay(d.history_from)}.
          </Text>
        </>
      )}
    </Stack>
  )
}

export default Forecast

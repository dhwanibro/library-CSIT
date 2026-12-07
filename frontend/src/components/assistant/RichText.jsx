// Tiny, safe markdown renderer for assistant answers: paragraphs, "- " lists, | tables |,
// **bold**, [label](https://…) links, and auto-linked URLs / emails. No dangerouslySetInnerHTML.
import PropTypes from 'prop-types'
import { Box, Link, ListItem, Table, Tbody, Td, Text, Th, Thead, Tr, UnorderedList } from '@chakra-ui/react'

const INLINE = /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*\*[^*]+\*\*|https?:\/\/[^\s)]+|[\w.+-]+@[\w-]+\.[\w.]+)/g

function Inline({ text }) {
  const parts = String(text).split(INLINE).filter((p) => p !== '')
  return parts.map((p, i) => {
    const md = p.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/)
    if (md) {
      return (
        <Link key={i} href={md[2]} isExternal color="brand.600" fontWeight={600}>
          {md[1]}
        </Link>
      )
    }
    if (p.startsWith('**') && p.endsWith('**')) return <b key={i}>{p.slice(2, -2)}</b>
    if (/^https?:\/\//.test(p)) {
      const clean = p.replace(/[.,;]+$/, '')
      const tail = p.slice(clean.length)
      return (
        <span key={i}>
          <Link href={clean} isExternal color="brand.600" fontWeight={600} wordBreak="break-all">
            {clean.replace(/^https?:\/\//, '').replace(/\/$/, '')}
          </Link>
          {tail}
        </span>
      )
    }
    if (/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(p)) {
      const clean = p.replace(/[.,;]+$/, '')
      return (
        <span key={i}>
          <Link href={`mailto:${clean}`} color="brand.600" fontWeight={600}>
            {clean}
          </Link>
          {p.slice(clean.length)}
        </span>
      )
    }
    return <span key={i}>{p}</span>
  })
}

function parseBlocks(src) {
  const lines = String(src || '').split('\n')
  const blocks = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i += 1
      continue
    }
    if (line.trim().startsWith('|')) {
      const rows = []
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(lines[i])
        i += 1
      }
      const cells = rows
        .filter((r) => !/^\|\s*-/.test(r.trim()))
        .map((r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
      blocks.push({ type: 'table', head: cells[0], rows: cells.slice(1) })
      continue
    }
    if (/^\s*-\s+/.test(line)) {
      const items = []
      while (i < lines.length && /^\s*-\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*-\s+/, ''))
        i += 1
      }
      blocks.push({ type: 'list', items })
      continue
    }
    blocks.push({ type: 'p', text: line })
    i += 1
  }
  return blocks
}

function RichText({ text }) {
  return (
    <Box fontSize="sm" lineHeight="1.6" sx={{ '& > * + *': { mt: 2 } }}>
      {parseBlocks(text).map((b, i) => {
        if (b.type === 'list')
          return (
            <UnorderedList key={i} spacing={1} pl={1}>
              {b.items.map((it, j) => (
                <ListItem key={j}>
                  <Inline text={it} />
                </ListItem>
              ))}
            </UnorderedList>
          )
        if (b.type === 'table')
          return (
            <Box key={i} overflowX="auto" border="1px solid" borderColor="ink.100" borderRadius="10px" bg="white">
              <Table size="sm" variant="simple">
                <Thead bg="ink.50">
                  <Tr>
                    {b.head.map((h, j) => (
                      <Th key={j} textTransform="none" fontSize="xs" color="ink.600" letterSpacing={0} py={2}>
                        {h}
                      </Th>
                    ))}
                  </Tr>
                </Thead>
                <Tbody>
                  {b.rows.map((r, j) => (
                    <Tr key={j}>
                      {r.map((c, k) => (
                        <Td key={k} fontSize="xs" py={2} borderColor="ink.100">
                          <Inline text={c} />
                        </Td>
                      ))}
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </Box>
          )
        return (
          <Text key={i}>
            <Inline text={b.text} />
          </Text>
        )
      })}
    </Box>
  )
}

RichText.propTypes = { text: PropTypes.string }
Inline.propTypes = { text: PropTypes.string }

export default RichText

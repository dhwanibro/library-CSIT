import {
  Squares2X2Icon,
  SignalIcon,
  ChartBarIcon,
  DocumentChartBarIcon,
  ChatBubbleLeftRightIcon,
  BookOpenIcon,
  UserPlusIcon,
  MagnifyingGlassIcon,
  PresentationChartLineIcon,
} from '@heroicons/react/24/outline'

export const ALL_ROLES = ['admin', 'user', 'Council', 'AdminLite']

export const NAV_SECTIONS = [
  {
    label: 'Library',
    items: [
      { name: 'Overview', href: '/', icon: Squares2X2Icon, description: 'Today at a glance' },
      { name: 'Live now', href: '/live', icon: SignalIcon, description: 'Who is in the library right now' },
      { name: 'Footfall analytics', href: '/footfall', icon: ChartBarIcon, description: 'Trends, filters and reports' },
      { name: 'Forecast', href: '/forecast', icon: PresentationChartLineIcon, description: 'Expected visitors in the coming days' },
      { name: 'Monthly report', href: '/reports', icon: DocumentChartBarIcon, description: 'Collection and usage, month by month' },
    ],
  },
  {
    label: 'Help',
    items: [
      { name: 'Library assistant', href: '/assistant', icon: ChatBubbleLeftRightIcon, description: 'Ask about rules, timings and live numbers' },
      { name: 'Resources & links', href: '/resources', icon: BookOpenIcon, description: 'OPAC, circulation and e-resources' },
    ],
  },
  {
    label: 'Admin',
    items: [
      { name: 'People lookup', href: '/people', icon: MagnifyingGlassIcon, roles: ['admin'], description: 'Find a student, faculty or staff member' },
      { name: 'Create account', href: '/create-account', icon: UserPlusIcon, roles: ['admin'], description: 'Add a dashboard user' },
    ],
  },
]

export function findNavItem(pathname) {
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      if (item.href === pathname || (item.href !== '/' && pathname.startsWith(`${item.href}/`))) return item
    }
  }
  return null
}

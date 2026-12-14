import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement>

export const MarkIcon = (p: P) => (
  <svg viewBox="0 0 24 24" fill="none" {...p}>
    <path d="M5 17V7.8c0-.4.2-.8.6-1L11.4 3c.4-.2.8-.2 1.2 0L18.4 6.8c.4.2.6.6.6 1V17" stroke="#041310" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M8 17v-5.2c0-.3.2-.6.4-.8L12 8.2l3.6 2.8c.3.2.4.5.4.8V17" stroke="#041310" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M4 17h16" stroke="#041310" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

export const IconOverview = (p: P) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...p}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
  </svg>
)

export const IconPeople = (p: P) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...p}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3.5 18.5c.8-3 2.9-4.5 5.5-4.5s4.7 1.5 5.5 4.5" strokeLinecap="round" />
    <circle cx="16.5" cy="8.5" r="2.4" />
    <path d="M15 14c2 .2 3.6 1.3 4.4 3.5" strokeLinecap="round" />
  </svg>
)

export const IconClock = (p: P) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...p}>
    <circle cx="12" cy="12" r="8.2" />
    <path d="M12 7.5V12l3 2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export const IconLeave = (p: P) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...p}>
    <rect x="4" y="5" width="16" height="15" rx="2.5" />
    <path d="M8 3.5v3M16 3.5v3M4 10h16" strokeLinecap="round" />
  </svg>
)

export const IconPay = (p: P) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...p}>
    <rect x="3.5" y="6" width="17" height="12" rx="2.5" />
    <circle cx="12" cy="12" r="2.2" />
    <path d="M7 9.2h1.2M15.8 14.8H17" strokeLinecap="round" />
  </svg>
)

export const IconSite = (p: P) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...p}>
    <path d="M12 20s6-5.2 6-10a6 6 0 10-12 0c0 4.8 6 10 6 10z" />
    <circle cx="12" cy="10" r="2.2" />
  </svg>
)

export const IconReport = (p: P) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...p}>
    <path d="M5 19V9M10 19V5M15 19v-7M20 19V8" strokeLinecap="round" />
  </svg>
)

export const IconPlus = (p: P) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...p}>
    <path d="M12 5v14M5 12h14" strokeLinecap="round" />
  </svg>
)

export const IconSpark = (p: P) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...p}>
    <path d="M12 3l1.4 6.1L19 12l-5.6 2.9L12 21l-1.4-6.1L5 12l5.6-2.9L12 3z" strokeLinejoin="round" />
  </svg>
)

export const IconHoliday = (p: P) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" {...p}>
    <path d="M12 3l2.2 4.5 5 .7-3.6 3.5.9 5.1L12 14.8 7.5 16.8l.9-5.1L4.8 8.2l5-.7L12 3z" strokeLinejoin="round" />
  </svg>
)

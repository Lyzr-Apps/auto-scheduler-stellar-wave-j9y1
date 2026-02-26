'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import {
  FiCalendar, FiClock, FiSend, FiRefreshCw, FiCopy,
  FiCheck, FiUser, FiMail, FiLink, FiGrid, FiChevronRight,
  FiMessageSquare, FiTrash2, FiGlobe, FiZap, FiSettings
} from 'react-icons/fi'
import { callAIAgent } from '@/lib/aiAgent'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'

// --- Constants ---
const AGENT_ID = '69a014d6d52d80a5e9a6f7e8'

// --- Types ---
interface AvailableSlot {
  date: string
  start_time: string
  end_time: string
  timezone: string
}

interface BookingConfirmation {
  event_id: string
  title: string
  date: string
  start_time: string
  end_time: string
  timezone: string
  attendee_email: string
  meeting_link: string
  status: string
}

interface ParsedResponse {
  message: string
  available_slots: AvailableSlot[]
  booking_confirmation: BookingConfirmation | null
  action_type: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  text: string
  slots?: AvailableSlot[]
  booking?: BookingConfirmation | null
  actionType?: string
  timestamp: string
}

interface BookingItem {
  event_id: string
  title: string
  date: string
  start_time: string
  end_time: string
  timezone: string
  attendee_email: string
  meeting_link: string
  status: string
}

interface DayAvailability {
  enabled: boolean
  start: string
  end: string
}

interface SettingsData {
  availability: Record<string, DayAvailability>
  bufferTime: number
  meetingDuration: number
  hostName: string
  hostBio: string
}

const DAYS_OF_WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const DAY_LABELS: Record<string, string> = {
  monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed',
  thursday: 'Thu', friday: 'Fri', saturday: 'Sat', sunday: 'Sun'
}

const defaultSettings: SettingsData = {
  availability: {
    monday: { enabled: true, start: '09:00', end: '17:00' },
    tuesday: { enabled: true, start: '09:00', end: '17:00' },
    wednesday: { enabled: true, start: '09:00', end: '17:00' },
    thursday: { enabled: true, start: '09:00', end: '17:00' },
    friday: { enabled: true, start: '09:00', end: '17:00' },
    saturday: { enabled: false, start: '09:00', end: '17:00' },
    sunday: { enabled: false, start: '09:00', end: '17:00' },
  },
  bufferTime: 15,
  meetingDuration: 30,
  hostName: 'Calendar Host',
  hostBio: 'Book a time to chat with me',
}

// --- Sample Data ---
const sampleBookings: BookingItem[] = [
  {
    event_id: 'evt_sample_001',
    title: 'Product Strategy Session',
    date: '2026-03-02',
    start_time: '10:00',
    end_time: '10:30',
    timezone: 'America/New_York',
    attendee_email: 'alex.rivera@company.com',
    meeting_link: 'https://meet.google.com/abc-defg-hij',
    status: 'confirmed',
  },
  {
    event_id: 'evt_sample_002',
    title: 'Design Review',
    date: '2026-03-02',
    start_time: '14:00',
    end_time: '14:30',
    timezone: 'America/New_York',
    attendee_email: 'jordan.lee@design.co',
    meeting_link: 'https://meet.google.com/klm-nopq-rst',
    status: 'confirmed',
  },
  {
    event_id: 'evt_sample_003',
    title: 'Investor Intro Call',
    date: '2026-03-03',
    start_time: '09:00',
    end_time: '09:30',
    timezone: 'America/New_York',
    attendee_email: 'sarah.chen@ventures.io',
    meeting_link: 'https://meet.google.com/uvw-xyz-123',
    status: 'confirmed',
  },
  {
    event_id: 'evt_sample_004',
    title: 'Engineering Sync',
    date: '2026-03-04',
    start_time: '11:00',
    end_time: '11:30',
    timezone: 'America/New_York',
    attendee_email: 'mike.patel@engineering.dev',
    meeting_link: 'https://meet.google.com/456-789-abc',
    status: 'confirmed',
  },
]

const sampleChatMessages: ChatMessage[] = [
  {
    id: 'sample_1',
    role: 'agent',
    text: 'Welcome! I can help you book a meeting. When would you like to meet? You can share your preferred date and time, or I can show you available slots.',
    actionType: 'greeting',
    timestamp: new Date().toISOString(),
  },
  {
    id: 'sample_2',
    role: 'user',
    text: 'I\'d like to schedule a call this Wednesday afternoon.',
    timestamp: new Date().toISOString(),
  },
  {
    id: 'sample_3',
    role: 'agent',
    text: 'Here are the available slots for Wednesday afternoon:',
    slots: [
      { date: '2026-03-04', start_time: '13:00', end_time: '13:30', timezone: 'America/New_York' },
      { date: '2026-03-04', start_time: '14:00', end_time: '14:30', timezone: 'America/New_York' },
      { date: '2026-03-04', start_time: '15:30', end_time: '16:00', timezone: 'America/New_York' },
    ],
    actionType: 'availability_check',
    timestamp: new Date().toISOString(),
  },
]

// --- Helpers ---
function parseAgentResponse(result: any): ParsedResponse {
  const agentData = result?.response?.result || {}

  let parsed = agentData
  if (typeof agentData === 'string') {
    try {
      parsed = JSON.parse(agentData)
    } catch {
      parsed = { message: agentData }
    }
  }

  if (!parsed.message && result?.raw_response) {
    try {
      const rawParsed = JSON.parse(result.raw_response)
      if (rawParsed.message) parsed = rawParsed
    } catch { /* ignore */ }
  }

  const message: string = parsed?.message || result?.response?.message || ''
  const slots: AvailableSlot[] = Array.isArray(parsed?.available_slots) ? parsed.available_slots : []
  const booking = parsed?.booking_confirmation || null
  const actionType: string = parsed?.action_type || 'general'

  const hasBooking = booking && booking.event_id && booking.event_id !== '' && booking.event_id !== 'sample string'

  return {
    message,
    available_slots: slots.filter((s: AvailableSlot) => s?.date && s.date !== 'sample string'),
    booking_confirmation: hasBooking ? booking : null,
    action_type: actionType,
  }
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm leading-relaxed">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

// --- Error Boundary ---
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- Sub-Components ---

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-4 py-3">
      <span className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '0ms' }} />
      <span className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '150ms' }} />
      <span className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '300ms' }} />
    </div>
  )
}

function SlotCard({ slot, onSelect }: { slot: AvailableSlot; onSelect: (slot: AvailableSlot) => void }) {
  return (
    <button
      onClick={() => onSelect(slot)}
      className="flex items-center gap-3 px-4 py-3 rounded-xl border border-border bg-white/60 backdrop-blur-sm hover:bg-accent hover:border-primary/30 transition-all duration-200 cursor-pointer group text-left w-full"
    >
      <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/5 text-primary group-hover:bg-primary/10 transition-colors">
        <FiClock className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground">{slot?.date ?? ''}</p>
        <p className="text-xs text-muted-foreground">{slot?.start_time ?? ''} - {slot?.end_time ?? ''}</p>
      </div>
      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        <FiGlobe className="w-3 h-3" />
        <span className="truncate max-w-[100px]">{slot?.timezone ?? ''}</span>
      </div>
      <FiChevronRight className="w-4 h-4 text-muted-foreground/50 group-hover:text-primary transition-colors" />
    </button>
  )
}

function ConfirmationCard({ booking }: { booking: BookingConfirmation }) {
  const [linkCopied, setLinkCopied] = useState(false)

  const copyLink = () => {
    if (booking?.meeting_link) {
      navigator.clipboard.writeText(booking.meeting_link).catch(() => {})
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 2000)
    }
  }

  return (
    <div className="rounded-xl border-2 border-green-200 bg-green-50/80 backdrop-blur-sm p-4 space-y-3">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center">
          <FiCheck className="w-4 h-4 text-green-600" />
        </div>
        <div>
          <p className="text-sm font-semibold text-green-800">Booking Confirmed</p>
          <p className="text-xs text-green-600">{booking?.status ?? 'confirmed'}</p>
        </div>
      </div>
      <Separator className="bg-green-200/50" />
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <p className="text-xs text-green-600 mb-0.5">Event</p>
          <p className="font-medium text-green-900">{booking?.title ?? 'Meeting'}</p>
        </div>
        <div>
          <p className="text-xs text-green-600 mb-0.5">Date</p>
          <p className="font-medium text-green-900">{booking?.date ?? ''}</p>
        </div>
        <div>
          <p className="text-xs text-green-600 mb-0.5">Time</p>
          <p className="font-medium text-green-900">{booking?.start_time ?? ''} - {booking?.end_time ?? ''}</p>
        </div>
        <div>
          <p className="text-xs text-green-600 mb-0.5">Timezone</p>
          <p className="font-medium text-green-900">{booking?.timezone ?? ''}</p>
        </div>
        {booking?.attendee_email ? (
          <div className="col-span-2">
            <p className="text-xs text-green-600 mb-0.5">Attendee</p>
            <p className="font-medium text-green-900">{booking.attendee_email}</p>
          </div>
        ) : null}
      </div>
      {booking?.meeting_link ? (
        <div className="flex items-center gap-2 bg-white/60 rounded-lg p-2">
          <FiLink className="w-4 h-4 text-green-600 flex-shrink-0" />
          <a
            href={booking.meeting_link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-green-700 hover:underline truncate flex-1"
          >
            {booking.meeting_link}
          </a>
          <button onClick={copyLink} className="text-green-600 hover:text-green-800 transition-colors">
            {linkCopied ? <FiCheck className="w-3.5 h-3.5" /> : <FiCopy className="w-3.5 h-3.5" />}
          </button>
        </div>
      ) : null}
      {booking?.event_id ? (
        <p className="text-xs text-green-500">Event ID: {booking.event_id}</p>
      ) : null}
    </div>
  )
}

function BookingCard({
  booking,
  onCancel,
  cancelling,
}: {
  booking: BookingItem
  onCancel: (booking: BookingItem) => void
  cancelling: boolean
}) {
  return (
    <Card className="backdrop-blur-md bg-white/75 border border-white/[0.18] shadow-md hover:shadow-lg transition-all duration-200">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <h3 className="font-semibold text-foreground text-sm truncate">{booking?.title ?? 'Untitled Event'}</h3>
              <Badge
                variant={booking?.status === 'cancelled' ? 'destructive' : 'secondary'}
                className="text-xs flex-shrink-0"
              >
                {booking?.status ?? 'unknown'}
              </Badge>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <FiCalendar className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{booking?.date ?? ''}</span>
                <span className="text-muted-foreground/40">|</span>
                <FiClock className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{booking?.start_time ?? ''} - {booking?.end_time ?? ''}</span>
              </div>
              {booking?.attendee_email ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <FiMail className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{booking.attendee_email}</span>
                </div>
              ) : null}
              {booking?.timezone ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <FiGlobe className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{booking.timezone}</span>
                </div>
              ) : null}
              {booking?.meeting_link ? (
                <div className="flex items-center gap-2 text-xs">
                  <FiLink className="w-3.5 h-3.5 flex-shrink-0 text-muted-foreground" />
                  <a
                    href={booking.meeting_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline truncate"
                  >
                    Join meeting
                  </a>
                </div>
              ) : null}
            </div>
          </div>
          {booking?.status !== 'cancelled' ? (
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive hover:bg-destructive/10 flex-shrink-0"
              onClick={() => onCancel(booking)}
              disabled={cancelling}
            >
              {cancelling ? (
                <FiRefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FiTrash2 className="w-3.5 h-3.5" />
              )}
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <Card className="backdrop-blur-md bg-white/75 border border-white/[0.18] shadow-md">
      <CardContent className="p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary/5 flex items-center justify-center text-primary">
          {icon}
        </div>
        <div>
          <p className="text-xs text-muted-foreground font-medium">{label}</p>
          <p className="text-lg font-bold text-foreground tracking-tight">{value}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function AgentStatusPanel({ activeAgentId }: { activeAgentId: string | null }) {
  return (
    <Card className="backdrop-blur-md bg-white/75 border border-white/[0.18] shadow-sm">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${activeAgentId ? 'bg-amber-400 animate-pulse' : 'bg-green-400'}`} />
            <span className="text-xs font-medium text-muted-foreground">Calendar Booking Agent</span>
          </div>
          <Badge variant="secondary" className="text-xs">
            {activeAgentId ? 'Processing' : 'Ready'}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground/60 mt-1.5">
          ID: {AGENT_ID.slice(0, 8)}... | Manages availability, bookings, and cancellations
        </p>
      </CardContent>
    </Card>
  )
}

// --- Sidebar Navigation ---
function SidebarNav({
  currentView,
  setCurrentView,
}: {
  currentView: string
  setCurrentView: (view: string) => void
}) {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: <FiGrid className="w-4 h-4" /> },
    { id: 'booking', label: 'Booking Page', icon: <FiMessageSquare className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <FiSettings className="w-4 h-4" /> },
  ]

  return (
    <div className="w-64 flex-shrink-0 h-screen border-r border-border bg-white/50 backdrop-blur-md flex flex-col">
      <div className="p-6">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center">
            <FiCalendar className="w-4.5 h-4.5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-base font-bold text-foreground tracking-tight">CalendarBooker</h1>
            <p className="text-xs text-muted-foreground">Smart Scheduling</p>
          </div>
        </div>
      </div>
      <Separator />
      <nav className="flex-1 p-3 space-y-1">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setCurrentView(item.id)}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${currentView === item.id ? 'bg-primary text-primary-foreground shadow-md' : 'text-muted-foreground hover:bg-accent hover:text-foreground'}`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>
      <div className="p-4">
        <AgentStatusPanel activeAgentId={null} />
      </div>
    </div>
  )
}

// --- Dashboard View ---
function DashboardView({
  bookings,
  setBookings,
  loading,
  setLoading,
  showSample,
  activeAgentId,
  setActiveAgentId,
}: {
  bookings: BookingItem[]
  setBookings: React.Dispatch<React.SetStateAction<BookingItem[]>>
  loading: boolean
  setLoading: React.Dispatch<React.SetStateAction<boolean>>
  showSample: boolean
  activeAgentId: string | null
  setActiveAgentId: React.Dispatch<React.SetStateAction<string | null>>
}) {
  const [statusMsg, setStatusMsg] = useState('')
  const [cancellingId, setCancellingId] = useState<string | null>(null)

  const displayBookings = showSample ? sampleBookings : bookings

  const handleRefresh = async () => {
    setLoading(true)
    setStatusMsg('')
    setActiveAgentId(AGENT_ID)
    try {
      const result = await callAIAgent(
        'List all my upcoming calendar events for the next 7 days. Show all events with their details.',
        AGENT_ID
      )
      setActiveAgentId(null)
      if (result.success) {
        const parsed = parseAgentResponse(result)
        if (parsed.message) setStatusMsg(parsed.message)
        // Try to extract bookings from the response
        if (parsed.booking_confirmation) {
          setBookings((prev) => {
            const exists = prev.some((b) => b.event_id === parsed.booking_confirmation?.event_id)
            if (!exists && parsed.booking_confirmation) return [...prev, parsed.booking_confirmation]
            return prev
          })
        }
        if (Array.isArray(parsed.available_slots) && parsed.available_slots.length > 0) {
          // Convert slots to booking items display
          const slotBookings: BookingItem[] = parsed.available_slots.map((slot, idx) => ({
            event_id: `evt_${Date.now()}_${idx}`,
            title: 'Calendar Event',
            date: slot.date,
            start_time: slot.start_time,
            end_time: slot.end_time,
            timezone: slot.timezone,
            attendee_email: '',
            meeting_link: '',
            status: 'confirmed',
          }))
          setBookings(slotBookings)
        }
      } else {
        setStatusMsg(result?.error || 'Failed to fetch events.')
      }
    } catch {
      setStatusMsg('Error connecting to agent.')
      setActiveAgentId(null)
    }
    setLoading(false)
  }

  const handleCancel = async (booking: BookingItem) => {
    setCancellingId(booking.event_id)
    setActiveAgentId(AGENT_ID)
    try {
      const result = await callAIAgent(
        `Cancel the event with ID ${booking.event_id} titled "${booking.title}" on ${booking.date}`,
        AGENT_ID
      )
      setActiveAgentId(null)
      if (result.success) {
        const parsed = parseAgentResponse(result)
        setStatusMsg(parsed.message || 'Event cancelled.')
        setBookings((prev) =>
          prev.map((b) =>
            b.event_id === booking.event_id ? { ...b, status: 'cancelled' } : b
          )
        )
      } else {
        setStatusMsg(result?.error || 'Failed to cancel event.')
      }
    } catch {
      setStatusMsg('Error cancelling event.')
      setActiveAgentId(null)
    }
    setCancellingId(null)
  }

  const todayStr = new Date().toISOString().split('T')[0]
  const todayMeetings = displayBookings.filter((b) => b?.date === todayStr && b?.status !== 'cancelled')
  const confirmedBookings = displayBookings.filter((b) => b?.status !== 'cancelled')

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-foreground tracking-tight">Dashboard</h2>
            <p className="text-sm text-muted-foreground mt-0.5">Manage your upcoming bookings</p>
          </div>
          <Button
            onClick={handleRefresh}
            disabled={loading}
            variant="outline"
            className="gap-2"
          >
            <FiRefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatCard
            icon={<FiCalendar className="w-5 h-5" />}
            label="Today's Meetings"
            value={todayMeetings.length}
          />
          <StatCard
            icon={<FiClock className="w-5 h-5" />}
            label="This Week"
            value={confirmedBookings.length}
          />
          <StatCard
            icon={<FiZap className="w-5 h-5" />}
            label="Status"
            value={activeAgentId ? 'Syncing' : 'In Sync'}
          />
        </div>

        {/* Status Message */}
        {statusMsg ? (
          <Card className="backdrop-blur-md bg-white/75 border border-white/[0.18] shadow-sm">
            <CardContent className="p-4">
              <div className="text-sm text-muted-foreground">{renderMarkdown(statusMsg)}</div>
            </CardContent>
          </Card>
        ) : null}

        {/* Bookings List */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Upcoming Bookings ({confirmedBookings.length})
          </h3>
          {loading && displayBookings.length === 0 ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-28 w-full rounded-xl" />
              ))}
            </div>
          ) : displayBookings.length === 0 ? (
            <Card className="backdrop-blur-md bg-white/75 border border-white/[0.18] shadow-md">
              <CardContent className="p-10 text-center">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-muted/50 flex items-center justify-center mb-4">
                  <FiCalendar className="w-6 h-6 text-muted-foreground/50" />
                </div>
                <h3 className="text-base font-semibold text-foreground mb-1.5">No upcoming bookings</h3>
                <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                  Share your booking link to get started, or click Refresh to sync with your calendar.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {displayBookings.map((booking) => (
                <BookingCard
                  key={booking?.event_id ?? generateId()}
                  booking={booking}
                  onCancel={handleCancel}
                  cancelling={cancellingId === booking?.event_id}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// --- Booking Page (Chat) ---
function BookingPageView({
  settings,
  showSample,
}: {
  settings: SettingsData
  showSample: boolean
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [sessionId, setSessionId] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const [userTimezone, setUserTimezone] = useState('')

  useEffect(() => {
    setSessionId(Date.now().toString(36) + Math.random().toString(36).slice(2, 8))
    try {
      setUserTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone)
    } catch {
      setUserTimezone('UTC')
    }
  }, [])

  useEffect(() => {
    if (showSample) {
      setMessages(sampleChatMessages)
    } else {
      setMessages([
        {
          id: 'welcome',
          role: 'agent',
          text: `Hi there! I'm your scheduling assistant. I can help you find available times and book a meeting with ${settings?.hostName ?? 'Calendar Host'}. When would you like to meet?`,
          actionType: 'greeting',
          timestamp: new Date().toISOString(),
        },
      ])
    }
  }, [showSample, settings?.hostName])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, isTyping])

  const buildSettingsContext = useCallback(() => {
    const enabledDays = DAYS_OF_WEEK
      .filter((d) => settings?.availability?.[d]?.enabled)
      .map((d) => `${DAY_LABELS[d]} ${settings?.availability?.[d]?.start}-${settings?.availability?.[d]?.end}`)
      .join(', ')
    return `[HOST SETTINGS: Availability: ${enabledDays}. Buffer: ${settings?.bufferTime ?? 15}min. Duration: ${settings?.meetingDuration ?? 30}min. Host timezone: ${userTimezone}]`
  }, [settings, userTimezone])

  const handleSend = async (messageOverride?: string) => {
    const userMessage = messageOverride || input.trim()
    if (!userMessage) return

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      text: userMessage,
      timestamp: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setIsTyping(true)

    try {
      const fullMessage = `${buildSettingsContext()}\n\nUser message: ${userMessage}`
      const result = await callAIAgent(fullMessage, AGENT_ID, { session_id: sessionId })

      if (result.success) {
        const parsed = parseAgentResponse(result)
        const agentMsg: ChatMessage = {
          id: generateId(),
          role: 'agent',
          text: parsed.message,
          slots: parsed.available_slots.length > 0 ? parsed.available_slots : undefined,
          booking: parsed.booking_confirmation,
          actionType: parsed.action_type,
          timestamp: new Date().toISOString(),
        }
        setMessages((prev) => [...prev, agentMsg])
      } else {
        const errMsg: ChatMessage = {
          id: generateId(),
          role: 'agent',
          text: result?.error || 'Sorry, I encountered an error. Please try again.',
          timestamp: new Date().toISOString(),
        }
        setMessages((prev) => [...prev, errMsg])
      }
    } catch {
      const errMsg: ChatMessage = {
        id: generateId(),
        role: 'agent',
        text: 'Sorry, something went wrong. Please try again.',
        timestamp: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, errMsg])
    }
    setIsTyping(false)
  }

  const handleSlotSelect = (slot: AvailableSlot) => {
    handleSend(`I'd like to book the slot on ${slot.date} at ${slot.start_time} to ${slot.end_time}`)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div className="flex-1 flex items-center justify-center p-4 md:p-6" style={{ background: 'linear-gradient(135deg, hsl(210 20% 97%) 0%, hsl(220 25% 95%) 35%, hsl(200 20% 96%) 70%, hsl(230 15% 97%) 100%)' }}>
      <div className="w-full max-w-[720px] flex flex-col h-[calc(100vh-48px)] md:h-[calc(100vh-48px)]">
        {/* Host Profile Card */}
        <Card className="backdrop-blur-md bg-white/80 border border-white/[0.18] shadow-lg mb-4 flex-shrink-0">
          <CardContent className="p-5">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-primary flex items-center justify-center text-primary-foreground font-bold text-lg flex-shrink-0">
                {(settings?.hostName ?? 'CH').slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-bold text-foreground tracking-tight">{settings?.hostName ?? 'Calendar Host'}</h2>
                <p className="text-sm text-muted-foreground">{settings?.meetingDuration ?? 30}-min Introduction Call</p>
              </div>
              <Badge variant="secondary" className="text-xs flex-shrink-0">
                <FiClock className="w-3 h-3 mr-1" />
                {settings?.meetingDuration ?? 30} min
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Chat Area */}
        <Card className="backdrop-blur-md bg-white/80 border border-white/[0.18] shadow-lg flex-1 flex flex-col min-h-0 overflow-hidden">
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`flex gap-2.5 max-w-[85%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                  {/* Avatar */}
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-semibold ${msg.role === 'user' ? 'bg-primary/10 text-primary' : 'bg-primary text-primary-foreground'}`}>
                    {msg.role === 'user' ? <FiUser className="w-3.5 h-3.5" /> : <FiCalendar className="w-3.5 h-3.5" />}
                  </div>
                  {/* Message Content */}
                  <div className="space-y-2">
                    <div className={`px-4 py-2.5 rounded-2xl text-sm ${msg.role === 'user' ? 'bg-primary text-primary-foreground rounded-tr-md' : 'bg-muted/60 text-foreground rounded-tl-md'}`}>
                      {msg.text ? renderMarkdown(msg.text) : null}
                    </div>
                    {/* Slot Cards */}
                    {Array.isArray(msg?.slots) && msg.slots.length > 0 ? (
                      <div className="space-y-2 pl-1">
                        <p className="text-xs text-muted-foreground font-medium">Available slots — tap to book:</p>
                        {msg.slots.map((slot, idx) => (
                          <SlotCard key={`${slot?.date}-${slot?.start_time}-${idx}`} slot={slot} onSelect={handleSlotSelect} />
                        ))}
                      </div>
                    ) : null}
                    {/* Booking Confirmation */}
                    {msg?.booking ? (
                      <ConfirmationCard booking={msg.booking} />
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
            {isTyping ? (
              <div className="flex justify-start">
                <div className="flex gap-2.5 max-w-[85%]">
                  <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center flex-shrink-0">
                    <FiCalendar className="w-3.5 h-3.5" />
                  </div>
                  <div className="bg-muted/60 rounded-2xl rounded-tl-md">
                    <TypingIndicator />
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* Input Bar */}
          <div className="border-t border-border p-3 flex-shrink-0">
            <div className="flex items-center gap-2">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type your preferred time or ask for availability..."
                className="flex-1 bg-muted/30 border-0 focus-visible:ring-1"
                disabled={isTyping}
              />
              <Button
                onClick={() => handleSend()}
                disabled={!input.trim() || isTyping}
                size="sm"
                className="px-3"
              >
                <FiSend className="w-4 h-4" />
              </Button>
            </div>
            {/* Timezone Badge */}
            <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground/60">
              <FiGlobe className="w-3 h-3" />
              <span>Detected timezone: {userTimezone || 'Detecting...'}</span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}

// --- Settings View ---
function SettingsView({ settings, setSettings }: { settings: SettingsData; setSettings: React.Dispatch<React.SetStateAction<SettingsData>> }) {
  const [saved, setSaved] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)

  const handleSave = () => {
    try {
      localStorage.setItem('calendarBookerSettings', JSON.stringify(settings))
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch { /* ignore */ }
  }

  const handleDayToggle = (day: string) => {
    setSettings((prev) => ({
      ...prev,
      availability: {
        ...prev.availability,
        [day]: { ...prev.availability[day], enabled: !prev.availability[day]?.enabled },
      },
    }))
  }

  const handleTimeChange = (day: string, field: 'start' | 'end', value: string) => {
    setSettings((prev) => ({
      ...prev,
      availability: {
        ...prev.availability,
        [day]: { ...prev.availability[day], [field]: value },
      },
    }))
  }

  const copyBookingLink = () => {
    const url = typeof window !== 'undefined' ? window.location.origin : ''
    navigator.clipboard.writeText(`${url}?view=booking`).catch(() => {})
    setLinkCopied(true)
    setTimeout(() => setLinkCopied(false), 2000)
  }

  const timeOptions = Array.from({ length: 24 }, (_, i) => {
    const h = String(i).padStart(2, '0')
    return [`${h}:00`, `${h}:30`]
  }).flat()

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-[640px] mx-auto p-6 space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-foreground tracking-tight">Settings</h2>
          <p className="text-sm text-muted-foreground mt-0.5">Configure your availability and booking preferences</p>
        </div>

        {/* Host Profile */}
        <Card className="backdrop-blur-md bg-white/75 border border-white/[0.18] shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <FiUser className="w-4 h-4" />
              Host Profile
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Display Name</label>
              <Input
                value={settings?.hostName ?? ''}
                onChange={(e) => setSettings((prev) => ({ ...prev, hostName: e.target.value }))}
                placeholder="Your name"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Bio</label>
              <Textarea
                value={settings?.hostBio ?? ''}
                onChange={(e) => setSettings((prev) => ({ ...prev, hostBio: e.target.value }))}
                placeholder="Short description"
                rows={2}
              />
            </div>
          </CardContent>
        </Card>

        {/* Availability Windows */}
        <Card className="backdrop-blur-md bg-white/75 border border-white/[0.18] shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <FiClock className="w-4 h-4" />
              Availability Windows
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {DAYS_OF_WEEK.map((day) => {
              const dayConfig = settings?.availability?.[day]
              const isEnabled = dayConfig?.enabled ?? false
              return (
                <div key={day} className="flex items-center gap-3">
                  <div className="flex items-center gap-2 w-20 flex-shrink-0">
                    <Switch
                      checked={isEnabled}
                      onCheckedChange={() => handleDayToggle(day)}
                    />
                    <span className={`text-sm font-medium ${isEnabled ? 'text-foreground' : 'text-muted-foreground/50'}`}>
                      {DAY_LABELS[day]}
                    </span>
                  </div>
                  {isEnabled ? (
                    <div className="flex items-center gap-2 flex-1">
                      <Select
                        value={dayConfig?.start ?? '09:00'}
                        onValueChange={(val) => handleTimeChange(day, 'start', val)}
                      >
                        <SelectTrigger className="w-[110px] h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {timeOptions.map((t) => (
                            <SelectItem key={`${day}-start-${t}`} value={t} className="text-xs">{t}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <span className="text-xs text-muted-foreground">to</span>
                      <Select
                        value={dayConfig?.end ?? '17:00'}
                        onValueChange={(val) => handleTimeChange(day, 'end', val)}
                      >
                        <SelectTrigger className="w-[110px] h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {timeOptions.map((t) => (
                            <SelectItem key={`${day}-end-${t}`} value={t} className="text-xs">{t}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground/40 italic">Unavailable</span>
                  )}
                </div>
              )
            })}
          </CardContent>
        </Card>

        {/* Meeting Settings */}
        <Card className="backdrop-blur-md bg-white/75 border border-white/[0.18] shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <FiCalendar className="w-4 h-4" />
              Meeting Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Meeting Duration</label>
              <Select
                value={String(settings?.meetingDuration ?? 30)}
                onValueChange={(val) => setSettings((prev) => ({ ...prev, meetingDuration: parseInt(val) }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="15">15 minutes</SelectItem>
                  <SelectItem value="30">30 minutes</SelectItem>
                  <SelectItem value="45">45 minutes</SelectItem>
                  <SelectItem value="60">60 minutes</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Buffer Time Between Meetings</label>
              <Select
                value={String(settings?.bufferTime ?? 15)}
                onValueChange={(val) => setSettings((prev) => ({ ...prev, bufferTime: parseInt(val) }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">No buffer</SelectItem>
                  <SelectItem value="5">5 minutes</SelectItem>
                  <SelectItem value="10">10 minutes</SelectItem>
                  <SelectItem value="15">15 minutes</SelectItem>
                  <SelectItem value="30">30 minutes</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Calendar Connection */}
        <Card className="backdrop-blur-md bg-white/75 border border-white/[0.18] shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <FiLink className="w-4 h-4" />
              Integrations
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-green-50 flex items-center justify-center">
                  <FiCalendar className="w-4 h-4 text-green-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Google Calendar</p>
                  <p className="text-xs text-muted-foreground">Syncing events and availability</p>
                </div>
              </div>
              <Badge className="bg-green-100 text-green-700 hover:bg-green-100">
                <FiCheck className="w-3 h-3 mr-1" />
                Connected
              </Badge>
            </div>
            <Separator />
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Booking Link</label>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={typeof window !== 'undefined' ? `${window.location.origin}?view=booking` : 'Loading...'}
                  className="flex-1 bg-muted/30 text-xs"
                />
                <Button variant="outline" size="sm" onClick={copyBookingLink} className="gap-1.5 flex-shrink-0">
                  {linkCopied ? <FiCheck className="w-3.5 h-3.5" /> : <FiCopy className="w-3.5 h-3.5" />}
                  {linkCopied ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Save */}
        <div className="flex items-center gap-3">
          <Button onClick={handleSave} className="gap-2">
            <FiCheck className="w-4 h-4" />
            Save Settings
          </Button>
          {saved ? (
            <span className="text-sm text-green-600 font-medium">Settings saved successfully!</span>
          ) : null}
        </div>

        {/* Agent Info */}
        <AgentStatusPanel activeAgentId={null} />
      </div>
    </div>
  )
}

// --- Main Page ---
export default function Page() {
  const [currentView, setCurrentView] = useState('dashboard')
  const [showSample, setShowSample] = useState(false)
  const [bookings, setBookings] = useState<BookingItem[]>([])
  const [loading, setLoading] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [settings, setSettings] = useState<SettingsData>(defaultSettings)

  // Load settings from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('calendarBookerSettings')
      if (stored) {
        const parsed = JSON.parse(stored)
        setSettings((prev) => ({ ...prev, ...parsed }))
      }
    } catch { /* ignore */ }
  }, [])

  // Check URL for view param
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      const viewParam = params.get('view')
      if (viewParam === 'booking' || viewParam === 'dashboard' || viewParam === 'settings') {
        setCurrentView(viewParam)
      }
    }
  }, [])

  const isBookingView = currentView === 'booking'

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground" style={{ background: isBookingView ? undefined : 'linear-gradient(135deg, hsl(210 20% 97%) 0%, hsl(220 25% 95%) 35%, hsl(200 20% 96%) 70%, hsl(230 15% 97%) 100%)' }}>
        {isBookingView ? (
          /* Booking Page — Full width, no sidebar */
          <div className="flex flex-col min-h-screen">
            {/* Top bar for booking page */}
            <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-white/60 backdrop-blur-md flex-shrink-0">
              <button
                onClick={() => setCurrentView('dashboard')}
                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                <FiGrid className="w-4 h-4" />
                <span>Back to Dashboard</span>
              </button>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                  <span>Sample Data</span>
                  <Switch checked={showSample} onCheckedChange={setShowSample} />
                </label>
              </div>
            </div>
            <BookingPageView settings={settings} showSample={showSample} />
          </div>
        ) : (
          /* Dashboard & Settings — With sidebar */
          <div className="flex min-h-screen">
            <SidebarNav currentView={currentView} setCurrentView={setCurrentView} />
            <div className="flex-1 flex flex-col min-h-screen min-w-0">
              {/* Top bar */}
              <div className="flex items-center justify-end px-6 py-3 border-b border-border bg-white/40 backdrop-blur-sm flex-shrink-0">
                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                  <span>Sample Data</span>
                  <Switch checked={showSample} onCheckedChange={setShowSample} />
                </label>
              </div>
              {currentView === 'dashboard' ? (
                <DashboardView
                  bookings={bookings}
                  setBookings={setBookings}
                  loading={loading}
                  setLoading={setLoading}
                  showSample={showSample}
                  activeAgentId={activeAgentId}
                  setActiveAgentId={setActiveAgentId}
                />
              ) : currentView === 'settings' ? (
                <SettingsView settings={settings} setSettings={setSettings} />
              ) : null}
            </div>
          </div>
        )}
      </div>
    </ErrorBoundary>
  )
}

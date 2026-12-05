import { useCallback, useEffect, useMemo, useState } from "react"
import { format } from "date-fns"
import { Loader2, UserCheck, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import ApiService from "@/services/ApiService"

interface ProxyPeriod {
  id: number
  class_name: string | null
  period_order: number
  start_time: string | null
  end_time: string | null
  batch_name: string | null
  subjects_division_masters_id: number | null
  subject_name: string | null
  /** the subjects of this class: the proxy may teach another one than the period's own */
  subjects?: { id: number; subject_id: number; name: string; code: string | null }[]
  staff_id: number | null
  staff_name: string | null
  teacher_staff_id: number | null
  /** its own teacher is on this duty during the period */
  own_teacher_duty: string | null
  proxy: {
    id: number
    proxy_staff_id: number
    proxy_name: string | null
    reason: string | null
    subjects_division_masters_id: number | null
    subject_name: string | null
  } | null
}

interface Duty {
  id: number
  staff_id: number
  staff_name: string | null
  start_time: string
  end_time: string
  duty_type: string
  notes: string | null
}

const DUTY_TYPES = ["Supervision", "Exam duty", "Invigilation", "Other duty"]

interface Teacher {
  id: number
  name: string
  designation: string | null
  /** subjects (subjects_division_masters ids) this teacher is assigned in the classes of that day */
  subject_ids?: number[]
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  academicSessionId: number
}

/** Same rule as the server: periods overlap in time, or (without times) share their order. */
const overlaps = (a: ProxyPeriod, b: ProxyPeriod) =>
  a.start_time && a.end_time && b.start_time && b.end_time
    ? a.start_time < b.end_time && b.start_time < a.end_time
    : a.period_order === b.period_order

const errorText = (err: any) => err?.response?.data?.message || err?.data?.message || err?.message || "Please try again."

/**
 * Proxy teachers: when a teacher is absent, each of their periods on that date can be given to a teacher who
 * is free at that time. The weekly timetable does not change.
 */
export default function TimetableProxyDialog({ open, onOpenChange, academicSessionId }: Props) {
  const { toast } = useToast()
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"))
  const [absentId, setAbsentId] = useState<string>("")
  const [periods, setPeriods] = useState<ProxyPeriod[]>([])
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [loading, setLoading] = useState(false)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [choice, setChoice] = useState<Record<number, string>>({})
  // subject the proxy will teach, per period (default: the period's own subject)
  const [subjectChoice, setSubjectChoice] = useState<Record<number, string>>({})
  const [reason, setReason] = useState("")
  const [duties, setDuties] = useState<Duty[]>([])
  const [dutyForm, setDutyForm] = useState({ staff_id: "", start_time: "09:00", end_time: "11:00", duty_type: "Supervision" })
  const [savingDuty, setSavingDuty] = useState(false)

  const load = useCallback(async () => {
    if (!date) return
    setLoading(true)
    try {
      const res = await ApiService.get("timetable/proxies", { params: { date, academic_session_id: academicSessionId } })
      setPeriods(res.data?.periods || [])
      setTeachers(res.data?.teachers || [])
      setDuties(res.data?.duties || [])
    } catch (err) {
      setPeriods([])
      toast({ variant: "destructive", title: "Could not load the timetable", description: errorText(err) })
    } finally {
      setLoading(false)
    }
  }, [date, academicSessionId, toast])

  useEffect(() => {
    if (open) load()
  }, [open, load])

  useEffect(() => {
    setChoice({})
    setSubjectChoice({})
  }, [date, absentId])

  // teachers who have their own periods that day
  const absentOptions = useMemo(() => {
    const ids = new Map<number, string>()
    for (const p of periods) if (p.staff_id) ids.set(p.staff_id, p.staff_name || `Teacher ${p.staff_id}`)
    return [...ids].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))
  }, [periods])

  const absentPeriods = periods.filter((p) => String(p.staff_id) === absentId)
  const dayProxies = periods.filter((p) => p.proxy)
  const nameOf = (id: number | null) => teachers.find((t) => t.id === id)?.name || ""

  /** Teachers free during this period: no period of their own, and no other proxy, at that time. */
  const onDutyDuring = (staffId: number, period: ProxyPeriod) =>
    duties.find(
      (d) =>
        d.staff_id === staffId &&
        !!period.start_time &&
        !!period.end_time &&
        d.start_time < period.end_time &&
        period.start_time < d.end_time
    )
  const freeFor = (period: ProxyPeriod) =>
    teachers.filter(
      (t) =>
        t.id !== period.staff_id &&
        !onDutyDuring(t.id, period) &&
        !periods.some((p) => p.id !== period.id && p.teacher_staff_id === t.id && overlaps(p, period))
    )
  const dutyOf = (staffId: number) => duties.filter((d) => d.staff_id === staffId)

  const addDuty = async () => {
    if (!dutyForm.staff_id) return
    setSavingDuty(true)
    try {
      const res = await ApiService.post("timetable/duties", { date, ...dutyForm, staff_id: Number(dutyForm.staff_id) })
      toast({ title: "Duty recorded", description: res.data?.message })
      // their periods in that time are shown next, to give them to proxies
      setAbsentId(dutyForm.staff_id)
      await load()
    } catch (err) {
      toast({ variant: "destructive", title: "Duty not recorded", description: errorText(err) })
    } finally {
      setSavingDuty(false)
    }
  }

  const removeDuty = async (duty: Duty) => {
    setSavingDuty(true)
    try {
      await ApiService.delete(`timetable/duties/${duty.id}`)
      toast({ title: "Duty removed" })
      await load()
    } catch (err) {
      toast({ variant: "destructive", title: "Could not remove the duty", description: errorText(err) })
    } finally {
      setSavingDuty(false)
    }
  }

  /** The proxy teacher of the period: already assigned, or the one being chosen. */
  const proxyTeacherOf = (p: ProxyPeriod) => teachers.find((t) => t.id === (p.proxy ? p.proxy.proxy_staff_id : Number(choice[p.id])))

  /**
   * Subjects the proxy can teach in this period: the subjects that teacher is assigned in this class first,
   * then the period's own subject (when the proxy has no subject in this class, they teach that one).
   */
  const subjectOptions = (p: ProxyPeriod) => {
    const all = p.subjects || []
    const teacherIds = proxyTeacherOf(p)?.subject_ids || []
    const own = all.find((s) => s.id === p.subjects_division_masters_id)
    // lecture subjects before non-lecture ones, so the teacher's main subject is the one preselected
    const nonLecture = (name: string) => /non[\s-]*lecture/i.test(name)
    const options = all
      .filter((s) => teacherIds.includes(s.id) && s.id !== own?.id)
      .sort((a, b) => Number(nonLecture(a.name)) - Number(nonLecture(b.name)) || a.name.localeCompare(b.name))
    // a subject chosen earlier stays listed
    const saved = all.find((s) => s.id === p.proxy?.subjects_division_masters_id)
    if (saved && saved.id !== own?.id && !options.includes(saved)) options.push(saved)
    return own ? [...options, own] : options
  }

  /** Chosen subject: picked here, else the one saved, else the proxy's own subject in this class, else the period's. */
  const subjectOf = (p: ProxyPeriod) => {
    if (subjectChoice[p.id]) return subjectChoice[p.id]
    if (p.proxy?.subjects_division_masters_id) return String(p.proxy.subjects_division_masters_id)
    const first = subjectOptions(p)[0]
    return String(first?.id || p.subjects_division_masters_id || "")
  }

  const assign = async (period: ProxyPeriod, proxyStaffId = Number(choice[period.id]), subjectId = subjectOf(period)) => {
    if (!proxyStaffId) return
    setSavingId(period.id)
    try {
      const res = await ApiService.post("timetable/proxies", {
        date,
        periods_config_id: period.id,
        proxy_staff_id: proxyStaffId,
        subjects_division_masters_id: Number(subjectId) || undefined,
        reason: reason.trim() || undefined,
      })
      toast({ title: period.proxy ? "Proxy updated" : "Proxy assigned", description: res.data?.message })
      await load()
    } catch (err) {
      toast({ variant: "destructive", title: "Proxy not assigned", description: errorText(err) })
      await load()
    } finally {
      setSavingId(null)
    }
  }

  const remove = async (period: ProxyPeriod) => {
    if (!period.proxy) return
    setSavingId(period.id)
    try {
      await ApiService.delete(`timetable/proxies/${period.proxy.id}`)
      toast({ title: "Proxy removed", description: "The period is back with its own teacher." })
      await load()
    } catch (err) {
      toast({ variant: "destructive", title: "Could not remove the proxy", description: errorText(err) })
    } finally {
      setSavingId(null)
    }
  }

  const periodLabel = (p: ProxyPeriod) =>
    `Period ${p.period_order}${p.start_time ? ` · ${p.start_time}–${p.end_time}` : ""}`

  const sunday = date && new Date(`${date}T00:00:00`).getDay() === 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100vw-2rem)] flex-col sm:max-w-3xl">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-primary" /> Proxy teachers
          </DialogTitle>
          <DialogDescription>
            When a teacher is absent or on a duty such as supervision, give their periods on that date to a teacher who is
            free then, and choose the subject the proxy teaches (the period's own, or another subject of that class). The
            proxy sees the period on their dashboard and logs it for that subject. The weekly timetable does not change.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs">Date</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Teacher to replace</Label>
              <Select value={absentId} onValueChange={setAbsentId} disabled={loading || absentOptions.length === 0}>
                <SelectTrigger>
                  <SelectValue placeholder={absentOptions.length ? "Choose a teacher" : "No periods that day"} />
                </SelectTrigger>
                <SelectContent>
                  {absentOptions.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.name}
                      {dutyOf(t.id).length > 0 && (
                        <span className="ml-1 text-xs text-amber-700">
                          ({dutyOf(t.id).map((d) => `${d.duty_type} ${d.start_time}–${d.end_time}`).join(", ")})
                        </span>
                      )}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Reason (optional)</Label>
              <Input value={reason} maxLength={255} placeholder="e.g. On leave, Supervision" onChange={(e) => setReason(e.target.value)} />
            </div>
          </div>

          {!sunday && (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/40 p-3">
              <p className="text-sm font-semibold">Supervision and other duties on this date</p>
              <p className="text-xs text-gray-600">
                A teacher on duty is never offered as a proxy during it. Their own periods in that time are listed below to
                give to free teachers.
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_110px_100px_100px_auto]">
                <Select value={dutyForm.staff_id} onValueChange={(v) => setDutyForm((f) => ({ ...f, staff_id: v }))}>
                  <SelectTrigger className="col-span-2 sm:col-span-1">
                    <SelectValue placeholder="Teacher" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {teachers.map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={dutyForm.duty_type} onValueChange={(v) => setDutyForm((f) => ({ ...f, duty_type: v }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DUTY_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input type="time" aria-label="From" value={dutyForm.start_time} onChange={(e) => setDutyForm((f) => ({ ...f, start_time: e.target.value }))} />
                <Input type="time" aria-label="To" value={dutyForm.end_time} onChange={(e) => setDutyForm((f) => ({ ...f, end_time: e.target.value }))} />
                <Button
                  size="sm"
                  className="h-9"
                  disabled={savingDuty || !dutyForm.staff_id || !dutyForm.start_time || !dutyForm.end_time}
                  onClick={addDuty}
                >
                  {savingDuty ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add duty"}
                </Button>
              </div>
              {duties.map((d) => (
                <div key={d.id} className="flex items-center gap-2 rounded-md bg-white px-3 py-1.5 text-xs">
                  <button type="button" className="min-w-0 flex-1 text-left hover:underline" onClick={() => setAbsentId(String(d.staff_id))}>
                    <strong>{d.staff_name}</strong>: {d.duty_type} {d.start_time}–{d.end_time}
                  </button>
                  <Button size="sm" variant="ghost" className="h-7" disabled={savingDuty} onClick={() => removeDuty(d)} title="Remove duty">
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : sunday ? (
            <p className="rounded-md border p-4 text-sm text-gray-500">There are no periods on Sundays.</p>
          ) : absentId ? (
            <div className="space-y-2">
              <p className="text-sm font-semibold">Periods of {nameOf(Number(absentId)) || absentOptions.find((t) => String(t.id) === absentId)?.name}</p>
              {absentPeriods.length === 0 && <p className="text-sm text-gray-500">No periods on this date.</p>}
              {absentPeriods.map((p) => {
                const free = freeFor(p)
                return (
                  <div key={p.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">
                        {p.subject_name || "Period"} · {p.class_name}
                        {p.batch_name ? ` · ${p.batch_name}` : ""}
                      </p>
                      <p className="text-xs text-gray-500">
                        {periodLabel(p)}
                        {p.own_teacher_duty && <span className="ml-2 font-medium text-amber-700">During {p.own_teacher_duty}</span>}
                      </p>
                    </div>
                    {p.proxy ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className="bg-emerald-100 text-emerald-700">Proxy: {p.proxy.proxy_name || nameOf(p.proxy.proxy_staff_id)}</Badge>
                        {proxyTeacherOf(p) && subjectOptions(p).length > 0 && (
                          <Select
                            value={subjectOf(p)}
                            disabled={savingId === p.id}
                            onValueChange={(v) => {
                              setSubjectChoice((c) => ({ ...c, [p.id]: v }))
                              // an assigned proxy changes subject at once
                              if (p.proxy) assign(p, p.proxy.proxy_staff_id, v)
                            }}
                          >
                            <SelectTrigger className="w-full sm:w-48" title="Subject the proxy will teach">
                              <SelectValue placeholder="Subject" />
                            </SelectTrigger>
                            <SelectContent className="max-h-72">
                              {subjectOptions(p).map((s) => (
                                <SelectItem key={s.id} value={String(s.id)}>
                                  {s.name}
                                  {s.id === p.subjects_division_masters_id ? (
                                    <span className="ml-1 text-xs text-gray-500">(period's own subject)</span>
                                  ) : null}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                        <Button size="sm" variant="ghost" disabled={savingId === p.id} onClick={() => remove(p)} title="Remove proxy">
                          {savingId === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
                        </Button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <Select
                          value={choice[p.id] || ""}
                          onValueChange={(v) => {
                            setChoice((c) => ({ ...c, [p.id]: v }))
                            // the subject list follows the teacher: start again from their subject
                            setSubjectChoice(({ [p.id]: _old, ...rest }) => rest)
                          }}
                        >
                          <SelectTrigger className="w-full sm:w-56">
                            <SelectValue placeholder={free.length ? `Free teachers (${free.length})` : "No teacher is free"} />
                          </SelectTrigger>
                          <SelectContent className="max-h-72">
                            {free.map((t) => (
                              <SelectItem key={t.id} value={String(t.id)}>
                                {t.name}
                                {t.designation ? <span className="ml-1 text-xs text-gray-500">({t.designation})</span> : null}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {proxyTeacherOf(p) && subjectOptions(p).length > 0 && (
                          <Select
                            value={subjectOf(p)}
                            disabled={savingId === p.id}
                            onValueChange={(v) => {
                              setSubjectChoice((c) => ({ ...c, [p.id]: v }))
                              // an assigned proxy changes subject at once
                              if (p.proxy) assign(p, p.proxy.proxy_staff_id, v)
                            }}
                          >
                            <SelectTrigger className="w-full sm:w-48" title="Subject the proxy will teach">
                              <SelectValue placeholder="Subject" />
                            </SelectTrigger>
                            <SelectContent className="max-h-72">
                              {subjectOptions(p).map((s) => (
                                <SelectItem key={s.id} value={String(s.id)}>
                                  {s.name}
                                  {s.id === p.subjects_division_masters_id ? (
                                    <span className="ml-1 text-xs text-gray-500">(period's own subject)</span>
                                  ) : null}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                        <Button size="sm" disabled={!choice[p.id] || savingId === p.id} onClick={() => assign(p)}>
                          {savingId === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Assign"}
                        </Button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="text-sm text-gray-500">Choose the teacher to replace to see their periods on this date.</p>
          )}

          {!loading && dayProxies.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <p className="text-sm font-semibold">All proxies on {date}</p>
              {dayProxies.map((p) => (
                <div key={p.id} className="flex items-center gap-2 rounded-md bg-gray-50 px-3 py-2 text-xs">
                  <span className="min-w-0 flex-1">
                    {periodLabel(p)} · {p.subject_name} · {p.class_name}
                    {p.batch_name ? ` · ${p.batch_name}` : ""}: <strong>{p.proxy?.proxy_name}</strong> for {p.staff_name}
                    {p.proxy?.subject_name && p.proxy.subject_name !== p.subject_name ? `, teaching ${p.proxy.subject_name}` : ""}
                    {p.proxy?.reason ? ` (${p.proxy.reason})` : ""}
                  </span>
                  <Button size="sm" variant="ghost" className="h-7" disabled={savingId === p.id} onClick={() => remove(p)} title="Remove proxy">
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

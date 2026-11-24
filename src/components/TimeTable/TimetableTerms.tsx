import { useEffect, useRef, useState } from "react"
import { format } from "date-fns"
import { CalendarRange, CheckCircle2, Loader2, Settings2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useToast } from "@/hooks/use-toast"
import {
  AcademicTerm,
  useActivateAcademicTermMutation,
  useMakeTermLiveMutation,
  useGetAcademicTermsQuery,
  useSaveAcademicTermsMutation,
} from "@/services/timetableService"

interface Props {
  classId: number
  divisionId: number
  academicSessionId: number
  /** The term whose timetable is shown and edited. */
  selectedTermId: number | null
  onSelectTerm: (termId: number | null) => void
  /** View only: no configuring terms, no creating a term's timetable, no "make live". */
  readOnly?: boolean
}

type TermRow = { name: string; start_date: string; end_date: string }

const show = (d: string) => {
  try {
    return format(new Date(`${d}T00:00:00`), "MMM d, yyyy")
  } catch {
    return d
  }
}

/**
 * Terms of the session for the selected class. Each term has its own timetable; picking a term loads that
 * timetable for editing, and from each term's start date it is the timetable everyone sees.
 */
export default function TimetableTerms({ classId, divisionId, academicSessionId, selectedTermId, onSelectTerm, readOnly = false }: Props) {
  const { toast } = useToast()
  const { data: terms = [], isFetching } = useGetAcademicTermsQuery(
    { class_id: classId, academic_session_id: academicSessionId, division_id: divisionId },
    { skip: !classId || !academicSessionId },
  )
  const [saveTerms, { isLoading: isSaving }] = useSaveAcademicTermsMutation()
  const [activateTerm, { isLoading: isSwitching }] = useActivateAcademicTermMutation()
  const [makeTermLive, { isLoading: isMakingLive }] = useMakeTermLiveMutation()
  const [liveCandidate, setLiveCandidate] = useState<AcademicTerm | null>(null)

  const opening = useRef(false)
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<TermRow[]>([])

  useEffect(() => {
    if (!open) return
    setRows(
      terms.length > 0
        ? terms.map((t) => ({ name: t.name, start_date: t.start_date, end_date: t.end_date }))
        : Array.from({ length: 4 }, (_, i) => ({ name: `Term ${i + 1}`, start_date: "", end_date: "" })),
    )
    // only when the dialog opens: edits in progress must not be overwritten by a refetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const setCount = (value: number) => {
    const count = Math.max(1, Math.floor(value) || 1)
    setRows((prev) =>
      count <= prev.length
        ? prev.slice(0, count)
        : [...prev, ...Array.from({ length: count - prev.length }, (_, i) => ({ name: `Term ${prev.length + i + 1}`, start_date: "", end_date: "" }))],
    )
  }

  const setRow = (index: number, patch: Partial<TermRow>) =>
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)))

  const validate = (): string | null => {
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]
      if (!r.start_date || !r.end_date) return `${r.name || `Term ${i + 1}`}: choose a start date and an end date`
      if (r.start_date > r.end_date) return `${r.name || `Term ${i + 1}`}: the end date is before the start date`
      if (i > 0 && r.start_date <= rows[i - 1].end_date) {
        return `${r.name || `Term ${i + 1}`} must start after ${rows[i - 1].name || `Term ${i}`} ends`
      }
    }
    return null
  }

  const handleSave = async () => {
    const problem = validate()
    if (problem) {
      toast({ variant: "destructive", title: "Check the terms", description: problem })
      return
    }
    try {
      await saveTerms({ class_id: classId, academic_session_id: academicSessionId, terms: rows }).unwrap()
      toast({ title: "Terms saved", description: "Now configure the timetable of each term." })
      setOpen(false)
    } catch (err: any) {
      toast({ variant: "destructive", title: "Error", description: err?.data?.message || "Failed to save the terms" })
    }
  }

  // Opens a term for editing: makes sure it has its own saved timetable, then shows it. This only changes
  // what is on this screen; other users keep seeing the timetable of today's term.
  const handleSelect = async (term: AcademicTerm) => {
    if (term.id === selectedTermId) return
    // Viewing only: show a term that already has a timetable, never create one
    if (readOnly) {
      if (term.has_timetable) onSelectTerm(term.id)
      return
    }
    try {
      const res = await activateTerm({ division_id: divisionId, term_id: term.id }).unwrap()
      if (res?.created) {
        toast({
          title: `${term.name} timetable created`,
          description: "It starts as a copy of the previous term's timetable, so you only have to adjust it.",
        })
      }
      onSelectTerm(term.id)
    } catch (err: any) {
      toast({ variant: "destructive", title: "Error", description: err?.data?.message || "Failed to open the term timetable" })
    }
  }

  const handleMakeLive = async () => {
    if (!liveCandidate) return
    try {
      await makeTermLive({ division_id: divisionId, term_id: liveCandidate.id }).unwrap()
      toast({ title: `${liveCandidate.name} is now live`, description: "Everyone sees this timetable now." })
      setLiveCandidate(null)
    } catch (err: any) {
      toast({ variant: "destructive", title: "Error", description: err?.data?.message || "Failed to make the term live" })
    }
  }

  // Start on today's term (or the first one) as soon as the terms are known
  useEffect(() => {
    if (terms.length === 0 || selectedTermId !== null || opening.current) return
    opening.current = true
    handleSelect(terms.find((t) => t.is_current) || terms[0]).finally(() => {
      opening.current = false
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terms, selectedTermId])

  const done = terms.filter((t) => t.has_timetable).length

  return (
    <div className="border-b bg-white px-6 py-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
          <CalendarRange className="h-4 w-4 text-primary" />
          Terms
          {terms.length > 0 && (
            <span className="text-xs font-normal text-gray-500">
              {done} of {terms.length} have a timetable
            </span>
          )}
          {(isFetching || isSwitching) && <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" />}
        </div>
        {!readOnly && (
          <Button variant="outline" size="sm" onClick={() => setOpen(true)} className="gap-1.5">
            <Settings2 className="h-4 w-4" />
            {terms.length > 0 ? "Edit Terms" : "Configure Terms"}
          </Button>
        )}
      </div>

      {terms.length === 0 ? (
        <p className="mt-2 text-xs text-gray-500">
          {readOnly
            ? "No terms are configured for this class."
            : "No terms are configured for this class. Configure the terms (number of terms and their dates) to set a timetable for each term; the syllabus hours are then checked across all terms."}
        </p>
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {terms.map((t) => (
            <div
              key={t.id}
              role="button"
              tabIndex={0}
              onClick={() => !isSwitching && handleSelect(t)}
              onKeyDown={(e) => e.key === "Enter" && !isSwitching && handleSelect(t)}
              className={`cursor-pointer rounded-lg border p-3 text-left transition ${
                t.id === selectedTermId ? "border-primary bg-primary/5 ring-1 ring-primary/40" : "hover:border-primary/40 hover:bg-gray-50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-gray-900">{t.name}</span>
                <span className="flex gap-1">
                  {t.is_current && <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Current</Badge>}
                  {t.id === selectedTermId && <Badge variant="outline">{readOnly ? "Viewing" : "Editing"}</Badge>}
                  {t.is_active && <Badge variant="outline" className="border-emerald-300 text-emerald-700">Live now</Badge>}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-gray-500">
                {show(t.start_date)} → {show(t.end_date)}
              </p>
              <p className={`mt-1 flex items-center gap-1 text-xs ${t.has_timetable ? "text-emerald-700" : "text-amber-700"}`}>
                {t.has_timetable ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                {t.has_timetable ? "Timetable configured" : "Timetable not configured"}
              </p>
              {!readOnly && t.has_timetable && !t.is_active && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2 h-7 text-xs"
                  onClick={(e) => {
                    e.stopPropagation()
                    setLiveCandidate(t)
                  }}
                >
                  Make live now
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!liveCandidate} onOpenChange={(o) => !o && setLiveCandidate(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Make {liveCandidate?.name} live now?</DialogTitle>
            <DialogDescription>
              Every user of this division (teachers, attendance, diaries) will see the {liveCandidate?.name} timetable
              immediately, even before its start date. The automatic daily switch still moves the division to the term
              that today falls in from the next day.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLiveCandidate(null)} disabled={isMakingLive}>
              Cancel
            </Button>
            <Button onClick={handleMakeLive} disabled={isMakingLive}>
              {isMakingLive && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Make live
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Configure Terms</DialogTitle>
            <DialogDescription>
              Choose how many terms the session has and the dates of each. The timetable changes for everyone on each
              term's start date. Terms cannot overlap.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
            <div className="flex items-center gap-3">
              <Label htmlFor="term-count" className="whitespace-nowrap">Number of terms</Label>
              <Input
                id="term-count"
                type="number"
                min={1}
                className="w-24"
                value={rows.length}
                onChange={(e) => setCount(Number(e.target.value))}
              />
            </div>

            {rows.map((r, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr] items-end rounded-lg border p-3">
                <div className="space-y-1">
                  <Label className="text-xs">Term {i + 1} name</Label>
                  <Input value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Start date</Label>
                  <Input type="date" value={r.start_date} onChange={(e) => setRow(i, { start_date: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">End date</Label>
                  <Input type="date" value={r.end_date} onChange={(e) => setRow(i, { end_date: e.target.value })} />
                </div>
              </div>
            ))}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Terms
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

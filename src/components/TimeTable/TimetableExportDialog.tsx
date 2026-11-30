import { useEffect, useMemo, useState } from "react"
import { FileDown, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useLazyGetSubjectsForDivisionQuery } from "@/services/subjects"
import { timetableSubjectLabel } from "@/utils/subjectLabel"
import type { TimetableClassType } from "@/services/timetableService"
import type { TimeTableConfigForSchool } from "@/types/subjects"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  timetableConfig: TimeTableConfigForSchool
  divisionId: number
  academicSessionId: number
  isExporting: boolean
  /** Division subject ids to print (empty means all), and lectures only, non-lectures only or both (null). */
  onExport: (subjectIds: number[], classType: TimetableClassType | null) => void
}

const TYPES: { value: TimetableClassType | null; label: string }[] = [
  { value: null, label: "All classes" },
  { value: "lecture", label: "Lectures" },
  { value: "non_lecture", label: "Non-Lectures" },
]

/** Asks which classes and subjects the timetable PDF should show. */
export default function TimetableExportDialog({
  open,
  onOpenChange,
  timetableConfig,
  divisionId,
  academicSessionId,
  isExporting,
  onExport,
}: Props) {
  const [getSubjects, { data: divisionSubjects, isFetching }] = useLazyGetSubjectsForDivisionQuery()
  const [selected, setSelected] = useState<number[]>([])
  const [classType, setClassType] = useState<TimetableClassType | null>(null)

  useEffect(() => {
    if (!open) return
    setSelected([])
    setClassType(null)
    getSubjects({ academic_session_id: academicSessionId, division_id: divisionId }, true)
  }, [open, academicSessionId, divisionId, getSubjects])

  // Only the subjects that have a class in the timetable on screen, with their number of periods a week
  const subjects = useMemo(() => {
    const periods = new Map<number, number>()
    for (const day of timetableConfig?.class_day_config || []) {
      for (const p of day.period_config || []) {
        if (p.division_id !== divisionId || p.is_break || !p.subjects_division_masters_id) continue
        if (classType) {
          // the same rule as the PDF: for a batch or in a lab, or a subject with a non-lecture plan
          const nonLecture =
            !!p.batch_name ||
            !!p.lab_id ||
            !!(divisionSubjects || []).find((s) => s.id === p.subjects_division_masters_id)?.is_non_lecture
          if (nonLecture !== (classType === "non_lecture")) continue
        }
        periods.set(p.subjects_division_masters_id, (periods.get(p.subjects_division_masters_id) || 0) + 1)
      }
    }
    return Array.from(periods, ([id, count]) => {
      const subject = (divisionSubjects || []).find((s) => s.id === id)
      return {
        id,
        count,
        name: subject ? timetableSubjectLabel(subject, "Unknown subject") : "Unknown subject",
        code: subject?.code_for_division || subject?.subject?.code || "",
      }
    }).sort((a, b) => a.name.localeCompare(b.name))
  }, [timetableConfig, divisionId, divisionSubjects, classType])

  const toggle = (id: number, on: boolean) =>
    setSelected((prev) => (on ? [...prev, id] : prev.filter((x) => x !== id)))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Export timetable</DialogTitle>
          <DialogDescription>
            Choose lectures or non-lectures, and tick subjects to narrow it further. With no subject ticked, all
            subjects of that choice are exported.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-2">
          {TYPES.map((type) => (
            <Button
              key={type.label}
              type="button"
              size="sm"
              variant={classType === type.value ? "default" : "outline"}
              aria-pressed={classType === type.value}
              disabled={isExporting}
              onClick={() => {
                setClassType(type.value)
                setSelected([])
              }}
            >
              {type.label}
            </Button>
          ))}
        </div>

        <div className="max-h-72 overflow-y-auto rounded-md border divide-y">
          {isFetching && !divisionSubjects ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : subjects.length === 0 ? (
            <p className="p-4 text-sm text-gray-500">
              No {classType === "lecture" ? "lectures" : classType === "non_lecture" ? "non-lectures" : "subjects"} are
              scheduled in this timetable.
            </p>
          ) : (
            subjects.map((s) => (
              <label key={s.id} className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-gray-50">
                <Checkbox checked={selected.includes(s.id)} onCheckedChange={(v) => toggle(s.id, v === true)} />
                <span className="flex-1">
                  {s.name}
                  {s.code && <span className="ml-1 text-xs text-gray-500">({s.code})</span>}
                </span>
                <span className="text-xs text-gray-500">
                  {s.count} {s.count === 1 ? "period" : "periods"}
                </span>
              </label>
            ))
          )}
        </div>

        <DialogFooter className="gap-2">
          {selected.length > 0 && (
            <Button variant="ghost" onClick={() => setSelected([])} disabled={isExporting} className="sm:mr-auto">
              Clear selection
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isExporting}>
            Cancel
          </Button>
          <Button
            onClick={() => onExport(selected, classType)}
            disabled={isExporting || (isFetching && !divisionSubjects) || (!!classType && subjects.length === 0)}
            className="gap-2"
          >
            {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
            {selected.length === 0
              ? classType === "lecture"
                ? "Export all lectures"
                : classType === "non_lecture"
                  ? "Export all non-lectures"
                  : "Export full timetable"
              : `Export ${selected.length} ${selected.length === 1 ? "subject" : "subjects"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

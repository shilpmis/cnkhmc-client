import { useMemo, useState } from "react"
import { ChevronDown, ChevronRight, Loader2, Plus, Search, TriangleAlert, UserPlus, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import { useGetApprovalTreeQuery, useSaveApprovalTreeMutation } from "@/services/LeaveService"
import type { ApprovalTreeStaff } from "@/types/leave"

/** With more people than this under one approver, those without a team are stacked to keep the tree narrow. */
const SIDE_BY_SIDE = 4

const matches = (s: ApprovalTreeStaff, term: string) =>
  `${s.name} ${s.employee_code ?? ""} ${s.designation}`.toLowerCase().includes(term.trim().toLowerCase())

interface NodeActions {
  teams: Map<number, ApprovalTreeStaff[]>
  closed: Set<number>
  highlight: string
  onToggle: (id: number) => void
  onAdd: (approverId: number) => void
  onRemove: (person: ApprovalTreeStaff) => void
}

function PersonCard({ person, ...actions }: NodeActions & { person: ApprovalTreeStaff }) {
  const team = actions.teams.get(person.id) ?? []
  const open = !actions.closed.has(person.id)
  const found = actions.highlight.trim() !== "" && matches(person, actions.highlight)

  return (
    <div
      className={`group relative w-44 shrink-0 rounded-lg border bg-white px-2 py-2 text-center shadow-sm ${
        found ? "border-orange-500 ring-2 ring-orange-300" : team.length ? "border-orange-300" : ""
      }`}
    >
      {person.approver_id !== null && (
        <button
          type="button"
          onClick={() => actions.onRemove(person)}
          title="Remove from under this approver"
          className="absolute -right-2 -top-2 hidden h-5 w-5 items-center justify-center rounded-full border bg-white text-red-600 group-focus-within:flex group-hover:flex"
        >
          <X className="h-3 w-3" />
        </button>
      )}
      <p className="text-xs font-semibold leading-tight">{person.name}</p>
      <p className="truncate text-[11px] text-muted-foreground" title={person.designation}>
        {person.designation || person.department}
      </p>
      {team.length > 0 && !person.has_login && (
        <p className="mt-0.5 flex items-center justify-center gap-1 text-[10px] text-amber-600">
          <TriangleAlert className="h-3 w-3" /> No login, cannot approve
        </p>
      )}
      <div className="mt-1 flex items-center justify-center gap-1">
        {team.length > 0 && (
          <button
            type="button"
            onClick={() => actions.onToggle(person.id)}
            className="flex items-center rounded border px-1.5 text-[11px] text-gray-600 hover:bg-gray-50"
            title={open ? "Hide the people under them" : "Show the people under them"}
          >
            {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            {team.length}
          </button>
        )}
        <button
          type="button"
          onClick={() => actions.onAdd(person.id)}
          className="flex items-center gap-0.5 rounded border px-1.5 text-[11px] text-orange-700 hover:bg-orange-50"
        >
          <Plus className="h-3 w-3" /> Add
        </button>
      </div>
    </div>
  )
}

/** One person with everyone under them, drawn top down. */
function Branch({ person, ...actions }: NodeActions & { person: ApprovalTreeStaff }) {
  const team = actions.closed.has(person.id) ? [] : (actions.teams.get(person.id) ?? [])
  const stack = team.length > SIDE_BY_SIDE ? team.filter((p) => !actions.teams.has(p.id)) : []
  const columns = team.filter((p) => !stack.includes(p))
  const count = columns.length + (stack.length ? 1 : 0)

  // the horizontal line joining the columns stops in the middle of the first and last one
  const rail = (index: number) =>
    count > 1 && (
      <span
        className="absolute top-0 h-px bg-gray-400"
        style={{ left: index === 0 ? "50%" : 0, right: index === count - 1 ? "50%" : 0 }}
      />
    )

  return (
    <div className="flex flex-col items-center">
      <PersonCard person={person} {...actions} />
      {count > 0 && (
        <>
          <span className="h-5 w-px bg-gray-400" />
          <div className="flex items-start">
            {columns.map((member, index) => (
              <div key={member.id} className="relative flex flex-col items-center px-2">
                {rail(index)}
                <span className="h-5 w-px bg-gray-400" />
                <Branch person={member} {...actions} />
              </div>
            ))}
            {stack.length > 0 && (
              <div className="relative flex flex-col items-center px-2">
                {rail(count - 1)}
                <span className="h-5 w-px bg-gray-400" />
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-dashed border-gray-400 p-3">
                  {stack.map((member) => (
                    <PersonCard key={member.id} person={member} {...actions} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

/** Pick an approver, tick the people under them. */
function AddDialog({
  staff,
  initialApproverId,
  onClose,
}: {
  staff: ApprovalTreeStaff[]
  initialApproverId: number | null
  onClose: () => void
}) {
  const { toast } = useToast()
  const [saveTree, { isLoading: isSaving }] = useSaveApprovalTreeMutation()
  const [approverId, setApproverId] = useState<number | null>(initialApproverId)
  const [approverSearch, setApproverSearch] = useState("")
  const [ticked, setTicked] = useState<Set<number>>(new Set())
  const [search, setSearch] = useState("")
  const [department, setDepartment] = useState("all")

  const byId = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff])
  const approver = approverId ? byId.get(approverId) : undefined

  // the approver and everyone above them cannot be put under the approver
  const blocked = useMemo(() => {
    const ids = new Set<number>()
    for (let p = approver; p && !ids.has(p.id); p = p.approver_id ? byId.get(p.approver_id) : undefined) ids.add(p.id)
    return ids
  }, [approver, byId])

  const departments = useMemo(() => [...new Set(staff.map((s) => s.department).filter(Boolean))].sort(), [staff])
  const choices = staff.filter((s) => !blocked.has(s.id) && s.approver_id !== approverId)
  const shown = choices.filter((s) => (department === "all" || s.department === department) && matches(s, search))
  const selected = choices.filter((s) => ticked.has(s.id))
  const moving = selected.filter((s) => s.approver_id !== null).length
  const allShown = shown.length > 0 && shown.every((s) => ticked.has(s.id))

  const toggle = (ids: number[], on: boolean) =>
    setTicked((prev) => {
      const next = new Set(prev)
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
      return next
    })

  const save = async () => {
    if (!approverId) return
    try {
      const result = await saveTree({ approver_id: approverId, staff_ids: selected.map((s) => s.id) }).unwrap()
      toast({ title: "Saved", description: result.message })
      onClose()
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Could not save",
        description: err?.data?.message || "Please try again.",
      })
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{approver ? `People under ${approver.name}` : "Choose an approver"}</DialogTitle>
          <DialogDescription>
            {approver ? "Their leave will be approved by this person." : "Who will approve the leave?"}
          </DialogDescription>
        </DialogHeader>

        {!approver ? (
          <div className="space-y-2">
            <Input
              autoFocus
              value={approverSearch}
              onChange={(e) => setApproverSearch(e.target.value)}
              placeholder="Search by name or employee code"
            />
            <div className="max-h-72 divide-y overflow-y-auto rounded-md border">
              {staff
                .filter((s) => matches(s, approverSearch))
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setApproverId(s.id)}
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-orange-50"
                  >
                    {s.name}
                    <span className="text-xs text-muted-foreground">
                      {s.designation ? ` · ${s.designation}` : ""}
                      {s.has_login ? "" : " · no login"}
                    </span>
                  </button>
                ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {!approver.has_login && (
              <p className="flex items-center gap-1 text-xs text-amber-600">
                <TriangleAlert className="h-3 w-3" /> This person has no login, so they cannot approve until one is created.
              </p>
            )}
            {initialApproverId === null && (
              <Button variant="link" className="h-auto p-0 text-xs" onClick={() => setApproverId(null)}>
                Choose a different approver
              </Button>
            )}
            <Label>Select staff</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className="pl-8" />
              </div>
              <Select value={department} onValueChange={setDepartment}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All departments</SelectItem>
                  {departments.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="overflow-hidden rounded-md border">
              <label className="flex cursor-pointer items-center gap-3 border-b bg-muted/40 px-3 py-2 text-sm font-medium">
                <Checkbox
                  checked={allShown}
                  disabled={shown.length === 0}
                  onCheckedChange={(v) =>
                    toggle(
                      shown.map((s) => s.id),
                      v === true,
                    )
                  }
                />
                Select all shown ({shown.length})
                <span className="ml-auto text-muted-foreground">{selected.length} selected</span>
              </label>
              <div className="max-h-64 divide-y overflow-y-auto">
                {shown.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">No staff found.</p>
                ) : (
                  shown.map((s) => {
                    const current = s.approver_id ? byId.get(s.approver_id) : undefined
                    return (
                      <label key={s.id} className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-orange-50/60">
                        <Checkbox
                          className="mt-1"
                          checked={ticked.has(s.id)}
                          onCheckedChange={(v) => toggle([s.id], v === true)}
                        />
                        <span className="flex-1">
                          <span className="text-sm font-medium">{s.name}</span>
                          <span className="block text-xs text-muted-foreground">
                            {[s.employee_code, s.designation, s.department].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        {current && (
                          <Badge variant="outline" className="shrink-0 text-[10px]">
                            Now under {current.name}
                          </Badge>
                        )}
                      </label>
                    )
                  })
                )}
              </div>
            </div>
            {moving > 0 && (
              <p className="text-xs text-amber-600">
                {moving} selected {moving === 1 ? "person moves" : "people move"} here from another approver.
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          {approver && (
            <Button onClick={save} disabled={isSaving || selected.length === 0}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add {selected.length || ""}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Settings: the leave approval tree. Each person's leave is approved by the one above them. */
export default function LeaveApprovalTree() {
  const { toast } = useToast()
  const { data: staff = [], isLoading, isError } = useGetApprovalTreeQuery()
  const [saveTree] = useSaveApprovalTreeMutation()
  const [adding, setAdding] = useState<{ approverId: number | null } | null>(null)
  const [closed, setClosed] = useState<Set<number>>(new Set())
  const [highlight, setHighlight] = useState("")
  const [showOutside, setShowOutside] = useState(false)

  const { teams, roots, outside } = useMemo(() => {
    const ids = new Set(staff.map((s) => s.id))
    const teams = new Map<number, ApprovalTreeStaff[]>()
    for (const s of staff) {
      if (s.approver_id !== null && ids.has(s.approver_id)) {
        teams.set(s.approver_id, [...(teams.get(s.approver_id) ?? []), s])
      }
    }
    const top = staff.filter((s) => s.approver_id === null || !ids.has(s.approver_id))
    return { teams, roots: top.filter((s) => teams.has(s.id)), outside: top.filter((s) => !teams.has(s.id)) }
  }, [staff])

  const remove = async (person: ApprovalTreeStaff) => {
    const approver = staff.find((s) => s.id === person.approver_id)
    const keeps = teams.has(person.id) ? " The people under them stay with them." : ""
    if (!window.confirm(`Remove ${person.name} from under ${approver?.name ?? "this approver"}?${keeps}`)) return
    try {
      const result = await saveTree({ approver_id: null, staff_ids: [person.id] }).unwrap()
      toast({ title: "Saved", description: result.message })
    } catch (err: any) {
      toast({ variant: "destructive", title: "Could not remove", description: err?.data?.message || "Please try again." })
    }
  }

  const actions: NodeActions = {
    teams,
    closed,
    highlight,
    onToggle: (id) =>
      setClosed((prev) => {
        const next = new Set(prev)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      }),
    onAdd: (approverId) => setAdding({ approverId }),
    onRemove: remove,
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <CardTitle className="text-base">Leave Approval Tree</CardTitle>
          <CardDescription className="text-xs">
            Each person&apos;s leave is approved by the person directly above them. Whoever is at the top, or not in the tree,
            follows the Approval Hierarchy settings.
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input
            value={highlight}
            onChange={(e) => {
              setHighlight(e.target.value)
              setClosed(new Set())
            }}
            placeholder="Find a person in the tree"
            className="w-56"
          />
          <Button className="gap-1.5" onClick={() => setAdding({ approverId: null })}>
            <UserPlus className="h-4 w-4" /> Add approver
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : isError ? (
          <p className="py-10 text-center text-sm text-destructive">The approval tree could not be loaded.</p>
        ) : roots.length === 0 ? (
          <p className="rounded-md border border-dashed py-14 text-center text-sm text-muted-foreground">
            No tree yet. Click &quot;Add approver&quot;, choose the person at the top and select who is under them.
          </p>
        ) : (
          <div className="overflow-auto rounded-md border bg-gray-50/60 p-4">
            <div className="mx-auto flex w-max items-start gap-10 pt-2">
              {roots.map((root) => (
                <Branch key={root.id} person={root} {...actions} />
              ))}
            </div>
          </div>
        )}

        {outside.length > 0 && (
          <div>
            <Button variant="ghost" size="sm" className="gap-1 px-1" onClick={() => setShowOutside((v) => !v)}>
              {showOutside ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              Not in the tree ({outside.length})
            </Button>
            {showOutside && (
              <div className="mt-2 flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                {outside.map((s) => (
                  <Badge key={s.id} variant="outline" className="font-normal">
                    {s.name}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>

      {adding && <AddDialog staff={staff} initialApproverId={adding.approverId} onClose={() => setAdding(null)} />}
    </Card>
  )
}

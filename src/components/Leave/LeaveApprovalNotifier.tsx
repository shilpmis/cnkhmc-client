import { useEffect, useState } from "react"
import { Link, useLocation } from "react-router-dom"
import { Bell, CheckCircle2, Loader2, X, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { useAppSelector } from "@/redux/hooks/useAppSelector"
import { selectCurrentUser } from "@/redux/slices/authSlice"
import { useGetMyLeaveApprovalsQuery, useUpdateStatusForStaffLeaveApplicationMutation } from "@/services/LeaveService"
import type { MyLeaveApproval } from "@/types/leave"

/** How often an approver's screen looks for new requests (only while the tab is visible). */
const CHECK_EVERY_MS = 60_000
const SHOWN_IN_POPUP = 3

const showDate = (value: string) =>
  new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })

/** Requests the approver has already put away, remembered until the browser tab is closed. */
const readDismissed = (key: string): string[] => {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "[]")
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

/** The bell in the header: how many leave requests wait for this approver. */
export function LeaveApprovalBell() {
  const { data } = useGetMyLeaveApprovalsQuery({ status: "waiting" })
  if (!data?.is_approver) return null
  const count = data.data.length

  return (
    <Button asChild variant="ghost" size="icon" className="relative h-9 w-9 rounded-full">
      <Link to="/d/leave-approvals" title={count ? `${count} leave request(s) waiting for you` : "Leave approvals"}>
        <Bell className="h-5 w-5" />
        {count > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-medium text-white">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </Link>
    </Button>
  )
}

/**
 * A popup for approvers with the requests waiting for them, to approve or reject on the spot. It comes up
 * after signing in and again when a new request arrives. It sits in a corner, so other work is not blocked.
 */
export default function LeaveApprovalPopup() {
  const { toast } = useToast()
  const { pathname } = useLocation()
  const user = useAppSelector(selectCurrentUser)
  const storageKey = `leave-approvals-dismissed-${user?.id ?? ""}`

  const { data, refetch } = useGetMyLeaveApprovalsQuery({ status: "waiting" }, { refetchOnMountOrArgChange: true })
  const [updateStatus, { isLoading: isSaving }] = useUpdateStatusForStaffLeaveApplicationMutation()
  const [dismissed, setDismissed] = useState<string[]>(() => readDismissed(storageKey))
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [remarks, setRemarks] = useState("")

  const isApprover = !!data?.is_approver
  useEffect(() => {
    if (!isApprover) return
    const check = () => {
      if (!document.hidden) refetch()
    }
    const timer = window.setInterval(check, CHECK_EVERY_MS)
    document.addEventListener("visibilitychange", check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", check)
    }
  }, [isApprover, refetch])

  const waiting = data?.data ?? []
  const hasNew = waiting.some((r) => !dismissed.includes(r.uuid))
  // the approvals page already shows everything
  if (!hasNew || pathname.startsWith("/d/leave-approvals")) return null

  const dismiss = () => {
    const ids = waiting.map((r) => r.uuid)
    setDismissed(ids)
    setRejecting(null)
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(ids))
    } catch {
      // without storage the popup only comes back after a reload
    }
  }

  const decide = async (request: MyLeaveApproval, status: "approved" | "rejected") => {
    setSavingId(request.uuid)
    try {
      const result: any = await updateStatus({
        application_id: request.uuid,
        status,
        academic_session_id: request.academic_session_id,
        remarks: status === "rejected" ? remarks.trim() : undefined,
      }).unwrap()
      toast({ title: status === "approved" ? "Leave approved" : "Leave rejected", description: result?.message })
      setRejecting(null)
      setRemarks("")
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Could not save your decision",
        description: err?.data?.message || err?.data?.messages?.[0]?.message || "Please try again.",
      })
      refetch()
    } finally {
      setSavingId(null)
    }
  }

  return (
    <div
      role="dialog"
      aria-label="Leave requests waiting for your approval"
      className="fixed bottom-4 right-4 z-40 w-[380px] max-w-[calc(100vw-2rem)] rounded-lg border border-orange-200 bg-white shadow-xl"
    >
      <div className="flex items-center justify-between gap-2 rounded-t-lg border-b bg-orange-50 px-3 py-2">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Bell className="h-4 w-4 text-orange-600" />
          {waiting.length === 1 ? "1 leave request needs" : `${waiting.length} leave requests need`} your approval
        </p>
        <button type="button" onClick={dismiss} title="Remind me later" className="text-gray-500 hover:text-gray-800">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="max-h-[50vh] divide-y overflow-y-auto">
        {waiting.slice(0, SHOWN_IN_POPUP).map((request) => (
          <div key={request.uuid} className="space-y-2 px-3 py-2.5">
            <div>
              <p className="text-sm font-medium">
                {[request.first_name, request.middle_name, request.last_name].filter(Boolean).join(" ")}
              </p>
              <p className="text-xs text-muted-foreground">
                {request.leave_type_name} · {showDate(request.from_date)}
                {request.to_date.slice(0, 10) !== request.from_date.slice(0, 10) ? ` to ${showDate(request.to_date)}` : ""} ·{" "}
                {Number(request.number_of_days)} {Number(request.number_of_days) === 1 ? "day" : "days"}
              </p>
              <p className="line-clamp-2 text-xs">{request.reason}</p>
            </div>
            {rejecting === request.uuid ? (
              <div className="space-y-2">
                <Textarea
                  autoFocus
                  maxLength={200}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Why is it rejected?"
                  className="min-h-[60px] text-sm"
                />
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="ghost" disabled={isSaving} onClick={() => setRejecting(null)}>
                    Back
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={isSaving || remarks.trim().length < 2}
                    onClick={() => decide(request, "rejected")}
                  >
                    {savingId === request.uuid && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}
                    Reject leave
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  className="h-8 gap-1 bg-emerald-600 text-white hover:bg-emerald-700"
                  disabled={isSaving}
                  onClick={() => decide(request, "approved")}
                >
                  {savingId === request.uuid ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                  disabled={isSaving}
                  onClick={() => {
                    setRemarks("")
                    setRejecting(request.uuid)
                  }}
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between border-t px-3 py-2">
        <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={dismiss}>
          Remind me later
        </Button>
        <Link to="/d/leave-approvals" className="text-xs font-medium text-orange-700 hover:underline">
          {waiting.length > SHOWN_IN_POPUP ? `View all ${waiting.length}` : "View details"}
        </Link>
      </div>
    </div>
  )
}

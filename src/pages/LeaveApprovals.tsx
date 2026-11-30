import { useState } from "react"
import { CheckCircle2, Loader2, XCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import ApprovalSteps from "@/components/Leave/ApprovalSteps"
import { useToast } from "@/hooks/use-toast"
import { useGetMyLeaveApprovalsQuery, useUpdateStatusForStaffLeaveApplicationMutation } from "@/services/LeaveService"
import type { MyLeaveApproval } from "@/types/leave"

const showDate = (value: string) =>
  new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })

/** The leave requests that name the signed in staff member as an approver. */
export default function LeaveApprovals() {
  const { toast } = useToast()
  const [tab, setTab] = useState<"waiting" | "decided">("waiting")
  const { data, currentData, isFetching, isError } = useGetMyLeaveApprovalsQuery(
    { status: tab },
    { refetchOnMountOrArgChange: true },
  )
  const [updateStatus, { isLoading: isSaving }] = useUpdateStatusForStaffLeaveApplicationMutation()
  const [decision, setDecision] = useState<{ request: MyLeaveApproval; status: "approved" | "rejected" } | null>(null)
  const [remarks, setRemarks] = useState("")

  const requests = currentData?.data ?? []
  const remarksMissing = decision?.status === "rejected" && remarks.trim().length < 2

  const submit = async () => {
    if (!decision) return
    try {
      const result: any = await updateStatus({
        application_id: decision.request.uuid,
        status: decision.status,
        academic_session_id: decision.request.academic_session_id,
        remarks: remarks.trim().length >= 2 ? remarks.trim() : undefined,
      }).unwrap()
      toast({
        title: decision.status === "approved" ? "Leave approved" : "Leave rejected",
        description: result?.message,
      })
      setDecision(null)
      setRemarks("")
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Could not save your decision",
        description: err?.data?.message || err?.data?.messages?.[0]?.message || "Please try again.",
      })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Leave Approvals</h2>
          <p className="text-sm text-muted-foreground">Leave requests that come to you for approval.</p>
        </div>
        <Tabs value={tab} onValueChange={(v) => setTab(v as "waiting" | "decided")}>
          <TabsList>
            <TabsTrigger value="waiting">Waiting for me</TabsTrigger>
            <TabsTrigger value="decided">Already decided</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {isFetching && !currentData ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : isError ? (
        <p className="py-10 text-center text-sm text-destructive">The requests could not be loaded.</p>
      ) : requests.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-14 text-center text-sm text-muted-foreground">
            {tab === "waiting"
              ? data?.is_approver
                ? "Nothing is waiting for your approval."
                : "No staff member has you as a leave approver."
              : "You have not decided any leave request yet."}
          </CardContent>
        </Card>
      ) : (
        requests.map((request) => (
          <Card key={request.uuid}>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
              <div>
                <CardTitle className="text-base">
                  {[request.first_name, request.middle_name, request.last_name].filter(Boolean).join(" ")}
                </CardTitle>
                <CardDescription>
                  {request.leave_type_name} · {showDate(request.from_date)}
                  {request.to_date.slice(0, 10) !== request.from_date.slice(0, 10) ? ` to ${showDate(request.to_date)}` : ""} ·{" "}
                  {Number(request.number_of_days)} {Number(request.number_of_days) === 1 ? "day" : "days"}
                </CardDescription>
              </div>
              {request.can_act ? (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    className="gap-1 bg-emerald-600 text-white hover:bg-emerald-700"
                    onClick={() => {
                      setRemarks("")
                      setDecision({ request, status: "approved" })
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                    onClick={() => {
                      setRemarks("")
                      setDecision({ request, status: "rejected" })
                    }}
                  >
                    <XCircle className="h-4 w-4" /> Reject
                  </Button>
                </div>
              ) : (
                <Badge variant="outline" className="capitalize">
                  Leave {request.status}
                </Badge>
              )}
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-semibold text-muted-foreground">Reason</p>
                <p className="text-sm">{request.reason}</p>
              </div>
              <ApprovalSteps steps={request.approvals} status={request.status} />
            </CardContent>
          </Card>
        ))
      )}

      <Dialog open={!!decision} onOpenChange={(open) => !open && setDecision(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{decision?.status === "approved" ? "Approve leave" : "Reject leave"}</DialogTitle>
            <DialogDescription>
              {decision?.status === "approved"
                ? "Confirm that you approve this leave."
                : "Rejecting ends the request. Tell the applicant why."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="approval-remarks">
              Remarks {decision?.status === "rejected" ? <span className="text-red-500">*</span> : "(optional)"}
            </Label>
            <Textarea id="approval-remarks" maxLength={200} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDecision(null)} disabled={isSaving}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={isSaving || remarksMissing}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {decision?.status === "approved" ? "Approve" : "Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

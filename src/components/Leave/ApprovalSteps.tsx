import { CheckCircle2, Circle, Clock, XCircle } from "lucide-react"
import type { LeaveApprovalStep } from "@/types/leave"

/** One line saying where a request stands, e.g. "Waiting for John Patel (2 of 3)". */
export function approvalSummary(steps: LeaveApprovalStep[] | undefined, status: string) {
  if (!steps || steps.length === 0) return ""
  const rejected = steps.find((s) => s.status === "rejected")
  if (rejected) return `Rejected by ${rejected.actioned_by_name || rejected.approver_name}`
  const approved = steps.filter((s) => s.status === "approved").length
  const only = steps.length === 1 ? steps[0] : null
  if (status !== "pending") {
    if (!only) return `${approved} of ${steps.length} approved`
    return only.status === "approved" ? `Approved by ${only.actioned_by_name || only.approver_name}` : ""
  }
  const next = steps.find((s) => s.status === "pending")
  if (!next) return ""
  return only ? `Waiting for ${next.approver_name}` : `Waiting for ${next.approver_name} (${next.step_order} of ${steps.length})`
}

/** The approvers of one leave request in order, with each decision. */
export default function ApprovalSteps({ steps, status }: { steps?: LeaveApprovalStep[]; status: string }) {
  if (!steps || steps.length === 0) return null
  const waiting = status === "pending" ? steps.find((s) => s.status !== "approved")?.step_order : null

  return (
    <ol className="space-y-2">
      {steps.map((step) => {
        const isWaiting = step.step_order === waiting && step.status === "pending"
        const Icon = step.status === "approved" ? CheckCircle2 : step.status === "rejected" ? XCircle : isWaiting ? Clock : Circle
        const color =
          step.status === "approved"
            ? "text-emerald-600"
            : step.status === "rejected"
              ? "text-red-600"
              : isWaiting
                ? "text-amber-600"
                : "text-gray-300"
        return (
          <li key={step.step_order} className="flex items-start gap-2 text-sm">
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
            <div>
              <p>
                <span className="font-medium">
                  {steps.length > 1 ? `${step.step_order}. ` : ""}
                  {step.approver_name}
                </span>
                {step.approver_designation && <span className="text-muted-foreground"> · {step.approver_designation}</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                {step.status === "pending"
                  ? isWaiting
                    ? "Waiting for approval"
                    : status === "pending"
                      ? "Not yet their turn"
                      : "No decision"
                  : `${step.status === "approved" ? "Approved" : "Rejected"}${
                      step.actioned_at ? ` on ${new Date(step.actioned_at).toLocaleDateString()}` : ""
                    }${step.actioned_by_name ? ` by ${step.actioned_by_name} (admin)` : ""}`}
                {step.remarks ? ` — ${step.remarks}` : ""}
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

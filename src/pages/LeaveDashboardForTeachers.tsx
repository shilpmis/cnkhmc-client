"use client"

import type React from "react"
import { useState, useEffect, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SaralPagination } from "@/components/ui/common/SaralPagination"
import { LeaveApplicationForm } from "@/components/Leave/LeaveApplicationFormData"
import { useToast } from "@/hooks/use-toast"
import type { LeaveApplication, CompOffRequest } from "@/types/leave"
import type { PageMeta } from "@/types/global"
import {
  LeaveBalance,
  useGetLeaveBalancesQuery,
  useLazyGetAllLeavePoliciesForUserQuery,
  useLazyGetStaffsLeaveAppicationQuery,
  useWithdrawLeaveApplicationMutation,
  useGetStaffCompOffRequestsQuery,
  useGetApproversOfStaffQuery,
  useSubmitCompOffRequestMutation,
} from "@/services/LeaveService"
import ApprovalSteps, { approvalSummary } from "@/components/Leave/ApprovalSteps"
import { useAppSelector } from "@/redux/hooks/useAppSelector"
import { useAuth } from "@/redux/hooks/useAuth"
import { UserRole } from "@/types/user"
import { selectActiveAccademicSessionsForSchool, selectAuthState } from "@/redux/slices/authSlice"
import { selectLeavePolicyForUser } from "@/redux/slices/leaveSlice"
import { useTranslation } from "@/redux/hooks/useTranslation"
import { Calendar, Plus, FileText, Clock, CalendarDays, User, RefreshCw, AlertCircle, Award, FileSpreadsheet } from "lucide-react"
import { Label } from "@radix-ui/react-label"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import LeaveReportsPanel from "@/components/Leave/LeaveReportsPanel"

const LeaveDashboardForTeachers: React.FC = () => {
  const { user, hasRole } = useAuth()
  const isAdminOrSuperAdmin = useMemo(() => {
    if (!user) return false
    const roleId = Number(user.role_id)
    const sysRole = String(user.system_role || user.role || "").toUpperCase()
    const roleStr = String(user.role || "").toLowerCase()
    return (
      hasRole(UserRole.SUPER_ADMIN) ||
      hasRole(UserRole.ADMIN) ||
      hasRole(UserRole.ORG_ADMIN) ||
      hasRole(UserRole.DEVELOPER) ||
      hasRole(UserRole.PRINCIPAL) ||
      hasRole(UserRole.HEAD_TEACHER) ||
      [1, 2, 3, 5, 7, 8, 11].includes(roleId) ||
      ["ADMIN", "SUPER_ADMIN", "PRINCIPAL", "ORG_ADMIN", "DEVELOPER", "HEAD_TEACHER", "IT_ADMIN"].includes(sysRole) ||
      roleStr.includes("admin") ||
      roleStr.includes("super") ||
      roleStr.includes("principal") ||
      roleStr.includes("dev")
    )
  }, [user, hasRole])

  const authState = useAppSelector(selectAuthState)
  const { data: myApprovers = [] } = useGetApproversOfStaffQuery(
    { staff_id: authState.user?.staff_id || 0 },
    { skip: !authState.user?.staff_id, refetchOnMountOrArgChange: true },
  )
  const CurrentAcademicSessionForSchool = useAppSelector(selectActiveAccademicSessionsForSchool)
  const leavePolicyForUser = useAppSelector(selectLeavePolicyForUser)

  const [getStaffsLeaveApplications, { data: StaffsLeaveApplications, isLoading: isTeacherLeaveApplicationLoading }] =
    useLazyGetStaffsLeaveAppicationQuery()

  const [getAllLeavePoliciesForUser] = useLazyGetAllLeavePoliciesForUserQuery()

  const {
    data: leaveBalances,
    isLoading: isLeaveBalancesLoading,
    isFetching: isLeaveBalancesFetching,
    refetch: refetchLeaveBalances,
    error: leaveBalancesError,
  } = useGetLeaveBalancesQuery(
    {
      staff_id: authState.user?.staff_id || 0,
      academic_session_id: CurrentAcademicSessionForSchool?.id || 0,
    },
    {
      skip: !authState.user?.staff_id || !CurrentAcademicSessionForSchool?.id,
    },
  )

  const [leaveApplications, setLeaveApplications] = useState<{
    applications: LeaveApplication[]
    page: PageMeta
  } | null>(null)

  const [DialogForLeaveApplication, setDialogForLeaveApplication] = useState<{
    isOpen: boolean
    type: "create" | "edit"
    application: LeaveApplication | null
  }>({ isOpen: false, application: null, type: "create" })

  const [isLeaveDetailDialogOpen, setIsLeaveDetailDialogOpen] = useState(false)
  const [selectedLeave, setSelectedLeave] = useState<LeaveApplication | null>(null)
  const [statusFilter, setStatusFilter] = useState<"pending" | "approved" | "rejected" | "cancelled" | "all">("pending")
  const [activeTab, setActiveTab] = useState("balance")
  const [isRefreshing, setIsRefreshing] = useState(false)

  const { toast } = useToast()
  const { t } = useTranslation()

  // Add these new states for the withdraw dialog
  const [isWithdrawDialogOpen, setIsWithdrawDialogOpen] = useState(false)
  const [withdrawRemarks, setWithdrawRemarks] = useState("")
  const [leaveToWithdraw, setLeaveToWithdraw] = useState<LeaveApplication | null>(null)

  // Add the mutation hook
  const [withdrawLeaveApplication, { isLoading: isWithdrawing }] = useWithdrawLeaveApplicationMutation()

  // Comp Off States & Hooks
  const [isCompOffDialogOpen, setIsCompOffDialogOpen] = useState(false)
  const [compOffForm, setCompOffForm] = useState({
    worked_date: "",
    day_type: "full_day" as "full_day" | "half_day",
    reason: "",
    description: "",
  })

  const {
    data: compOffData,
    isLoading: isCompOffLoading,
    refetch: refetchCompOff,
  } = useGetStaffCompOffRequestsQuery(
    { staff_id: authState.user?.staff_id || 0 },
    { skip: !authState.user?.staff_id }
  )

  const [submitCompOff, { isLoading: isSubmittingCompOff }] = useSubmitCompOffRequestMutation()

  const handleCompOffSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!compOffForm.worked_date || !compOffForm.reason.trim()) {
      toast({
        variant: "destructive",
        title: "Validation Error",
        description: "Please fill in worked date and reason.",
      })
      return
    }

    const todayStr = new Date().toISOString().split("T")[0]
    if (compOffForm.worked_date > todayStr) {
      toast({
        variant: "destructive",
        title: "Invalid Date",
        description: "Comp Off can only be requested for past or current dates.",
      })
      return
    }

    try {
      const res = await submitCompOff({
        worked_date: compOffForm.worked_date,
        day_type: compOffForm.day_type,
        reason: compOffForm.reason.trim(),
        description: compOffForm.description.trim() || undefined,
        staff_id: authState.user?.staff_id || undefined,
        academic_year: CurrentAcademicSessionForSchool?.id,
      }).unwrap()

      toast({
        title: "Comp Off Claim Submitted",
        description: res.message || "Your Comp Off claim has been submitted for approval.",
      })

      setIsCompOffDialogOpen(false)
      setCompOffForm({ worked_date: "", day_type: "full_day", reason: "", description: "" })
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Submission Failed",
        description: err?.data?.message || err?.message || "Failed to submit Comp Off request.",
      })
    }
  }

  // Format date like "22 Sep 2026"
  const formatDate = (dateString: string) => {
    if (!dateString) return ""
    const cleanStr = dateString.split("T")[0]
    const parts = cleanStr.split("-")
    if (parts.length === 3) {
      const year = parts[0]
      const monthIndex = parseInt(parts[1], 10) - 1
      const day = parseInt(parts[2], 10)
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
      if (monthIndex >= 0 && monthIndex < 12 && !isNaN(day)) {
        return `${day} ${monthNames[monthIndex]} ${year}`
      }
    }
    const date = new Date(dateString)
    if (isNaN(date.getTime())) return dateString
    const day = date.getDate()
    const month = date.toLocaleDateString("en-US", { month: "short" })
    const year = date.getFullYear()
    return `${day} ${month} ${year}`
  }

  const handleDialog = (type: "create" | "edit", application: LeaveApplication | null) => {
    if (type === "create") {
      setDialogForLeaveApplication({
        application: null,
        type: "create",
        isOpen: true,
      })
    } else {
      setDialogForLeaveApplication({
        application: application,
        type: "edit",
        isOpen: true,
      })
    }
  }

  const handleViewLeaveDetail = (leave: LeaveApplication) => {
    setSelectedLeave(leave)
    setIsLeaveDetailDialogOpen(true)
  }

  const handleWithdrawLeave = (leave: LeaveApplication) => {
    setLeaveToWithdraw(leave)
    setWithdrawRemarks("")
    setIsWithdrawDialogOpen(true)
  }

  // Add a new function to submit the withdrawal
  const submitWithdrawLeave = async () => {
    if (!leaveToWithdraw || !withdrawRemarks.trim()) {
      toast({
        variant: "destructive",
        title: t("remarks_required"),
        description: t("please_provide_remarks_for_withdrawing_the_leave"),
      })
      return
    }

    try {
      const response = await withdrawLeaveApplication({
        application_id: leaveToWithdraw.uuid,
        remarks: withdrawRemarks.trim()
      }).unwrap()

      toast({
        title: t("leave_withdrawn"),
        description: response.message || t("leave_application_withdrawn_successfully"),
      })

      setIsWithdrawDialogOpen(false)
      
      // Refresh the applications list
      if (authState.user?.staff_id) {
        getStaffsLeaveApplications({
          page: 1,
          status: statusFilter,
          staff_id: authState.user.staff_id,
          academic_session_id: CurrentAcademicSessionForSchool!.id,
        })
      }
    } catch (error) {
      console.error("Error withdrawing leave:", error)
      toast({
        variant: "destructive",
        title: t("error_withdrawing_leave"),
        description: t("please_try_again_later"),
      })
    }
  }

  // Check if date is today or in the past
  const isDateTodayOrPast = (dateString: string) => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const date = new Date(dateString)
    date.setHours(0, 0, 0, 0)
    return date <= today
  }

  function handleCloseDialog() {
    setDialogForLeaveApplication({
      application: null,
      type: "create",
      isOpen: false,
    })
  }

  const onSucessesfullApplication = (application: LeaveApplication) => {
    if (DialogForLeaveApplication.type === "create" && authState.user?.staff_id) {
      getStaffsLeaveApplications({
        page: 1,
        status: "pending",
        staff_id: authState.user.staff_id,
        academic_session_id: CurrentAcademicSessionForSchool!.id,
      })
    } else {
      setLeaveApplications({
        applications: leaveApplications!.applications.map((app) => {
          if (app.id === application.id) {
            return application
          }
          return app
        }),
        page: leaveApplications!.page,
      })
    }
    handleCloseDialog()
  }

  const handleStatusFilterChange = (value: "pending" | "approved" | "rejected" | "cancelled" | "all") => {
    setStatusFilter(value)
    if (authState.user?.staff_id) {
      getStaffsLeaveApplications({
        page: 1,
        status: value,
        staff_id: authState.user.staff_id,
        academic_session_id: CurrentAcademicSessionForSchool!.id,
      })
    }
  }

  const handlePageChange = (page: number) => {
    if (authState.user?.staff_id)
      getStaffsLeaveApplications({
        page: page,
        status: statusFilter,
        academic_session_id: CurrentAcademicSessionForSchool!.id,
        staff_id: authState.user!.staff_id,
      })
  }

  const refreshData = async () => {
    setIsRefreshing(true)
    try {
      if (authState.user?.staff_id && CurrentAcademicSessionForSchool?.id) {
        await getStaffsLeaveApplications({
          page: 1,
          status: statusFilter,
          staff_id: authState.user.staff_id,
          academic_session_id: CurrentAcademicSessionForSchool.id,
        })

        await getAllLeavePoliciesForUser({
          academic_session_id: CurrentAcademicSessionForSchool.id,
        })

        // Refresh leave balances
        await refetchLeaveBalances()
      }
      toast({
        title: "Data refreshed",
        description: "Leave information has been refreshed.",
      })
    } catch (error) {
      console.error("Error refreshing data:", error)
      toast({
        variant: "destructive",
        title: "Error refreshing data",
        description: "Please try again later.",
      })
    } finally {
      setIsRefreshing(false)
    }
  }

  // Get status badge variant
  const getStatusBadgeVariant = (status: string): "default" | "secondary" | "destructive" | "outline" => {
    switch (status) {
      case "approved":
        return "default"
      case "rejected":
        return "destructive"
      case "pending":
        return "secondary"
      default:
        return "outline"
    }
  }

  useEffect(() => {
    // Fetch leave status and applications from API
    if (!leaveApplications && authState.user?.staff_id && CurrentAcademicSessionForSchool?.id) {
      getStaffsLeaveApplications({
        page: 1,
        status: statusFilter,
        staff_id: authState.user.staff_id,
        academic_session_id: CurrentAcademicSessionForSchool.id,
      })
    }

    if (authState.user?.staff_id && CurrentAcademicSessionForSchool?.id) {
      getAllLeavePoliciesForUser({
        academic_session_id: CurrentAcademicSessionForSchool.id,
      })
    }
  }, [
    leaveApplications,
    authState.user?.staff_id,
    getStaffsLeaveApplications,
    statusFilter,
    leavePolicyForUser,
    getAllLeavePoliciesForUser,
    CurrentAcademicSessionForSchool,
  ])

  useEffect(() => {
    if (StaffsLeaveApplications)
      setLeaveApplications({
        applications: StaffsLeaveApplications.data,
        page: StaffsLeaveApplications.page,
      })
  }, [StaffsLeaveApplications])

  // Generate random colors for leave types
  const getLeaveTypeColor = (id?: number) => {
    if (id === undefined) return "bg-gray-500" // Default color for undefined IDs

    const colors = [
      "bg-blue-500",
      "bg-red-500",
      "bg-green-500",
      "bg-purple-500",
      "bg-yellow-500",
      "bg-pink-500",
      "bg-indigo-500",
      "bg-teal-500",
    ]
    return colors[id % colors.length]
  }

  return (
    <>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-2xl font-bold">{t("leaves")}</h2>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={refreshData}
            disabled={isRefreshing}
            className="flex items-center gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
            {isRefreshing ? t("refreshing") : t("refresh")}
          </Button>
          <Button onClick={() => handleDialog("create", null)}>
            <Plus className="mr-2 h-4 w-4" /> {t("apply_leave")}
          </Button>
        </div>
      </div>

      {myApprovers.length > 0 && (
        <p className="mb-4 rounded-md border bg-muted/30 px-3 py-2 text-sm">
          <span className="font-medium">Your leave requests go to: </span>
          {myApprovers.map((a) => a.approver_name).join("  →  ")}
        </p>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className={`grid w-full ${isAdminOrSuperAdmin ? "grid-cols-4" : "grid-cols-3"}`}>
          <TabsTrigger value="balance" className="flex items-center">
            <Calendar className="mr-2 h-4 w-4" /> {t("leave_balance")}
          </TabsTrigger>
          <TabsTrigger value="history" className="flex items-center">
            <FileText className="mr-2 h-4 w-4" /> {t("leave_history")}
          </TabsTrigger>
          <TabsTrigger value="compoff" className="flex items-center">
            <Award className="mr-2 h-4 w-4 text-amber-500" /> Comp Off
          </TabsTrigger>
          {isAdminOrSuperAdmin && (
            <TabsTrigger value="reports" className="flex items-center gap-1.5">
              <FileSpreadsheet className="h-4 w-4 text-emerald-500" /> Leave Reports & Exports
            </TabsTrigger>
          )}
        </TabsList>

        {/* Leave Balance Tab */}
        <TabsContent value="balance" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-primary" />
                {t("leave_balance")}
              </CardTitle>
              <CardDescription>{t("view_your_leave_balance_and_usage")}</CardDescription>
            </CardHeader>
            <CardContent>
              {isLeaveBalancesLoading || isLeaveBalancesFetching ? (
                <div className="text-center py-8 text-muted-foreground">{t("loading_leave_balances")}</div>
              ) : leaveBalancesError ? (
                <div className="text-center py-8 text-destructive">
                  {t("error_loading_leave_balances")}
                  <Button variant="outline" size="sm" onClick={() => refetchLeaveBalances()} className="ml-2">
                    {t("try_again")}
                  </Button>
                </div>
              ) : leaveBalances && leaveBalances.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {leaveBalances.map((balanceData, index) => {
                    // Extract policy and balance from the response
                    const { policy, balance } = balanceData;
                    
                    // Handle cases where balance might be incomplete
                    const totalLeaves = typeof balance.total_leaves === 'string' 
                      ? parseFloat(balance.total_leaves) 
                      : Number(balance.total_leaves) || 0;
                      
                    const usedLeaves = typeof balance.used_leaves === 'string' 
                      ? parseFloat(balance.used_leaves) 
                      : Number(balance.used_leaves) || 0;
                      
                    const pendingLeaves = typeof balance.pending_leaves === 'string' 
                      ? parseFloat(balance.pending_leaves) 
                      : Number(balance.pending_leaves) || 0;
                      
                    const availableBalance = typeof balance.available_balance === 'string' 
                      ? parseFloat(balance.available_balance) 
                      : Number(balance.available_balance) || 0;

                    const carriedForward = typeof balance.carried_forward === 'string'
                      ? parseFloat(balance.carried_forward)
                      : Number(balance.carried_forward) || 0;
                      
                    // Calculate usage percentage
                    const usagePercentage = totalLeaves > 0 
                      ? (usedLeaves / totalLeaves) * 100 
                      : 0;
                      
                    // Get color for leave type
                    const leaveTypeColor = getLeaveTypeColor(policy.leave_type_id);

                    return (
                      <Card key={`${policy.id}-${index}`} className="border shadow-sm">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center">
                              <div className={`w-3 h-3 rounded-full ${leaveTypeColor} mr-2`}></div>
                              <h4 className="font-medium">{policy.leave_type_name}</h4>
                            </div>
                            <Badge variant="outline">
                              {availableBalance} / {totalLeaves}
                            </Badge>
                          </div>
                          <Progress value={usagePercentage} className="h-2" />
                          
                          {/* Replace used/remaining with max consecutive days */}
                          <div className="flex justify-between mt-2 text-sm">
                            <div className="flex items-center">
                              <CalendarDays className="h-4 w-4 mr-1 text-muted-foreground" />
                              <span>
                                <span className="font-medium">{t("max_consecutive")}: </span>
                                <span className="text-primary font-semibold">{policy.max_consecutive_days} {t("days")}</span>
                              </span>
                            </div>
                          </div>
                          
                          {/* Keep pending leaves display */}
                          {pendingLeaves > 0 && (
                            <div className="flex justify-start mt-1 text-sm text-amber-500">
                              <span>
                                {t("pending")}: {pendingLeaves}
                              </span>
                            </div>
                          )}
                          
                          {/* Only show carried forward info, removing redundant consecutive days */}
                          <div className="mt-3 text-xs text-muted-foreground">
                            {Boolean(policy.can_carry_forward) && carriedForward > 0 && (
                              <div className="flex items-center">
                                <Clock className="h-3 w-3 mr-1" />
                                <span>
                                  {t("carried_forward")}: {carriedForward} {t("days")}
                                </span>
                              </div>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">{t("no_leave_balances_found")}</div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Leave History Tab */}
        <TabsContent value="history" className="space-y-6 mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" />
                  {t("leave_history")}
                </CardTitle>
                <CardDescription>{t("view_your_leave_requests_and_status")}</CardDescription>
              </div>
              <Select value={statusFilter} onValueChange={handleStatusFilterChange}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder={t("filter_by_status")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("all")}</SelectItem>
                  <SelectItem value="pending">{t("pending")}</SelectItem>
                  <SelectItem value="approved">{t("approved")}</SelectItem>
                  <SelectItem value="rejected">{t("rejected")}</SelectItem>
                  <SelectItem value="cancelled">{t("cancelled")}</SelectItem>
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent>
              {leaveApplications && leaveApplications.applications.length > 0 ? (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("leave_type")}</TableHead>
                        <TableHead>{t("duration")}</TableHead>
                        <TableHead>{t("status")}</TableHead>
                        <TableHead className="text-right">{t("actions")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {leaveApplications.applications.map((application) => {
                        const leaveTypeColor = application.leave_type_id
                          ? getLeaveTypeColor(application.leave_type_id)
                          : "bg-gray-500"
                        return (
                          <TableRow
                            key={application.id}
                            className="cursor-pointer"
                            onClick={() => handleViewLeaveDetail(application)}
                          >
                            <TableCell>
                              <div className="flex items-center">
                                <div className={`w-3 h-3 rounded-full ${leaveTypeColor} mr-2`}></div>
                                <span>
                                  {application.leave_type_name
                                    ? application.leave_type_name
                                    : "Unknown Leave Type"}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell>
                              {formatDate(application.from_date)} - {formatDate(application.to_date)}
                            </TableCell>
                            <TableCell>
                              <Badge variant={getStatusBadgeVariant(application.status)} className="capitalize">
                                {application.status ? application.status.charAt(0).toUpperCase() + application.status.slice(1) : ""}
                              </Badge>
                              {!!application.approvals?.length && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {approvalSummary(application.approvals, application.status)}
                                </p>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleViewLeaveDetail(application)
                                  }}
                                >
                                  {t("view")}
                                </Button>
                                {application.status === "pending" && (
                                  <>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleDialog("edit", application)
                                      }}
                                      disabled={isDateTodayOrPast(application.from_date)}
                                      title={
                                        isDateTodayOrPast(application.from_date)
                                          ? t("cannot_edit_current_or_past_leave")
                                          : ""
                                      }
                                    >
                                      {t("edit")}
                                    </Button>
                                    <Button
                                      variant="destructive"
                                      size="sm"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleWithdrawLeave(application)
                                      }}
                                      disabled={isDateTodayOrPast(application.from_date)}
                                      title={
                                        isDateTodayOrPast(application.from_date)
                                          ? t("cannot_withdraw_current_or_past_leave")
                                          : ""
                                      }
                                    >
                                      {t("withdraw")}
                                    </Button>
                                  </>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                  {leaveApplications?.page && (
                    <div className="mt-4">
                      <SaralPagination
                        onPageChange={handlePageChange}
                        currentPage={leaveApplications.page.current_page}
                        totalPages={leaveApplications.page.last_page}
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  {isTeacherLeaveApplicationLoading
                    ? t("loading_leave_applications")
                    : t("no_leave_applications_found")}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Comp Off Tab */}
        <TabsContent value="compoff" className="space-y-6 mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <div>
                <CardTitle className="flex items-center gap-2 text-xl font-bold">
                  <Award className="h-5 w-5 text-amber-500" />
                  Compensatory Off (Comp Off)
                </CardTitle>
                <CardDescription>
                  Log work performed on college holidays or Sundays to claim compensatory leave credits.
                </CardDescription>
              </div>
              <Button onClick={() => setIsCompOffDialogOpen(true)} className="bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-2">
                <Plus className="h-4 w-4" /> Request Comp Off
              </Button>
            </CardHeader>
            <CardContent>
              {isCompOffLoading ? (
                <div className="text-center py-8 text-muted-foreground">Loading Comp Off claims...</div>
              ) : compOffData && compOffData.data && compOffData.data.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Worked Date</TableHead>
                      <TableHead>Day Type</TableHead>
                      <TableHead>Credited Days</TableHead>
                      <TableHead>Reason / Event</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Admin Remarks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {compOffData.data.map((req: CompOffRequest) => (
                      <TableRow key={req.id}>
                        <TableCell className="font-medium">{formatDate(req.worked_date)}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize">
                            {req.day_type === "half_day" ? "Half Day" : "Full Day"}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-semibold text-amber-600">+{req.credited_days} Day(s)</TableCell>
                        <TableCell className="font-medium">{req.reason}</TableCell>
                        <TableCell className="text-muted-foreground max-w-[200px] truncate">
                          {req.description || "N/A"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              req.status === "approved"
                                ? "default"
                                : req.status === "rejected"
                                ? "destructive"
                                : "secondary"
                            }
                            className="capitalize"
                          >
                            {req.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {req.admin_remarks || "-"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <div className="text-center py-12 border border-dashed rounded-lg bg-muted/20">
                  <Award className="h-12 w-12 text-amber-500 mx-auto mb-3" />
                  <p className="font-semibold text-lg text-foreground mb-1">No Comp Off claims submitted yet</p>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    Have you worked on a college holiday or Sunday? You can request your Comp Off leave credits using the button above.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {isAdminOrSuperAdmin && (
          <TabsContent value="reports" className="space-y-6 mt-6">
            <LeaveReportsPanel />
          </TabsContent>
        )}
      </Tabs>

      {/* Request Comp Off Dialog */}
      <Dialog open={isCompOffDialogOpen} onOpenChange={setIsCompOffDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-500" />
              Request Compensatory Off (Comp Off)
            </DialogTitle>
            <DialogDescription>
              Submit details of the holiday/Sunday worked to receive Comp Off credit upon admin approval.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCompOffSubmit} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="worked_date">
                Worked Date <span className="text-destructive">*</span>
              </Label>
              <Input
                id="worked_date"
                type="date"
                max={new Date().toISOString().split("T")[0]}
                value={compOffForm.worked_date}
                onChange={(e) => setCompOffForm({ ...compOffForm, worked_date: e.target.value })}
                required
              />
              <p className="text-xs text-muted-foreground">Only past or current dates (holidays/Sundays) can be selected.</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="day_type">
                Day Type <span className="text-destructive">*</span>
              </Label>
              <Select
                value={compOffForm.day_type}
                onValueChange={(val: "full_day" | "half_day") => setCompOffForm({ ...compOffForm, day_type: val })}
              >
                <SelectTrigger id="day_type">
                  <SelectValue placeholder="Select day type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="full_day">Full Day (1.0 Day Credit)</SelectItem>
                  <SelectItem value="half_day">Half Day (0.5 Day Credit)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="reason">
                Reason / Event Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="reason"
                type="text"
                placeholder="e.g. Sunday Practical Exam Duty / Annual Function Setup"
                value={compOffForm.reason}
                onChange={(e) => setCompOffForm({ ...compOffForm, reason: e.target.value })}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Detailed Description / Remarks (Optional)</Label>
              <Textarea
                id="description"
                placeholder="Provide additional details regarding duties performed..."
                value={compOffForm.description}
                onChange={(e) => setCompOffForm({ ...compOffForm, description: e.target.value })}
                className="min-h-[80px]"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsCompOffDialogOpen(false)} disabled={isSubmittingCompOff}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmittingCompOff} className="bg-amber-600 hover:bg-amber-700 text-white">
                {isSubmittingCompOff ? (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  "Submit Comp Off Claim"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Apply/Edit Leave Dialog */}
      <Dialog
        open={DialogForLeaveApplication.isOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDialogForLeaveApplication({
              application: null,
              type: "create",
              isOpen: false,
            })
          }
        }}
      >
        <DialogContent className="sm:max-w-[425px] lg:h-[600px] overflow-auto">
          <DialogHeader>
            <DialogTitle>
              {DialogForLeaveApplication.type === "edit" ? t("edit_leave_application") : t("apply_for_leave")}
            </DialogTitle>
            <DialogDescription>
              {DialogForLeaveApplication.type === "edit"
                ? t("update_your_leave_request_details")
                : t("fill_in_the_details_to.apply_for_leave")}
            </DialogDescription>
          </DialogHeader>
          <LeaveApplicationForm
            initialData={DialogForLeaveApplication.application}
            type={DialogForLeaveApplication.type}
            onCancel={handleCloseDialog}
            onSucessesfullApplication={onSucessesfullApplication}
          />
        </DialogContent>
      </Dialog>

      {/* Leave Detail Dialog */}
      <Dialog open={isLeaveDetailDialogOpen} onOpenChange={setIsLeaveDetailDialogOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>{t("leave_request_details")}</DialogTitle>
            <DialogDescription>{t("detailed_information_about_the_leave_request")}</DialogDescription>
          </DialogHeader>

          {selectedLeave && (
            <div className="space-y-6">
              <div className="flex justify-between items-start">
                <div>
                  <div className="flex items-center">
                    <div
                      className={`w-3 h-3 rounded-full ${selectedLeave.leave_type_id ? getLeaveTypeColor(selectedLeave.leave_type_id) : "bg-gray-500"} mr-2`}
                    ></div>
                    <h3 className="text-lg font-medium">
                      {selectedLeave.leave_type_name ? selectedLeave.leave_type_name : "Unknown Leave Type"}
                    </h3>
                  </div>
                  <p className="text-muted-foreground mt-1">
                    {formatDate(selectedLeave.from_date)} - {formatDate(selectedLeave.to_date)}
                  </p>
                </div>
                <Badge variant={getStatusBadgeVariant(selectedLeave.status)} className="capitalize">
                  {selectedLeave.status ? selectedLeave.status.charAt(0).toUpperCase() + selectedLeave.status.slice(1) : ""}
                </Badge>
              </div>

              <div className="border rounded-lg p-4 bg-muted/30">
                <h4 className="font-medium mb-2">{t("reason")}</h4>
                <p>{selectedLeave.reason}</p>
              </div>

              {!!selectedLeave.approvals?.length && (
                <div>
                  <h4 className="font-medium mb-2">Approvals</h4>
                  <ApprovalSteps steps={selectedLeave.approvals} status={selectedLeave.status} />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h4 className="font-medium mb-2">{t("application_details")}</h4>
                  <div className="space-y-2">
                    <div className="flex items-start">
                      <Clock className="h-4 w-4 mr-2 mt-1 text-muted-foreground" />
                      <div>
                        <p className="text-sm text-muted-foreground">{t("applied_on")}</p>
                        {/* <p>{formatDate(selectedLeave.created_at)}</p> */}
                      </div>
                    </div>
                    <div className="flex items-start">
                      <CalendarDays className="h-4 w-4 mr-2 mt-1 text-muted-foreground" />
                      <div>
                        <p className="text-sm text-muted-foreground">{t("leave_duration")}</p>
                        <p>
                          {formatDate(selectedLeave.from_date)} - {formatDate(selectedLeave.to_date)}
                        </p>
                      </div>
                    </div>
                    {Boolean(selectedLeave.is_half_day) && (
                      <div className="flex items-start">
                        <Clock className="h-4 w-4 mr-2 mt-1 text-muted-foreground" />
                        <div>
                          <p className="text-sm text-muted-foreground">{t("half_day")}</p>
                          <p>
                            {selectedLeave.half_day_type === "first_half"
                              ? t("first_half")
                              : selectedLeave.half_day_type === "second_half"
                              ? t("second_half")
                              : ""}
                          </p>
                        </div>
                      </div>
                    )}
                    {Boolean(selectedLeave.is_hourly_leave) && (
                      <div className="flex items-start">
                        <Clock className="h-4 w-4 mr-2 mt-1 text-muted-foreground" />
                        <div>
                          <p className="text-sm text-muted-foreground">{t("hourly_leave")}</p>
                          <p>
                            {selectedLeave.total_hour} hours
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="font-medium mb-2">{t("leave_balance")}</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">{t("requested_days")}</span>
                      <span className="font-medium">{selectedLeave.number_of_days}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsLeaveDetailDialogOpen(false)}>
              {t("close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Withdraw Leave Dialog */}
      <Dialog open={isWithdrawDialogOpen} onOpenChange={setIsWithdrawDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{t("withdraw_leave_application")}</DialogTitle>
            <DialogDescription>
              {t("are_you_sure_you_want_to_withdraw_this_leave_application")}
            </DialogDescription>
          </DialogHeader>

          {leaveToWithdraw && (
            <div className="bg-muted/50 p-3 rounded-md mb-4">
              <div className="text-sm">
                <p>
                  <span className="font-medium">{t("leave_type")}:</span>{" "}
                  {leaveToWithdraw?.leave_type_name || t("unknown")}
                </p>
                <p>
                  <span className="font-medium">{t("duration")}:</span>{" "}
                  {formatDate(leaveToWithdraw.from_date)} - {formatDate(leaveToWithdraw.to_date)}
                </p>
                <p>
                  <span className="font-medium">{t("days")}:</span>{" "}
                  {leaveToWithdraw.number_of_days}
                </p>
                <p>
                  <span className="font-medium">{t("reason")}:</span>{" "}
                  {leaveToWithdraw.reason || t("not_provided")}
                </p>
              </div>
            </div>
          )}

          <div className="grid gap-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="withdraw-remarks">
                {t("remarks")} <span className="text-destructive">(Required)</span>
              </Label>
              <Textarea
                id="withdraw-remarks"
                value={withdrawRemarks}
                onChange={(e) => setWithdrawRemarks(e.target.value)}
                placeholder={t("please_explain_why_you_are_withdrawing_this_leave")}
                className="min-h-[100px]"
              />
              {!withdrawRemarks.trim() && (
                <p className="text-sm text-destructive">
                  {t("a_reason_is_required_when_withdrawing_a_leave_request")}
                </p>
              )}
            </div>
          </div>

          <DialogFooter className="flex flex-col sm:flex-row gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setIsWithdrawDialogOpen(false)}
              disabled={isWithdrawing}
            >
              {t("cancel")}
            </Button>
            <Button 
              variant="destructive"
              onClick={submitWithdrawLeave}
              disabled={!withdrawRemarks.trim() || isWithdrawing}
            >
              {isWithdrawing ? (
                <>
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                  {t("processing")}
                </>
              ) : (
                t("withdraw")
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export default LeaveDashboardForTeachers

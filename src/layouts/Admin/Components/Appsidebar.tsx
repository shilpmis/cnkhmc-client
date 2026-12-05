import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
} from "@/components/ui/sidebar"
import { ClipboardCheck, Layers,
  Settings,
  UserCheck,
  Users,
  IndianRupee,
  Bed,
  ClipboardList,
  ChevronDown,
  ChevronRight,
  DollarSign,
  BarChart3,
  Calendar,
  FileText,
  CreditCard,
  Briefcase,
  Building2,
  LayoutDashboard,
  Package,
  KeyRound,
  BookOpen,
  ReceiptText,
} from "lucide-react"
import { useGetMyLeaveApprovalsQuery } from "@/services/LeaveService"
import { Link, useLocation } from "react-router-dom"
import { Permission, UserRole } from "@/types/user"
import { useAuth } from "@/redux/hooks/useAuth"
import { useTranslation } from "@/redux/hooks/useTranslation"
import { cn } from "@/lib/utils"
import { useState, useEffect } from "react"
import { useAppSelector } from "@/redux/hooks/useAppSelector"
import { selectActiveAccademicSessionsForSchool, selectAuthState, selectCurrentSchool } from "@/redux/slices/authSlice"
import TeacherService from "@/services/TeacherService"
import { Can } from "@/contexts/AbilityContext"

interface SidebarItem {
  title: string
  url: string
  icon: any
  requiredRole?: UserRole
  requiredPermission?: Permission | Permission[]
  /** Roles that never see this item in the menu, even if they hold the permission */
  hiddenForRoles?: UserRole[]
  onlyForApprovers?: boolean
  /** also shown to a Staff login that has periods in the timetable (e.g. a hospital doctor) */
  alsoForStaffWithPeriods?: boolean
  /** shown to these roles, and to anyone holding requiredPermission */
  alsoForRoles?: UserRole[]
}

const SideBarItems: SidebarItem[] = [
  { title: "teacher_dashboard", url: "/d/teacher/dashboard", icon: LayoutDashboard, requiredRole: UserRole.SCHOOL_TEACHER, alsoForStaffWithPeriods: true },
  { title: "daily_diary", url: "/d/teacher/logs", icon: ClipboardList, requiredPermission: Permission.MARK_ATTENDANCE },
  {
    title: "student",
    url: "/d/students",
    icon: Users,
    requiredPermission: Permission.MANAGE_STUDENTS,
    // individual staff logins (teachers, faculty, HODs) do not get the Student menu
    hiddenForRoles: [UserRole.SCHOOL_TEACHER, UserRole.FACULTY, UserRole.HOD],
  },
  { title: "staff", url: "/d/staff", icon: UserCheck, requiredPermission: Permission.MANAGE_STAFF },
  { title: "subjects", url: "/d/subjects", icon: FileText, requiredPermission: Permission.MANAGE_SUBJECTS },
  { title: "academic_calendar", url: "/d/calendar", icon: Calendar, requiredPermission: Permission.VIEW_DASHBOARD },
  { title: "my_leaves", url: "/d/leave-applications", icon: Bed, requiredPermission: Permission.MARK_LEAVES },
  { title: "leave_management", url: "/d/leaves", icon: Bed, requiredPermission: Permission.MANAGE_LEAVES },
  // shown only to staff who are someone's leave approver
  { title: "Leave Approvals", url: "/d/leave-approvals", icon: ClipboardCheck, onlyForApprovers: true },
  // "attendance_management" (/d/attendance) and "attendance" (/d/mark-attendance) are hidden from the menu;
  // their pages and routes still exist
  {
    title: "lecture_attendance",
    url: "/d/lecture-attendance",
    icon: BookOpen,
    requiredPermission: [Permission.MARK_ATTENDANCE, Permission.MANAGE_ATTENDANCE],
  },
  { title: "payments", url: "/d/pay-fees", icon: IndianRupee, requiredPermission: Permission.PAY_FEES },
  { title: "manage_fees", url: "/d/fee", icon: IndianRupee, requiredPermission: Permission.MANAGE_FEES },
  { title: "fee_receipts", url: "/d/fee-receipts", icon: ReceiptText, requiredPermission: Permission.MANAGE_FEES },
  { title: "admissions", url: "/d/admissions", icon: ClipboardList, requiredPermission: Permission.MANAGE_ADMISSION },
  { title: "hostels", url: "/d/hostels", icon: Building2, requiredPermission: Permission.MANAGE_HOSTEL },
  { title: "timetable", url: "/d/timetable", icon: Calendar, requiredPermission: Permission.MANAGE_TIMETABLE },
  { title: "lesson_plans", url: "/d/curriculum", icon: FileText, requiredPermission: Permission.MANAGE_LESSON_PLAN },
  {
    title: "non_lecture_templates",
    url: "/d/non-lecture-templates",
    icon: Layers,
    // the same people the page's route allows
    requiredPermission: [Permission.MANAGE_SETTINGS, Permission.MANAGE_NON_LECTURE],
    alsoForRoles: [UserRole.ADMIN, UserRole.IT_ADMIN, UserRole.PRINCIPAL, UserRole.HOD],
  },
]

// Payroll items with sub-items
const PayrollItems = {
  title: "payroll",
  icon: DollarSign,
  requiredPermission: Permission.MANAGE_PAYROLL,
  subItems: [
    { title: "payroll_dashboard", url: "/d/payroll/dashboard", icon: BarChart3 },
    { title: "employees", url: "/d/payroll/employee", icon: Briefcase },
    { title: "pay_run", url: "/d/payroll/payrun", icon: Calendar },
    // { title: "salary_components", url: "/d/payroll/salary-components", icon: FileText },
    // { title: "salary_templates", url: "/d/payroll/salary-templates", icon: CreditCard },
  ],
}

const InventoryItems = {
  title: "Inventory (Dead Stock)",
  icon: Package,
  subItems: [
    { title: "Dead Stock Register", url: "/d/inventory/dead-stock", icon: ClipboardList },
    { title: "Departments", url: "/d/inventory/departments", icon: Building2 },
    // Only admin roles give dead stock access to staff
    { title: "Access", url: "/d/inventory/access", icon: KeyRound, adminOnly: true },
  ],
}

const SideBarFooter: SidebarItem[] = [
  { title: "user_management", url: "/d/users", icon: Users, requiredPermission: Permission.MANAGE_USERS },
  { title: "settings", url: "/d/settings", icon: Settings, requiredPermission: Permission.MANAGE_SETTINGS },
]

interface AppSidebarProps {
  isCollapsed: boolean
}

export default function AppSidebar({ isCollapsed }: AppSidebarProps) {
  const { hasPermission, hasRole } = useAuth()
  const { t } = useTranslation()
  const location = useLocation()
  const schoolState = useAppSelector(selectCurrentSchool)
  const [isPayrollExpanded, setIsPayrollExpanded] = useState(false)
  const { data: myApprovals } = useGetMyLeaveApprovalsQuery({ status: "waiting" })
  const activeSession = useAppSelector(selectActiveAccademicSessionsForSchool)
  const isStaffLogin = hasRole(UserRole.STAFF)
  const [staffHasPeriods, setStaffHasPeriods] = useState(false)
  useEffect(() => {
    if (!isStaffLogin || !activeSession?.id) return
    let alive = true
    TeacherService.getMyTimetable(activeSession.id)
      .then((res) => alive && setStaffHasPeriods(Array.isArray(res.data) && res.data.length > 0))
      .catch(() => alive && setStaffHasPeriods(false))
    return () => {
      alive = false
    }
  }, [isStaffLogin, activeSession?.id])

  // Function to check if a menu item is active
  const isActive = (url: string) => {
    return location.pathname === url || location.pathname.startsWith(`${url}/`)
  }

  // Dead stock "Access" is for the roles that give access to others (the server checks the same roles)
  const canManageDeadStockAccess = [UserRole.ADMIN, UserRole.PRINCIPAL, UserRole.SUPER_ADMIN, UserRole.DEVELOPER].some((r) => hasRole(r))
  const inventorySubItems = InventoryItems.subItems.filter((item) => !("adminOnly" in item && item.adminOnly) || canManageDeadStockAccess)
  const inventoryActive = inventorySubItems.some((item) => isActive(item.url))

  // Function to check if any payroll sub-item is active
  const isAnyPayrollItemActive = () => {
    return PayrollItems.subItems.some((item) => isActive(item.url))
  }

  // Toggle payroll accordion
  const togglePayrollAccordion = () => {
    setIsPayrollExpanded(!isPayrollExpanded)
  }

  const canViewManageSection = SideBarFooter.some((item: SidebarItem) => {
    if (hasRole(UserRole.SUPER_ADMIN) || hasRole(UserRole.DEVELOPER)) return true
    if (item.requiredPermission) {
      const perms = Array.isArray(item.requiredPermission) ? item.requiredPermission : [item.requiredPermission]
      if (perms.some((p) => hasPermission(p))) return true
    }
    if (item.requiredRole && hasRole(item.requiredRole)) return true
    return !item.requiredPermission && !item.requiredRole
  })

  // Auto-expand payroll accordion if any of its items is active
  useState(() => {
    if (isAnyPayrollItemActive()) {
      setIsPayrollExpanded(true)
    }
  })

  return (
    <Sidebar variant="sidebar" collapsible="icon">
      <SidebarHeader className="p-2 bg-white rounded-lg">
        <div className="flex items-center justify-center p-2 bg-white rounded-lg">
          {isCollapsed ? (
            <img
              src="/melzo_logo.png"
              alt="Product logo"
              className="w-[70px] h-[70px] rounded-full border-2 border-black p-1 shadow-lg transition-all duration-300 hover:scale-110 hover:shadow-2xl hover:ring-2 hover:ring-orange-500 object-contain bg-white"
            />
          ) : (
            <>
              <img
                src="/melzo_logo.png"
                alt="Product logo"
                className="w-[70px] h-[70px] rounded-full border-2 border-black p-1 shadow-lg transition-all duration-300 hover:scale-110 hover:shadow-2xl hover:ring-2 hover:ring-orange-500 object-contain bg-white"
              />
              <div className="h-16 w-[2px] bg-black mx-2"></div>
              <img
                src={schoolState?.school_logo || "/college-logo.jpeg"}
                alt="School Logo"
                className="w-[70px] h-[70px] rounded-full border-2 border-black p-1 shadow-lg transition-all duration-300 hover:scale-110 hover:shadow-2xl hover:ring-2 hover:ring-orange-500 object-contain bg-white"
              />
            </>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent className="p-2 bg-white rounded-lg">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {SideBarItems.map((item) => {
                if (item.hiddenForRoles?.some((role) => hasRole(role))) return null
                if (item.onlyForApprovers && !myApprovals?.is_approver) return null
                if (hasRole(UserRole.SUPER_ADMIN) || hasRole(UserRole.DEVELOPER)) {
                  // Admin can see everything except maybe things that strictly require ORG_ADMIN if they aren't one.
                  // But usually SUPER_ADMIN should see everything.
                } else {
                  if (item.requiredPermission && !item.alsoForRoles?.some((role) => hasRole(role))) {
                    const perms = Array.isArray(item.requiredPermission)
                      ? item.requiredPermission
                      : [item.requiredPermission]
                    if (!perms.some((p) => hasPermission(p))) {
                      return null
                    }
                  }
                  if (item.requiredRole && !hasRole(item.requiredRole) && !(item.alsoForStaffWithPeriods && staffHasPeriods)) {
                    return null
                  }
                }
                const active = isActive(item.url)
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      className={cn(
                        active && "bg-orange-100 text-orange-700 font-medium",
                        active && "hover:bg-orange-200 hover:text-orange-800",
                      )}
                    >
                    <Link to={item.url}>
                        <item.icon className={cn("mr-2", active && "text-orange-700")} />
                        <span>{t(item.title)}</span>
                        {item.onlyForApprovers && !!myApprovals?.data.length && (
                          <span className="ml-auto rounded-full bg-orange-500 px-1.5 text-[10px] font-semibold text-white">
                            {myApprovals.data.length}
                          </span>
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}

              {/* Payroll Accordion */}
              {(hasRole(UserRole.SUPER_ADMIN) || hasRole(UserRole.DEVELOPER) || !PayrollItems.requiredPermission || hasPermission(PayrollItems.requiredPermission)) && (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    onClick={togglePayrollAccordion}
                    className={cn(
                      isAnyPayrollItemActive() && "bg-orange-100 text-orange-700 font-medium",
                      isAnyPayrollItemActive() && "hover:bg-orange-200 hover:text-orange-800",
                    )}
                    isActive={isAnyPayrollItemActive()}
                  >
                    <PayrollItems.icon className={cn("mr-2", isAnyPayrollItemActive() && "text-orange-700")} />
                    <span>{t(PayrollItems.title)}</span>
                    {isPayrollExpanded ? (
                      <ChevronDown className={cn("ml-auto h-4 w-4", isAnyPayrollItemActive() && "text-orange-700")} />
                    ) : (
                      <ChevronRight className={cn("ml-auto h-4 w-4", isAnyPayrollItemActive() && "text-orange-700")} />
                    )}
                  </SidebarMenuButton>

                  {/* Payroll Sub-items */}
                  {isPayrollExpanded && (
                    <SidebarMenuSub>
                      {PayrollItems.subItems.map((subItem) => {
                        const subActive = isActive(subItem.url)
                        return (
                          <SidebarMenuSubItem key={subItem.title}>
                            <SidebarMenuSubButton
                              asChild
                              isActive={subActive}
                              className={cn(
                                subActive && "bg-orange-100 text-orange-700 font-medium",
                                subActive && "hover:bg-orange-200 hover:text-orange-800",
                              )}
                            >
                              <Link to={subItem.url}>
                                <subItem.icon className={cn("mr-2", subActive && "text-orange-700")} />
                                <span>{t(subItem.title)}</span>
                              </Link>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        )
                      })}
                    </SidebarMenuSub>
                  )}
                </SidebarMenuItem>
              )}

              {/* Inventory Accordion */}
              <Can I="read" a="DeadStock">
                <SidebarMenuItem>
                  <SidebarMenuButton
                    onClick={() => {}} // Could add state for expanded/collapsed
                    className={cn(
                      inventoryActive && "bg-orange-100 text-orange-700 font-medium",
                      inventoryActive && "hover:bg-orange-200 hover:text-orange-800",
                    )}
                    isActive={inventoryActive}
                  >
                    <InventoryItems.icon className={cn("mr-2", inventoryActive && "text-orange-700")} />
                    <span>{t(InventoryItems.title)}</span>
                    <ChevronDown className={cn("ml-auto h-4 w-4", inventoryActive && "text-orange-700")} />
                  </SidebarMenuButton>

                  <SidebarMenuSub>
                    {inventorySubItems.map((subItem) => {
                      const subActive = isActive(subItem.url)
                      return (
                        <SidebarMenuSubItem key={subItem.title}>
                          <SidebarMenuSubButton
                            asChild
                            isActive={subActive}
                            className={cn(
                              subActive && "bg-orange-100 text-orange-700 font-medium",
                              subActive && "hover:bg-orange-200 hover:text-orange-800",
                            )}
                          >
                            <Link to={subItem.url}>
                              <subItem.icon className={cn("mr-2", subActive && "text-orange-700")} />
                              <span>{t(subItem.title)}</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      )
                    })}
                  </SidebarMenuSub>
                </SidebarMenuItem>
              </Can>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      {canViewManageSection && (
        <SidebarFooter className="p-2 bg-white rounded-lg">
          <SidebarGroup>
            <SidebarGroupLabel>{t("manage")}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {SideBarFooter.map((item: SidebarItem) => {
                  const active = isActive(item.url)
                  const content = (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        className={cn(
                          active && "bg-orange-100 text-orange-700 font-medium",
                          active && "hover:bg-orange-200 hover:text-orange-800",
                        )}
                      >
                        <Link to={item.url}>
                          <item.icon className={cn("mr-2", active && "text-orange-700")} />
                          <span>{t(item.title)}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                  if (item.title === "settings") {
                    // Role or permission template (System Settings); "manage all" users pass through Can
                    return hasPermission(Permission.MANAGE_SETTINGS)
                      ? content
                      : <Can I="read" a="SystemSettings" key={item.title}>{content}</Can>
                  }
                  if (hasRole(UserRole.SUPER_ADMIN) || hasRole(UserRole.DEVELOPER)) {
                    // Show all footer items to super admin
                  } else {
                    if (item.requiredPermission) {
                      const perms = Array.isArray(item.requiredPermission)
                        ? item.requiredPermission
                        : [item.requiredPermission]
                      if (!perms.some((p) => hasPermission(p))) {
                        return null
                      }
                    }
                    if (item.requiredRole && !hasRole(item.requiredRole)) {
                      return null
                    }
                  }
                  return content
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarFooter>
      )}
    </Sidebar>
  )
}

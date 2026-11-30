import { StaffType, StaffRole } from "./staff";

export interface LeaveRequest {
  id: string;
  userId: string;
  userName: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  type: "sick" | "vacation" | "personal";
  leaveType: "sick" | "vacation" | "personal";
  createdAt: string;
  updatedAt: string;
}

export interface LeaveRequestFormData {
  startDate: string;
  endDate: string;
  reason: string;
  leaveTypes: ("sick" | "vacation" | "personal")[];
}

export interface LeaveType {
  id: number;
  school_id: number;
  academic_session_id: number;
  leave_type_name: string;
  is_paid: boolean;
  affects_payroll: boolean;
  requires_proof: boolean;
  is_active: boolean;
}

export interface LeavePolicy {
  id: number;
  academic_session_id?: number;
  academic_year?: number;
  staff_role_id?: number | null;
  leave_type_id: number;
  annual_quota: number;
  can_carry_forward: boolean;
  max_carry_forward_days: number;
  max_consecutive_days: number;
  requires_approval: number | boolean;
  approval_hierarchy?: Object;
  deduction_rules?: Object;
  applicable_staff_type?: string | null;
  staff_role?: StaffRole;
  leave_type: LeaveType;
  balance?: {
    total_leaves: number;
    used_leaves: number;
    pending_leaves: number;
    available_balance: number;
  };
}

export interface LeaveApprovalStep {
  step_order: number
  approver_staff_id: number
  approver_name: string
  approver_designation: string
  status: "pending" | "approved" | "rejected"
  remarks: string | null
  actioned_at: string | null
  /** set when an admin decided in the approver's place */
  actioned_by_name: string | null
}

export interface LeaveApprover {
  step_order: number
  approver_staff_id: number
  approver_name: string
  approver_designation: string
  has_login: boolean
}

export interface ApprovalTreeStaff {
  id: number
  name: string
  employee_code: string | null
  designation: string
  department: string
  has_login: boolean
  /** who approves this person's leave; null at the top of a tree or when not placed */
  approver_id: number | null
}

export interface MyLeaveApproval {
  id: number
  uuid: string
  academic_session_id: number
  from_date: string
  to_date: string
  number_of_days: string
  reason: string
  status: "pending" | "approved" | "rejected" | "cancelled"
  leave_type_name: string
  staff_id: number
  first_name: string
  middle_name: string | null
  last_name: string
  my_decision: "pending" | "approved" | "rejected"
  approvals: LeaveApprovalStep[]
  can_act: boolean
}

export interface LeaveApplication {
  /** approval steps, when the staff member has assigned approvers */
  approvals?: LeaveApprovalStep[]
  /** false when the request waits for someone else; undefined without assigned approvers */
  can_act?: boolean
   uuid: string,
   leave_type_id: number,
   approved_by: number |null,
   from_date: string,
   to_date: string,
   number_of_days: string,
   remarks: string |null,
   is_half_day: boolean,
   half_day_type: "first_half" | "second_half" | "none";
   is_hourly_leave: boolean;
   total_hour: string | null;
   reason: string,
   status: "pending" | "approved" | "rejected" | "cancelled";
   id: number,
   academic_session_id: number,
   school_id: number,
   role: string,
   is_teaching_role: boolean,
   permissions: string,
   working_hours: number,
   created_at: string,
   updated_at: string,
   leave_type_name: string,
   staff_id: number,
   first_name: string,
   middle_name: string | null,
   last_name: string,
   email: string
}

export interface CompOffRequest {
  id: number;
  uuid: string;
  staff_id: number;
  school_id: number;
  academic_year: number;
  worked_date: string;
  day_type: "full_day" | "half_day";
  credited_days: number;
  reason: string;
  description?: string | null;
  status: "pending" | "approved" | "rejected";
  approved_by?: number | null;
  approved_at?: string | null;
  admin_remarks?: string | null;
  created_at: string;
  updated_at: string;
  staff?: StaffType;
  approved_by_user?: {
    id: number;
    first_name: string;
    last_name: string;
  };
}

export interface CreateCompOffPayload {
  worked_date: string;
  day_type: "full_day" | "half_day";
  reason: string;
  description?: string;
  academic_year?: number;
  staff_id?: number;
}

export interface ProcessCompOffPayload {
  uuid: string;
  status: "approved" | "rejected";
  admin_remarks?: string;
}

export interface LeaveReportSummaryItem {
  staff_id: number;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  full_name: string;
  employee_id: string;
  role: string;
  staff_type: string;
  staff_category: string;
  designation: string;
  department: string;
  total_leaves_taken: number;
  total_leaves_available: number;
  leave_breakdown: Record<string, { used: number; total: number; available: number }>;
}

export interface LeaveReportSummaryResponse {
  leave_types: { id: number; name: string }[];
  data: LeaveReportSummaryItem[];
}

export interface IndividualTeacherLeaveReportResponse {
  staff: {
    id: number;
    first_name: string;
    middle_name: string | null;
    last_name: string;
    full_name: string;
    employee_id: string;
    department: string;
  };
  balances: any[];
  applications: any[];
  comp_off_requests: any[];
}

export interface CaliberDefinition {
  level: number;
  name: string;
  description: string;
}

export interface LeaveApprovalHierarchyRule {
  id: number;
  school_id: number;
  academic_year: number | null;
  applicant_role_id: number | null;
  approver_role_id: number | null;
  department_id: number | null;
  require_same_department: boolean;
  min_approver_caliber: number;
  priority: number;
  is_active: boolean;
  applicant_role?: { id: number; role: string; is_teaching_role: boolean } | null;
  approver_role?: { id: number; role: string; is_teaching_role: boolean } | null;
  department?: { id: number; name: string; code: string } | null;
}

export interface LeaveApprovalHierarchyResponse {
  rules: LeaveApprovalHierarchyRule[];
  caliber_definitions: CaliberDefinition[];
}

export interface StaffHierarchyMapping {
  id: number;
  employee_code: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  email: string | null;
  designation: string | null;
  staff_role_id: number;
  department_id: number | null;
  caliber_level: number | null;
  reporting_to_staff_id: number | null;
  department_details?: { id: number; name: string; code: string } | null;
  role_type?: { id: number; role: string; is_teaching_role: boolean } | null;
  reporting_manager?: {
    id: number;
    first_name: string;
    middle_name: string | null;
    last_name: string;
    employee_code: string;
    designation: string | null;
    caliber_level: number | null;
    role_type?: { id: number; role: string } | null;
    department_details?: { id: number; name: string } | null;
  } | null;
}

export interface EligibleApprover {
  id: number;
  full_name: string;
  employee_code: string;
  email: string | null;
  designation: string;
  caliber_level: number;
  department_id: number | null;
  department_name: string;
}

export interface UpdateStaffApproverPayload {
  staff_id: number;
  reporting_to_staff_id: number | null;
  caliber_level?: number | null;
}

export interface BulkAssignApproverPayload {
  approver_staff_id: number;
  department_id?: number | string;
  staff_role_id?: number | string;
  staff_ids?: number[];
}


import { useAuth } from "@/redux/hooks/useAuth"
import { useCan } from "@/permissions/useCan"
import type { PolicyAction } from "@/permissions/catalog"
import { UserRole } from "@/types/user"

/** Roles that build non-lecture templates without needing a permission template. */
const MANAGER_ROLES = [
  UserRole.ADMIN,
  UserRole.PRINCIPAL,
  UserRole.IT_ADMIN,
  UserRole.HOD,
  UserRole.SUPER_ADMIN,
  UserRole.DEVELOPER,
]

/**
 * What the signed-in user may change on the Non-Lecture Templates screens. The server applies the same rule
 * (services/non_lecture_access.ts): the role, or a permission template that allows the action on
 * Non-Lecture Templates or System Settings. A view-only user gets false for all three.
 */
export function useNonLecturePermissions() {
  const { hasAnyRole, user } = useAuth()
  const { canByTemplate } = useCan()
  const may = (action: PolicyAction) =>
    hasAnyRole(MANAGER_ROLES) || canByTemplate(action, "NonLecture") || canByTemplate(action, "SystemSettings")

  const canCreate = may("create")
  const canUpdate = may("update")
  const canDelete = may("delete")
  // Teacher accounts (role 6 / 10) are shown only the templates assigned to them, unless they may delete
  // templates (e.g. Super Admin); the server enforces this (visibleNonLectureTemplateIds).
  const onlyAssigned = [6, 10].includes(Number(user?.role_id)) && !canDelete
  return { canCreate, canUpdate, canDelete, viewOnly: !canCreate && !canUpdate && !canDelete, onlyAssigned }
}

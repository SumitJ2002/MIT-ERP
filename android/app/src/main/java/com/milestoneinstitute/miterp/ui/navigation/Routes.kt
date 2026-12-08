package com.milestoneinstitute.miterp.ui.navigation

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.ui.graphics.vector.ImageVector

enum class ErpSection(
    val route: String,
    val label: String,
    val shortLabel: String,
    val icon: ImageVector,
    val group: String,
    val allowedRoles: Set<String>,
) {
    OVERVIEW(
        route = "overview",
        label = "Overview",
        shortLabel = "Home",
        icon = Icons.Outlined.Dashboard,
        group = "Core",
        allowedRoles = setOf("ADMIN", "STAFF", "FACULTY", "STUDENT"),
    ),
    ATTENDANCE(
        route = "attendance",
        label = "Attendance",
        shortLabel = "Attend",
        icon = Icons.Outlined.FactCheck,
        group = "Academic",
        allowedRoles = setOf("ADMIN", "STAFF", "FACULTY", "STUDENT"),
    ),
    BATCHES_SESSIONS(
        route = "batches",
        label = "Batches & Sessions",
        shortLabel = "Batches",
        icon = Icons.Outlined.DateRange,
        group = "Academic",
        allowedRoles = setOf("ADMIN", "STAFF", "FACULTY", "STUDENT"),
    ),
    STUDENTS(
        route = "students",
        label = "Students",
        shortLabel = "Students",
        icon = Icons.Outlined.School,
        group = "Directory",
        allowedRoles = setOf("ADMIN", "STAFF", "FACULTY"),
    ),
    FEES(
        route = "fees",
        label = "Fees & Payments",
        shortLabel = "Fees",
        icon = Icons.Outlined.AccountBalanceWallet,
        group = "Finance",
        allowedRoles = setOf("ADMIN", "STAFF", "STUDENT"),
    ),
    COURSES(
        route = "courses",
        label = "Courses",
        shortLabel = "Courses",
        icon = Icons.Outlined.MenuBook,
        group = "Curriculum",
        allowedRoles = setOf("ADMIN", "STAFF", "FACULTY", "STUDENT"),
    ),
    MODULES(
        route = "modules",
        label = "Modules & Packages",
        shortLabel = "Modules",
        icon = Icons.Outlined.ViewModule,
        group = "Curriculum",
        allowedRoles = setOf("ADMIN", "STAFF", "FACULTY", "STUDENT"),
    ),
    DEPARTMENTS(
        route = "departments",
        label = "Departments",
        shortLabel = "Depts",
        icon = Icons.Outlined.AccountTree,
        group = "Directory",
        allowedRoles = setOf("ADMIN", "STAFF", "FACULTY", "STUDENT"),
    ),
    FACULTY(
        route = "faculty",
        label = "Faculty",
        shortLabel = "Faculty",
        icon = Icons.Outlined.CoPresent,
        group = "Directory",
        allowedRoles = setOf("ADMIN", "STAFF", "FACULTY", "STUDENT"),
    ),
    MANAGING_STAFF(
        route = "staff",
        label = "Managing Staff",
        shortLabel = "Staff",
        icon = Icons.Outlined.Badge,
        group = "Directory",
        allowedRoles = setOf("ADMIN"),
    ),
    NOTICES(
        route = "notices",
        label = "Notices & Events",
        shortLabel = "Notices",
        icon = Icons.Outlined.Campaign,
        group = "Communication",
        allowedRoles = setOf("ADMIN", "STAFF", "FACULTY", "STUDENT"),
    ),
    AUDIT_LOGS(
        route = "audit-logs",
        label = "Audit Logs",
        shortLabel = "Audit",
        icon = Icons.Outlined.HistoryEdu,
        group = "Security",
        allowedRoles = setOf("ADMIN"),
    ),
    PROFILE(
        route = "profile",
        label = "My Profile",
        shortLabel = "Profile",
        icon = Icons.Outlined.Person,
        group = "Account",
        allowedRoles = setOf("ADMIN", "STAFF", "FACULTY", "STUDENT"),
    );

    companion object {
        fun forRole(role: String): List<ErpSection> {
            val normalized = role.uppercase().ifBlank { "STUDENT" }
            return entries.filter { normalized in it.allowedRoles }
        }

        fun bottomTabsForRole(role: String): List<ErpSection> {
            return when (role.uppercase()) {
                "STUDENT" -> listOf(OVERVIEW, ATTENDANCE, FEES, COURSES, PROFILE)
                "FACULTY" -> listOf(OVERVIEW, STUDENTS, ATTENDANCE, COURSES, PROFILE)
                else -> listOf(OVERVIEW, STUDENTS, ATTENDANCE, FEES, PROFILE)
            }
        }

        fun fromRoute(route: String?): ErpSection =
            entries.firstOrNull { it.route == route } ?: OVERVIEW
    }
}

package com.milestoneinstitute.miterp

import com.milestoneinstitute.miterp.core.network.ApiErrorParser
import com.milestoneinstitute.miterp.ui.navigation.ErpSection
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.ConnectException

class ErpCoreUnitTest {

    @Test
    fun studentRoleCannotSeeAdminOnlySections() {
        val allowed = ErpSection.forRole("STUDENT")
        assertFalse(allowed.contains(ErpSection.AUDIT_LOGS))
        assertFalse(allowed.contains(ErpSection.MANAGING_STAFF))
        assertFalse(allowed.contains(ErpSection.STUDENTS))
        assertTrue(allowed.contains(ErpSection.OVERVIEW))
        assertTrue(allowed.contains(ErpSection.ATTENDANCE))
        assertTrue(allowed.contains(ErpSection.FEES))
    }

    @Test
    fun facultyRoleCannotSeeFeesOrAuditLogs() {
        val allowed = ErpSection.forRole("FACULTY")
        assertFalse(allowed.contains(ErpSection.FEES))
        assertFalse(allowed.contains(ErpSection.AUDIT_LOGS))
        assertTrue(allowed.contains(ErpSection.STUDENTS))
        assertTrue(allowed.contains(ErpSection.ATTENDANCE))
    }

    @Test
    fun bottomTabsStayBoundedToFivePerRole() {
        listOf("ADMIN", "STAFF", "FACULTY", "STUDENT").forEach { role ->
            assertEquals(5, ErpSection.bottomTabsForRole(role).size)
        }
    }

    @Test
    fun connectExceptionProducesHelpfulServerMessage() {
        val msg = ApiErrorParser.parse(ConnectException("Failed to connect"))
        assertTrue(msg.contains("Server URL"))
    }
}

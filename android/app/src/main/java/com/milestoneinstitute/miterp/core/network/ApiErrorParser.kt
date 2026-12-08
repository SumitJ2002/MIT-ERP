package com.milestoneinstitute.miterp.core.network

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import retrofit2.HttpException
import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException

object ApiErrorParser {
    private val json = Json { ignoreUnknownKeys = true }

    private val fieldLabels = mapOf(
        "admission_number" to "Admission number",
        "account_username" to "Login username",
        "account_password" to "Login password",
        "new_password" to "New password",
        "confirm_password" to "Password confirmation",
        "current_password" to "Current password",
        "new_username" to "Username",
        "name" to "Name",
        "email" to "Email address",
        "mobile" to "Mobile number",
        "phone" to "Phone number",
        "department" to "Department",
        "course" to "Course",
        "module" to "Module",
        "modules" to "Modules",
        "module_ids" to "Selected modules",
        "package" to "Course package",
        "batch" to "Batch",
        "enrollment" to "Enrollment",
        "enrollment_module" to "Student batch assignment",
        "enrollment_modules" to "Batch student selection",
        "fee_record" to "Fee record",
        "total_fee" to "Total fee",
        "base_fee" to "Base fee",
        "discount_amount" to "Discount amount",
        "amount" to "Payment amount",
        "method" to "Payment method",
        "date" to "Date",
        "starts_at" to "Start time",
        "ends_at" to "End time",
        "start_date" to "Start date",
        "end_date" to "End date",
        "marks_obtained" to "Marks obtained",
        "held_on" to "Assessment date",
        "period_start" to "Period start date",
        "period_end" to "Period end date",
        "alternate_faculty" to "Alternate faculty",
    )

    fun parse(throwable: Throwable): String {
        return when (throwable) {
            is HttpException -> parseHttpException(throwable)
            is SocketTimeoutException -> "The server took too long to respond. Please check that Django is running and try again."
            is ConnectException, is UnknownHostException -> "Could not connect to the MIT-ERP server. Verify the Server URL in settings (e.g. http://10.0.2.2:8000 or http://127.0.0.1:8000)."
            is IOException -> throwable.message ?: "Network error while contacting the server."
            else -> throwable.message ?: "Something went wrong. Please try again."
        }
    }

    private fun parseHttpException(exception: HttpException): String {
        val status = exception.code()
        val rawBody = runCatching { exception.response()?.errorBody()?.string() }.getOrNull().orEmpty().trim()
        if (rawBody.startsWith("<")) {
            return when (status) {
                404 -> "The requested endpoint was not found on the server (404)."
                502, 503 -> "The MIT-ERP server is temporarily unavailable ($status)."
                else -> "Server returned an unexpected HTML response (HTTP $status)."
            }
        }
        if (rawBody.isNotEmpty()) {
            val parsed = runCatching { json.parseToJsonElement(rawBody) }.getOrNull()
            if (parsed != null) {
                val formatted = formatJsonError(parsed)
                if (formatted.isNotBlank()) return formatted
            }
        }
        return when (status) {
            401 -> "Your session has expired or credentials are incorrect. Please sign in again."
            403 -> "You do not have permission to perform this action."
            404 -> "The requested record could not be found."
            429 -> "Too many attempts right now. Please wait a moment and try again."
            else -> "Request failed (HTTP $status)."
        }
    }

    private fun formatJsonError(element: JsonElement): String {
        return when (element) {
            is JsonPrimitive -> element.content
            is JsonArray -> element.mapNotNull {
                val part = formatJsonError(it)
                part.ifBlank { null }
            }.joinToString(" ")
            is JsonObject -> {
                val detail = element["detail"]
                if (detail != null) {
                    val text = formatJsonError(detail)
                    if (text.isNotBlank()) return text
                }
                val messages = element.entries.mapNotNull { (key, value) ->
                    val text = formatJsonError(value).trim()
                    if (text.isBlank()) {
                        null
                    } else if (key == "non_field_errors" || key == "detail") {
                        text
                    } else {
                        val label = fieldLabels[key] ?: key.replace('_', ' ').replaceFirstChar { it.uppercase() }
                        "$label: $text"
                    }
                }
                messages.joinToString("\n")
            }
        }
    }
}

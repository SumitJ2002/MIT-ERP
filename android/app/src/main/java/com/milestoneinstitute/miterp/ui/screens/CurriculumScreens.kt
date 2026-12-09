package com.milestoneinstitute.miterp.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.milestoneinstitute.miterp.AppContainer
import com.milestoneinstitute.miterp.core.network.ApiErrorParser
import com.milestoneinstitute.miterp.core.network.dto.*
import com.milestoneinstitute.miterp.core.theme.LocalMitColors
import com.milestoneinstitute.miterp.ui.components.*
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.LocalDate

@Composable
fun CoursesScreen(
    container: AppContainer,
    user: UserProfileDto,
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    val role = user.role.uppercase()
    val canManageCourses = role in setOf("ADMIN", "STAFF")
    val canGradeOrProgress = role in setOf("ADMIN", "STAFF", "FACULTY")

    var activeTab by remember { mutableIntStateOf(0) } // 0=Directory, 1=Syllabus, 2=Exams & Marks
    var loading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }

    var courses by remember { mutableStateOf<List<CourseDto>>(emptyList()) }
    var departments by remember { mutableStateOf<List<DepartmentDto>>(emptyList()) }
    var topics by remember { mutableStateOf<List<SyllabusTopicDto>>(emptyList()) }
    var progress by remember { mutableStateOf<List<SyllabusProgressDto>>(emptyList()) }
    var batches by remember { mutableStateOf<List<BatchDto>>(emptyList()) }
    var assessments by remember { mutableStateOf<List<AssessmentDto>>(emptyList()) }
    var scores by remember { mutableStateOf<List<AssessmentScoreDto>>(emptyList()) }
    var students by remember { mutableStateOf<List<StudentDto>>(emptyList()) }

    var searchQuery by remember { mutableStateOf("") }
    var selectedBatchId by remember { mutableStateOf<Int?>(null) }

    var editingCourse by remember { mutableStateOf<CourseDto?>(null) }
    var showCourseModal by remember { mutableStateOf(false) }
    var deleteCourseTarget by remember { mutableStateOf<CourseDto?>(null) }

    var showAddTopic by remember { mutableStateOf(false) }
    var deleteTopicTarget by remember { mutableStateOf<SyllabusTopicDto?>(null) }

    var showAddAssessment by remember { mutableStateOf(false) }
    var deleteAssessmentTarget by remember { mutableStateOf<AssessmentDto?>(null) }
    var gradeTargetAssessment by remember { mutableStateOf<AssessmentDto?>(null) }

    fun loadAll(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else loading = true
            errorMsg = null
            try {
                coroutineScope {
                    val cDef = async { container.api.getCourses(pageSize = 200).results }
                    val dDef = async { container.api.getDepartments(pageSize = 100).results }
                    val tDef = async { container.api.getSyllabusTopics(pageSize = 300).results }
                    val pDef = async { container.api.getSyllabusProgress(pageSize = 300).results }
                    val bDef = async { container.api.getBatches(pageSize = 200).results }
                    val aDef = async { container.api.getAssessments(pageSize = 200).results }
                    val scDef = async { container.api.getAssessmentScores(pageSize = 300).results }
                    val stDef = async {
                        if (role != "STUDENT") runCatching { container.api.getStudents(pageSize = 200).results }.getOrDefault(emptyList())
                        else emptyList()
                    }
                    courses = cDef.await()
                    departments = dDef.await()
                    topics = tDef.await()
                    progress = pDef.await()
                    batches = bDef.await()
                    assessments = aDef.await()
                    scores = scDef.await()
                    students = stDef.await()
                    if (selectedBatchId == null) selectedBatchId = batches.firstOrNull()?.id
                }
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                loading = false
                refreshing = false
            }
        }
    }

    LaunchedEffect(user.id) { loadAll() }

    Column(modifier = Modifier.fillMaxSize()) {
        TabRow(selectedTabIndex = activeTab, containerColor = colors.surface, contentColor = colors.brand) {
            Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("Directory") })
            Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("Syllabus") })
            Tab(selected = activeTab == 2, onClick = { activeTab = 2 }, text = { Text("Exams & Marks") })
        }

        if (!feedback.isNullOrBlank()) FeedbackBanner(feedback.orEmpty()) { feedback = null }
        if (errorMsg != null) Box(modifier = Modifier.padding(16.dp)) { ErrorBanner(errorMsg.orEmpty(), onRetry = { loadAll() }) }

        if (loading && courses.isEmpty()) {
            LoadingScreen("Loading courses and syllabus...")
        } else {
            MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { loadAll(true) }) {
                when (activeTab) {
                    0 -> {
                        val q = searchQuery.trim().lowercase()
                        val filteredCourses = courses.filter { q.isEmpty() || it.name.lowercase().contains(q) || it.departmentName.lowercase().contains(q) }
                        val courseListState = rememberLazyListState()
                        Box(modifier = Modifier.fillMaxSize()) {
                            LazyColumn(
                                state = courseListState,
                                modifier = Modifier.fillMaxSize(),
                                contentPadding = PaddingValues(16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                item {
                                    PageTitleCard(
                                        eyebrow = "Academic Programs",
                                        title = "Courses Directory",
                                        subtitle = "${filteredCourses.size} academic programs",
                                        icon = Icons.Outlined.MenuBook,
                                        actionLabel = if (canManageCourses) "New Course" else null,
                                        onAction = { editingCourse = null; showCourseModal = true },
                                    )
                                    Spacer(modifier = Modifier.height(10.dp))
                                    MitSearchField(searchQuery, { searchQuery = it }, "Search course or department...")
                                }
                            items(filteredCourses, key = { it.id }) { c ->
                                MitCard {
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(c.name, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                            Text(c.departmentName, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                        }
                                        StatusBadge(text = if (c.isActive) "ACTIVE" else "INACTIVE")
                                    }
                                    if (c.description.isNotBlank()) {
                                        Spacer(modifier = Modifier.height(6.dp))
                                        Text(c.description, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                    }
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text(
                                            text = c.durationMonths?.let { "$it months" } ?: (c.durationWeeks?.let { "$it weeks" } ?: "Flexible"),
                                            style = MaterialTheme.typography.labelMedium,
                                            color = colors.muted,
                                        )
                                        Text(formatInr(c.standardFee), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = colors.brand)
                                    }
                                    if (canManageCourses) {
                                        Spacer(modifier = Modifier.height(8.dp))
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            OutlinedButton(onClick = { editingCourse = c; showCourseModal = true }) { Text("Edit") }
                                            TextButton(onClick = {
                                                scope.launch {
                                                    runCatching {
                                                        container.api.updateCourse(c.id, buildJsonObject { put("is_active", !c.isActive) })
                                                        loadAll(true)
                                                    }
                                                }
                                            }) { Text(if (c.isActive) "Deactivate" else "Activate") }
                                            TextButton(onClick = { deleteCourseTarget = c }) { Text("Delete", color = colors.danger) }
                                        }
                                    }
                                }
                            }
                        }
                            ScrollToTopFab(
                                listState = courseListState,
                                modifier = Modifier
                                    .align(Alignment.BottomEnd)
                                    .padding(16.dp),
                            )
                        }
                    }

                    1 -> {
                        val selectedBatch = batches.firstOrNull { it.id == selectedBatchId }
                        val batchCourseId = selectedBatch?.course
                        val batchTopics = if (batchCourseId != null) topics.filter { it.course == batchCourseId } else topics
                        val doneCount = if (selectedBatchId != null) {
                            batchTopics.count { t -> progress.any { it.topic == t.id && it.batch == selectedBatchId && it.completed } }
                        } else 0

                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            item {
                                SectionHeader(
                                    title = "Syllabus Tracker",
                                    subtitle = if (batchTopics.isNotEmpty() && selectedBatchId != null) "$doneCount / ${batchTopics.size} completed" else "Track topic completion by batch",
                                    actionLabel = if (canManageCourses) "Add Topic" else null,
                                    onAction = { showAddTopic = true },
                                )
                                if (batches.isNotEmpty()) {
                                    Spacer(modifier = Modifier.height(8.dp))
                                    FilterChipRow(batches.map { "${it.id}" to it.name }, selectedBatchId?.toString() ?: "") {
                                        selectedBatchId = it.toIntOrNull()
                                    }
                                }
                            }

                            if (batchTopics.isEmpty()) {
                                item { EmptyState(title = "No syllabus topics", message = "Add syllabus topics for a course to start tracking progress.") }
                            } else {
                                items(batchTopics, key = { it.id }) { topic ->
                                    val prog = selectedBatchId?.let { bId -> progress.firstOrNull { it.topic == topic.id && it.batch == bId } }
                                    val isDone = prog?.completed == true
                                    MitCard {
                                        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text("${topic.position}. ${topic.title}", style = MaterialTheme.typography.titleSmall, color = colors.ink)
                                                Text(topic.courseName + (topic.plannedDate?.let { " · Planned: $it" } ?: ""), style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                            }
                                            if (canGradeOrProgress && selectedBatchId != null) {
                                                Checkbox(
                                                    checked = isDone,
                                                    onCheckedChange = { checked ->
                                                        scope.launch {
                                                            try {
                                                                if (prog != null) container.api.updateSyllabusProgress(prog.id, buildJsonObject { put("completed", checked) })
                                                                else container.api.createSyllabusProgress(buildJsonObject { put("topic", topic.id); put("batch", selectedBatchId!!); put("completed", checked) })
                                                                loadAll(true)
                                                            } catch (t: Throwable) {
                                                                errorMsg = ApiErrorParser.parse(t)
                                                            }
                                                        }
                                                    },
                                                )
                                            } else {
                                                StatusBadge(text = if (isDone) "COMPLETED" else "PLANNED")
                                            }
                                        }
                                        if (canManageCourses) {
                                            TextButton(onClick = { deleteTopicTarget = topic }) { Text("Delete Topic", color = colors.danger) }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    2 -> {
                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            item {
                                SectionHeader(
                                    title = "Exams & Marks",
                                    subtitle = "${assessments.size} assessments",
                                    actionLabel = if (canGradeOrProgress) "New Exam" else null,
                                    onAction = { showAddAssessment = true },
                                )
                            }
                            if (assessments.isEmpty()) {
                                item { EmptyState(title = "No exams or assignments", message = "Assessments created for courses or batches will appear here.") }
                            } else {
                                items(assessments, key = { it.id }) { a ->
                                    val aScores = scores.filter { it.assessment == a.id }
                                    MitCard(onClick = { if (canGradeOrProgress) gradeTargetAssessment = a }) {
                                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(a.title, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                                Text("${a.courseName} · ${a.heldOn} · Max ${a.maxMarks} (Pass ${a.passingMarks})", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                            }
                                            StatusBadge(text = a.kind)
                                        }
                                        if (aScores.isNotEmpty()) {
                                            Spacer(modifier = Modifier.height(8.dp))
                                            aScores.take(5).forEach { s ->
                                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                                    Text(s.studentName, style = MaterialTheme.typography.bodySmall)
                                                    Text(
                                                        "${s.marksObtained}/${s.maxMarks} " + if (s.passed) "(Pass)" else "(Fail)",
                                                        style = MaterialTheme.typography.labelMedium,
                                                        color = if (s.passed) colors.success else colors.danger,
                                                    )
                                                }
                                            }
                                        }
                                        if (canGradeOrProgress) {
                                            Spacer(modifier = Modifier.height(8.dp))
                                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                OutlinedButton(onClick = { gradeTargetAssessment = a }) { Text("Open Gradebook") }
                                                TextButton(onClick = { deleteAssessmentTarget = a }) { Text("Delete", color = colors.danger) }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCourseModal) {
        var name by remember { mutableStateOf(editingCourse?.name ?: "") }
        var deptId by remember { mutableStateOf(editingCourse?.department ?: departments.firstOrNull()?.id ?: 0) }
        var fee by remember { mutableStateOf(editingCourse?.standardFee ?: "15000") }
        var months by remember { mutableStateOf(editingCourse?.durationMonths?.toString() ?: "6") }
        var desc by remember { mutableStateOf(editingCourse?.description ?: "") }

        MitModalSheet(
            onDismissRequest = { showCourseModal = false },
            title = { Text(if (editingCourse == null) "Create Course" else "Edit Course") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Course Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    if (departments.isNotEmpty()) FilterChipRow(departments.map { "${it.id}" to it.name }, "$deptId", onSelect = { deptId = it.toIntOrNull() ?: deptId })
                    OutlinedTextField(value = fee, onValueChange = { fee = it }, label = { Text("Standard Fee (INR)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = months, onValueChange = { months = it }, label = { Text("Duration (months)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("Description") }, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(enabled = name.isNotBlank() && deptId > 0, onClick = {
                    scope.launch {
                        try {
                            val body = buildJsonObject {
                                put("name", name.trim())
                                put("department", deptId)
                                put("standard_fee", fee.trim())
                                months.toIntOrNull()?.let { put("duration_months", it) }
                                put("description", desc.trim())
                            }
                            if (editingCourse != null) container.api.updateCourse(editingCourse!!.id, body)
                            else container.api.createCourse(body)
                            showCourseModal = false
                            feedback = if (editingCourse != null) "Updated course $name." else "Created course $name."
                            loadAll(true)
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text(if (editingCourse == null) "Create" else "Save") }
            },
            dismissButton = { TextButton(onClick = { showCourseModal = false }) { Text("Cancel") } },
        )
    }

    deleteCourseTarget?.let { c ->
        ConfirmActionDialog(
            title = "Delete Course",
            message = "Delete course '${c.name}'?",
            onDismiss = { deleteCourseTarget = null },
            onConfirm = {
                scope.launch {
                    try {
                        container.api.deleteCourse(c.id)
                        deleteCourseTarget = null
                        feedback = "Deleted course ${c.name}."
                        loadAll(true)
                    } catch (t: Throwable) {
                        deleteCourseTarget = null
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }

    if (showAddTopic) {
        var courseId by remember { mutableStateOf(courses.firstOrNull()?.id ?: 0) }
        var title by remember { mutableStateOf("") }
        var position by remember { mutableStateOf("${topics.size + 1}") }

        MitModalSheet(
            onDismissRequest = { showAddTopic = false },
            title = { Text("Add Syllabus Topic") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (courses.isNotEmpty()) FilterChipRow(courses.map { "${it.id}" to it.name }, "$courseId", onSelect = { courseId = it.toIntOrNull() ?: courseId })
                    OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Topic Title *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = position, onValueChange = { position = it }, label = { Text("Order #") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(enabled = title.isNotBlank() && courseId > 0, onClick = {
                    scope.launch {
                        try {
                            container.api.createSyllabusTopic(buildJsonObject {
                                put("course", courseId)
                                put("title", title.trim())
                                put("position", position.toIntOrNull() ?: 1)
                            })
                            showAddTopic = false
                            feedback = "Added syllabus topic."
                            loadAll(true)
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Add") }
            },
            dismissButton = { TextButton(onClick = { showAddTopic = false }) { Text("Cancel") } },
        )
    }

    deleteTopicTarget?.let { t ->
        ConfirmActionDialog(
            title = "Delete Topic",
            message = "Delete syllabus topic '${t.title}'?",
            onDismiss = { deleteTopicTarget = null },
            onConfirm = {
                scope.launch {
                    try {
                        container.api.deleteSyllabusTopic(t.id)
                        deleteTopicTarget = null
                        feedback = "Deleted topic."
                        loadAll(true)
                    } catch (err: Throwable) {
                        deleteTopicTarget = null
                        errorMsg = ApiErrorParser.parse(err)
                    }
                }
            },
        )
    }

    if (showAddAssessment) {
        var courseId by remember { mutableStateOf(courses.firstOrNull()?.id ?: 0) }
        var title by remember { mutableStateOf("") }
        var kind by remember { mutableStateOf("TEST") }
        var maxMarks by remember { mutableStateOf("100") }
        var passMarks by remember { mutableStateOf("40") }

        MitModalSheet(
            onDismissRequest = { showAddAssessment = false },
            title = { Text("New Assessment") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (courses.isNotEmpty()) FilterChipRow(courses.map { "${it.id}" to it.name }, "$courseId", onSelect = { courseId = it.toIntOrNull() ?: courseId })
                    FilterChipRow(listOf("TEST" to "Test", "ASSIGNMENT" to "Assignment", "PROJECT" to "Project", "FINAL_EXAM" to "Final Exam"), kind, onSelect = { kind = it })
                    OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Title *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = maxMarks, onValueChange = { maxMarks = it }, label = { Text("Max Marks") }, singleLine = true, modifier = Modifier.weight(1f))
                        OutlinedTextField(value = passMarks, onValueChange = { passMarks = it }, label = { Text("Pass Marks") }, singleLine = true, modifier = Modifier.weight(1f))
                    }
                }
            },
            confirmButton = {
                Button(enabled = title.isNotBlank() && courseId > 0, onClick = {
                    scope.launch {
                        try {
                            container.api.createAssessment(buildJsonObject {
                                put("course", courseId)
                                put("title", title.trim())
                                put("kind", kind)
                                put("max_marks", maxMarks.trim())
                                put("passing_marks", passMarks.trim())
                                put("held_on", LocalDate.now().toString())
                            })
                            showAddAssessment = false
                            feedback = "Created assessment $title."
                            loadAll(true)
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showAddAssessment = false }) { Text("Cancel") } },
        )
    }

    deleteAssessmentTarget?.let { a ->
        ConfirmActionDialog(
            title = "Delete Assessment",
            message = "Delete '${a.title}' and its recorded scores?",
            onDismiss = { deleteAssessmentTarget = null },
            onConfirm = {
                scope.launch {
                    try {
                        container.api.deleteAssessment(a.id)
                        deleteAssessmentTarget = null
                        feedback = "Deleted assessment."
                        loadAll(true)
                    } catch (t: Throwable) {
                        deleteAssessmentTarget = null
                        errorMsg = ApiErrorParser.parse(t)
                    }
                }
            },
        )
    }

    gradeTargetAssessment?.let { assess ->
        GradebookDialog(
            container = container,
            assessment = assess,
            students = students,
            existingScores = scores.filter { it.assessment == assess.id },
            onDismiss = { gradeTargetAssessment = null },
            onSaved = { feedback = "Saved score."; loadAll(true) },
        )
    }
}

@Composable
private fun GradebookDialog(
    container: AppContainer,
    assessment: AssessmentDto,
    students: List<StudentDto>,
    existingScores: List<AssessmentScoreDto>,
    onDismiss: () -> Unit,
    onSaved: () -> Unit,
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    var search by remember { mutableStateOf("") }
    var editingStudentId by remember { mutableStateOf(students.firstOrNull()?.id ?: 0) }
    val scoreForStudent = existingScores.firstOrNull { it.student == editingStudentId }
    var marks by remember(editingStudentId, scoreForStudent) { mutableStateOf(scoreForStudent?.marksObtained ?: "") }
    var remarks by remember(editingStudentId, scoreForStudent) { mutableStateOf(scoreForStudent?.remarks ?: "") }
    var err by remember { mutableStateOf<String?>(null) }

    val q = search.trim().lowercase()
    val filteredStudents = students.filter { q.isEmpty() || it.name.lowercase().contains(q) || it.admissionNumber.lowercase().contains(q) }

    MitModalSheet(
        onDismissRequest = onDismiss,
        title = { Text("Gradebook · ${assessment.title}") },
        text = {
            Column(modifier = Modifier.fillMaxWidth().heightIn(max = 460.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (err != null) ErrorBanner(err.orEmpty())
                Text("Max: ${assessment.maxMarks} | Passing: ${assessment.passingMarks}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                MitSearchField(search, { search = it }, "Find student...")
                LazyColumn(modifier = Modifier.weight(1f, fill = false), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    items(filteredStudents, key = { it.id }) { st ->
                        val sc = existingScores.firstOrNull { it.student == st.id }
                        val sel = editingStudentId == st.id
                        Surface(
                            onClick = { editingStudentId = st.id },
                            color = if (sel) colors.brandSoftBg else colors.surfaceAlt,
                            shape = MaterialTheme.shapes.small,
                        ) {
                            Row(modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 8.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("${st.name} (${st.admissionNumber})", style = MaterialTheme.typography.bodySmall, color = colors.ink, modifier = Modifier.weight(1f))
                                if (sc != null) {
                                    Text("${sc.marksObtained}", style = MaterialTheme.typography.labelMedium, color = if (sc.passed) colors.success else colors.danger)
                                } else {
                                    Text("Ungraded", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                }
                            }
                        }
                    }
                }
                HorizontalDivider()
                OutlinedTextField(value = marks, onValueChange = { marks = it }, label = { Text("Marks for selected student") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = remarks, onValueChange = { remarks = it }, label = { Text("Remarks") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(enabled = editingStudentId > 0 && marks.isNotBlank(), onClick = {
                scope.launch {
                    try {
                        val body = buildJsonObject {
                            put("assessment", assessment.id)
                            put("student", editingStudentId)
                            put("marks_obtained", marks.trim())
                            put("remarks", remarks.trim())
                        }
                        if (scoreForStudent != null) container.api.updateAssessmentScore(scoreForStudent.id, body)
                        else container.api.createAssessmentScore(body)
                        err = null
                        onSaved()
                    } catch (t: Throwable) {
                        err = ApiErrorParser.parse(t)
                    }
                }
            }) { Text("Save Score") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } },
    )
}

@Composable
fun ModulesPackagesScreen(
    container: AppContainer,
    user: UserProfileDto,
) {
    val colors = LocalMitColors.current
    val scope = rememberCoroutineScope()
    val canManage = user.role.uppercase() in setOf("ADMIN", "STAFF")

    var activeTab by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(true) }
    var refreshing by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }

    var modules by remember { mutableStateOf<List<CourseModuleDto>>(emptyList()) }
    var packages by remember { mutableStateOf<List<CourseModulePackageDto>>(emptyList()) }
    var courses by remember { mutableStateOf<List<CourseDto>>(emptyList()) }

    var editingModule by remember { mutableStateOf<CourseModuleDto?>(null) }
    var showModuleModal by remember { mutableStateOf(false) }
    var deleteModuleTarget by remember { mutableStateOf<CourseModuleDto?>(null) }

    var editingPackage by remember { mutableStateOf<CourseModulePackageDto?>(null) }
    var showPackageModal by remember { mutableStateOf(false) }
    var deletePackageTarget by remember { mutableStateOf<CourseModulePackageDto?>(null) }

    fun loadAll(isPullRefresh: Boolean = false) {
        scope.launch {
            if (isPullRefresh) refreshing = true else loading = true
            errorMsg = null
            try {
                coroutineScope {
                    val mDef = async { container.api.getModules(pageSize = 300).results }
                    val pDef = async { container.api.getModulePackages(pageSize = 200).results }
                    val cDef = async { container.api.getCourses(pageSize = 100).results }
                    modules = mDef.await()
                    packages = pDef.await()
                    courses = cDef.await()
                }
            } catch (t: Throwable) {
                errorMsg = ApiErrorParser.parse(t)
            } finally {
                loading = false
                refreshing = false
            }
        }
    }

    LaunchedEffect(user.id) { loadAll() }

    Column(modifier = Modifier.fillMaxSize()) {
        TabRow(selectedTabIndex = activeTab, containerColor = colors.surface, contentColor = colors.brand) {
            Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("Modules (${modules.size})") })
            Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("Packages (${packages.size})") })
        }

        if (!feedback.isNullOrBlank()) FeedbackBanner(feedback.orEmpty()) { feedback = null }
        if (errorMsg != null) Box(modifier = Modifier.padding(16.dp)) { ErrorBanner(errorMsg.orEmpty(), onRetry = { loadAll() }) }

        if (loading && modules.isEmpty() && packages.isEmpty()) {
            LoadingScreen("Loading modules and packages...")
        } else {
            val modListState = rememberLazyListState()
            val pkgListState = rememberLazyListState()
            MitPullToRefreshBox(isRefreshing = refreshing, onRefresh = { loadAll(true) }) {
                if (activeTab == 0) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        LazyColumn(
                            state = modListState,
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            item {
                                PageTitleCard(
                                    eyebrow = "Curriculum Units",
                                    title = "Course Modules",
                                    subtitle = "${modules.size} syllabus modules",
                                    icon = Icons.Outlined.ViewModule,
                                    actionLabel = if (canManage) "New Module" else null,
                                    onAction = { editingModule = null; showModuleModal = true },
                                )
                            }
                        items(modules, key = { it.id }) { m ->
                            MitCard {
                                Text(m.name, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                Text("${m.courseName} · ${m.departmentName} · Pos #${m.position}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                if (m.description.isNotBlank()) {
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(m.description, style = MaterialTheme.typography.bodySmall, color = colors.ink)
                                }
                                if (canManage) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        TextButton(onClick = { editingModule = m; showModuleModal = true }) { Text("Edit") }
                                        TextButton(onClick = { deleteModuleTarget = m }) { Text("Delete", color = colors.danger) }
                                    }
                                }
                            }
                        }
                    }
                        ScrollToTopFab(
                            listState = modListState,
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .padding(16.dp),
                        )
                    }
                } else {
                    Box(modifier = Modifier.fillMaxSize()) {
                        LazyColumn(
                            state = pkgListState,
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            item {
                                PageTitleCard(
                                    eyebrow = "Fee Bundles",
                                    title = "Module Packages",
                                    subtitle = "${packages.size} fee bundles",
                                    icon = Icons.Outlined.Inventory2,
                                    actionLabel = if (canManage) "New Package" else null,
                                    onAction = { editingPackage = null; showPackageModal = true },
                                )
                            }
                        items(packages, key = { it.id }) { p ->
                            MitCard {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                            Text(p.name, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                            if (p.isDefault) StatusBadge(text = "DEFAULT", tone = BadgeTone.BRAND)
                                        }
                                        Text(p.courseNames.joinToString().ifBlank { p.courseName }, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                    }
                                    Text(formatInr(p.effectiveFee), style = MaterialTheme.typography.titleSmall, color = colors.brand, fontWeight = FontWeight.Bold)
                                }
                                if (p.moduleNames.isNotEmpty()) {
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text("Modules: ${p.moduleNames.joinToString()}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                }
                                if (canManage) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        TextButton(onClick = { editingPackage = p; showPackageModal = true }) { Text("Edit") }
                                        TextButton(onClick = { deletePackageTarget = p }) { Text("Delete", color = colors.danger) }
                                    }
                                }
                            }
                        }
                    }
                        ScrollToTopFab(
                            listState = pkgListState,
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .padding(16.dp),
                        )
                    }
                }
            }
        }
    }

    if (showModuleModal) {
        var courseId by remember { mutableStateOf(editingModule?.course ?: courses.firstOrNull()?.id ?: 0) }
        var name by remember { mutableStateOf(editingModule?.name ?: "") }
        var pos by remember { mutableStateOf(editingModule?.position?.toString() ?: "${modules.size + 1}") }
        var desc by remember { mutableStateOf(editingModule?.description ?: "") }

        MitModalSheet(
            onDismissRequest = { showModuleModal = false },
            title = { Text(if (editingModule == null) "Create Module" else "Edit Module") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (courses.isNotEmpty() && editingModule == null) {
                        FilterChipRow(courses.map { "${it.id}" to it.name }, "$courseId", onSelect = { courseId = it.toIntOrNull() ?: courseId })
                    }
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Module Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = pos, onValueChange = { pos = it }, label = { Text("Position") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("Description") }, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(enabled = name.isNotBlank() && courseId > 0, onClick = {
                    scope.launch {
                        try {
                            val body = buildJsonObject {
                                put("course", courseId)
                                put("name", name.trim())
                                put("position", pos.toIntOrNull() ?: 0)
                                put("description", desc.trim())
                            }
                            if (editingModule != null) container.api.updateModule(editingModule!!.id, body)
                            else container.api.createModule(body)
                            showModuleModal = false
                            feedback = if (editingModule != null) "Updated module." else "Created module $name."
                            loadAll(true)
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text(if (editingModule == null) "Create" else "Save") }
            },
            dismissButton = { TextButton(onClick = { showModuleModal = false }) { Text("Cancel") } },
        )
    }

    deleteModuleTarget?.let { m ->
        ConfirmActionDialog("Delete Module", "Delete module '${m.name}'?", onDismiss = { deleteModuleTarget = null }) {
            scope.launch {
                try {
                    container.api.deleteModule(m.id)
                    deleteModuleTarget = null
                    feedback = "Deleted module."
                    loadAll(true)
                } catch (t: Throwable) {
                    deleteModuleTarget = null
                    errorMsg = ApiErrorParser.parse(t)
                }
            }
        }
    }

    if (showPackageModal) {
        val initCourses = editingPackage?.courses?.ifEmpty { listOfNotNull(editingPackage?.course) }?.toSet()
            ?: setOfNotNull(courses.firstOrNull()?.id)
        var selectedCourses by remember { mutableStateOf(initCourses) }
        var name by remember { mutableStateOf(editingPackage?.name ?: "") }
        var fee by remember { mutableStateOf(editingPackage?.fee ?: "12000") }
        val availMods = modules.filter { it.course in selectedCourses }
        var selectedMods by remember(editingPackage, selectedCourses) {
            mutableStateOf(editingPackage?.modules?.toSet()?.intersect(availMods.map { it.id }.toSet()) ?: availMods.map { it.id }.toSet())
        }

        MitModalSheet(
            onDismissRequest = { showPackageModal = false },
            title = { Text(if (editingPackage == null) "Create Package" else "Edit Package") },
            text = {
                Column(modifier = Modifier.fillMaxWidth().heightIn(max = 420.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Courses", style = MaterialTheme.typography.labelMedium)
                    courses.forEach { c ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = c.id in selectedCourses, onCheckedChange = { checked ->
                                selectedCourses = if (checked) selectedCourses + c.id else selectedCourses - c.id
                            })
                            Text(c.name, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Package Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = fee, onValueChange = { fee = it }, label = { Text("Fee (INR)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Text("Included Modules", style = MaterialTheme.typography.labelMedium)
                    availMods.forEach { m ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = m.id in selectedMods, onCheckedChange = { c ->
                                selectedMods = if (c) selectedMods + m.id else selectedMods - m.id
                            })
                            Text("${m.courseName}: ${m.name}", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            },
            confirmButton = {
                Button(enabled = name.isNotBlank() && selectedCourses.isNotEmpty() && selectedMods.isNotEmpty(), onClick = {
                    scope.launch {
                        try {
                            val primary = selectedCourses.first()
                            val body = buildJsonObject {
                                put("course", primary)
                                put("courses", JsonArray(selectedCourses.map { JsonPrimitive(it) }))
                                put("name", name.trim())
                                put("fee", fee.trim())
                                put("is_default", false)
                                put("modules", JsonArray(selectedMods.map { JsonPrimitive(it) }))
                            }
                            if (editingPackage != null) container.api.updateModulePackage(editingPackage!!.id, body)
                            else container.api.createModulePackage(body)
                            showPackageModal = false
                            feedback = if (editingPackage != null) "Updated package." else "Created package $name."
                            loadAll(true)
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text(if (editingPackage == null) "Create" else "Save") }
            },
            dismissButton = { TextButton(onClick = { showPackageModal = false }) { Text("Cancel") } },
        )
    }

    deletePackageTarget?.let { p ->
        ConfirmActionDialog("Delete Package", "Delete package '${p.name}'?", onDismiss = { deletePackageTarget = null }) {
            scope.launch {
                try {
                    container.api.deleteModulePackage(p.id)
                    deletePackageTarget = null
                    feedback = "Deleted package."
                    loadAll(true)
                } catch (t: Throwable) {
                    deletePackageTarget = null
                    errorMsg = ApiErrorParser.parse(t)
                }
            }
        }
    }
}

package com.milestoneinstitute.miterp.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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

    var selectedBatchId by remember { mutableStateOf<Int?>(null) }
    var showCreateCourse by remember { mutableStateOf(false) }
    var showAddTopic by remember { mutableStateOf(false) }
    var showAddAssessment by remember { mutableStateOf(false) }
    var gradeTargetAssessment by remember { mutableStateOf<AssessmentDto?>(null) }

    fun loadAll() {
        scope.launch {
            loading = true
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
            }
        }
    }

    LaunchedEffect(user.id) { loadAll() }

    Column(modifier = Modifier.fillMaxSize()) {
        TabRow(
            selectedTabIndex = activeTab,
            containerColor = colors.surface,
            contentColor = colors.brand,
        ) {
            Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("Directory") })
            Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("Syllabus") })
            Tab(selected = activeTab == 2, onClick = { activeTab = 2 }, text = { Text("Exams & Marks") })
        }

        if (!feedback.isNullOrBlank()) {
            Surface(color = colors.successSoftBg, modifier = Modifier.fillMaxWidth()) {
                Row(modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(feedback.orEmpty(), color = colors.success, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                    TextButton(onClick = { feedback = null }) { Text("Dismiss") }
                }
            }
        }

        if (errorMsg != null) {
            Box(modifier = Modifier.padding(16.dp)) { ErrorBanner(errorMsg.orEmpty(), onRetry = ::loadAll) }
        }

        if (loading && courses.isEmpty()) {
            LoadingScreen("Loading courses and syllabus...")
        } else when (activeTab) {
            0 -> {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    item {
                        SectionHeader(
                            title = "Courses",
                            subtitle = "${courses.size} academic programs",
                            actionLabel = if (canManageCourses) "New Course" else null,
                            onAction = { showCreateCourse = true },
                        )
                    }
                    items(courses, key = { it.id }) { c ->
                        MitCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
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
                        }
                    }
                }
            }

            1 -> {
                val selectedBatch = batches.firstOrNull { it.id == selectedBatchId }
                val batchCourseId = selectedBatch?.course
                val batchTopics = if (batchCourseId != null) topics.filter { it.course == batchCourseId } else topics

                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    item {
                        SectionHeader(
                            title = "Syllabus Tracker",
                            subtitle = "Track topic completion by batch",
                            actionLabel = if (canManageCourses) "Add Topic" else null,
                            onAction = { showAddTopic = true },
                        )
                        if (batches.isNotEmpty()) {
                            Spacer(modifier = Modifier.height(8.dp))
                            FilterChipRow(
                                options = batches.map { "${it.id}" to it.name },
                                selectedKey = selectedBatchId?.toString() ?: "",
                                onSelect = { selectedBatchId = it.toIntOrNull() },
                            )
                        }
                    }

                    if (batchTopics.isEmpty()) {
                        item { EmptyState(title = "No syllabus topics", message = "Add syllabus topics for a course to start tracking progress.") }
                    } else {
                        items(batchTopics, key = { it.id }) { topic ->
                            val prog = selectedBatchId?.let { bId -> progress.firstOrNull { it.topic == topic.id && it.batch == bId } }
                            val isDone = prog?.completed == true
                            MitCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("${topic.position}. ${topic.title}", style = MaterialTheme.typography.titleSmall, color = colors.ink)
                                        Text(
                                            topic.courseName + (topic.plannedDate?.let { " · Planned: $it" } ?: ""),
                                            style = MaterialTheme.typography.bodySmall,
                                            color = colors.muted,
                                        )
                                    }
                                    if (canGradeOrProgress && selectedBatchId != null) {
                                        Checkbox(
                                            checked = isDone,
                                            onCheckedChange = { checked ->
                                                scope.launch {
                                                    try {
                                                        if (prog != null) {
                                                            container.api.updateSyllabusProgress(prog.id, buildJsonObject { put("completed", checked) })
                                                        } else {
                                                            container.api.createSyllabusProgress(
                                                                buildJsonObject {
                                                                    put("topic", topic.id)
                                                                    put("batch", selectedBatchId!!)
                                                                    put("completed", checked)
                                                                },
                                                            )
                                                        }
                                                        loadAll()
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
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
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
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateCourse) {
        var name by remember { mutableStateOf("") }
        var deptId by remember { mutableStateOf(departments.firstOrNull()?.id ?: 0) }
        var fee by remember { mutableStateOf("15000") }
        var months by remember { mutableStateOf("6") }
        var desc by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showCreateCourse = false },
            title = { Text("Create Course") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Course Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    if (departments.isNotEmpty()) {
                        FilterChipRow(
                            options = departments.map { "${it.id}" to it.name },
                            selectedKey = "$deptId",
                            onSelect = { deptId = it.toIntOrNull() ?: deptId },
                        )
                    }
                    OutlinedTextField(value = fee, onValueChange = { fee = it }, label = { Text("Standard Fee (INR)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = months, onValueChange = { months = it }, label = { Text("Duration (months)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("Description") }, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(enabled = name.isNotBlank() && deptId > 0, onClick = {
                    scope.launch {
                        try {
                            container.api.createCourse(
                                buildJsonObject {
                                    put("name", name.trim())
                                    put("department", deptId)
                                    put("standard_fee", fee.trim())
                                    months.toIntOrNull()?.let { put("duration_months", it) }
                                    put("description", desc.trim())
                                },
                            )
                            showCreateCourse = false
                            feedback = "Created course $name."
                            loadAll()
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showCreateCourse = false }) { Text("Cancel") } },
        )
    }

    if (showAddTopic) {
        var courseId by remember { mutableStateOf(courses.firstOrNull()?.id ?: 0) }
        var title by remember { mutableStateOf("") }
        var position by remember { mutableStateOf("${topics.size + 1}") }

        AlertDialog(
            onDismissRequest = { showAddTopic = false },
            title = { Text("Add Syllabus Topic") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (courses.isNotEmpty()) {
                        FilterChipRow(courses.map { "${it.id}" to it.name }, "$courseId", onSelect = { courseId = it.toIntOrNull() ?: courseId })
                    }
                    OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Topic Title *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = position, onValueChange = { position = it }, label = { Text("Order #") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(enabled = title.isNotBlank() && courseId > 0, onClick = {
                    scope.launch {
                        try {
                            container.api.createSyllabusTopic(
                                buildJsonObject {
                                    put("course", courseId)
                                    put("title", title.trim())
                                    put("position", position.toIntOrNull() ?: 1)
                                },
                            )
                            showAddTopic = false
                            feedback = "Added syllabus topic."
                            loadAll()
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Add") }
            },
            dismissButton = { TextButton(onClick = { showAddTopic = false }) { Text("Cancel") } },
        )
    }

    if (showAddAssessment) {
        var courseId by remember { mutableStateOf(courses.firstOrNull()?.id ?: 0) }
        var title by remember { mutableStateOf("") }
        var kind by remember { mutableStateOf("TEST") }
        var maxMarks by remember { mutableStateOf("100") }
        var passMarks by remember { mutableStateOf("40") }

        AlertDialog(
            onDismissRequest = { showAddAssessment = false },
            title = { Text("New Assessment") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (courses.isNotEmpty()) {
                        FilterChipRow(courses.map { "${it.id}" to it.name }, "$courseId", onSelect = { courseId = it.toIntOrNull() ?: courseId })
                    }
                    FilterChipRow(
                        options = listOf("TEST" to "Test", "ASSIGNMENT" to "Assignment", "PROJECT" to "Project", "FINAL_EXAM" to "Final Exam"),
                        selectedKey = kind,
                        onSelect = { kind = it },
                    )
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
                            container.api.createAssessment(
                                buildJsonObject {
                                    put("course", courseId)
                                    put("title", title.trim())
                                    put("kind", kind)
                                    put("max_marks", maxMarks.trim())
                                    put("passing_marks", passMarks.trim())
                                    put("held_on", LocalDate.now().toString())
                                },
                            )
                            showAddAssessment = false
                            feedback = "Created assessment $title."
                            loadAll()
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showAddAssessment = false }) { Text("Cancel") } },
        )
    }

    gradeTargetAssessment?.let { assess ->
        var studentId by remember { mutableStateOf(students.firstOrNull()?.id ?: 0) }
        var marks by remember { mutableStateOf("") }
        var remarks by remember { mutableStateOf("") }
        var err by remember { mutableStateOf<String?>(null) }

        AlertDialog(
            onDismissRequest = { gradeTargetAssessment = null },
            title = { Text("Enter Score · ${assess.title}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (err != null) ErrorBanner(err.orEmpty())
                    if (students.isNotEmpty()) {
                        FilterChipRow(students.map { "${it.id}" to it.name }, "$studentId", onSelect = { studentId = it.toIntOrNull() ?: studentId })
                    }
                    OutlinedTextField(value = marks, onValueChange = { marks = it }, label = { Text("Marks (Max ${assess.maxMarks})") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = remarks, onValueChange = { remarks = it }, label = { Text("Remarks") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(enabled = studentId > 0 && marks.isNotBlank(), onClick = {
                    scope.launch {
                        try {
                            val existing = scores.firstOrNull { it.assessment == assess.id && it.student == studentId }
                            val body = buildJsonObject {
                                put("assessment", assess.id)
                                put("student", studentId)
                                put("marks_obtained", marks.trim())
                                put("remarks", remarks.trim())
                            }
                            if (existing != null) container.api.updateAssessmentScore(existing.id, body)
                            else container.api.createAssessmentScore(body)
                            gradeTargetAssessment = null
                            feedback = "Saved score."
                            loadAll()
                        } catch (t: Throwable) {
                            err = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Save Score") }
            },
            dismissButton = { TextButton(onClick = { gradeTargetAssessment = null }) { Text("Cancel") } },
        )
    }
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
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }

    var modules by remember { mutableStateOf<List<CourseModuleDto>>(emptyList()) }
    var packages by remember { mutableStateOf<List<CourseModulePackageDto>>(emptyList()) }
    var courses by remember { mutableStateOf<List<CourseDto>>(emptyList()) }

    var showCreateModule by remember { mutableStateOf(false) }
    var showCreatePackage by remember { mutableStateOf(false) }

    fun loadAll() {
        scope.launch {
            loading = true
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
            }
        }
    }

    LaunchedEffect(user.id) { loadAll() }

    Column(modifier = Modifier.fillMaxSize()) {
        TabRow(selectedTabIndex = activeTab, containerColor = colors.surface, contentColor = colors.brand) {
            Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("Modules (${modules.size})") })
            Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("Packages (${packages.size})") })
        }

        if (!feedback.isNullOrBlank()) {
            Surface(color = colors.successSoftBg, modifier = Modifier.fillMaxWidth()) {
                Row(modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(feedback.orEmpty(), color = colors.success, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                    TextButton(onClick = { feedback = null }) { Text("Dismiss") }
                }
            }
        }
        if (errorMsg != null) {
            Box(modifier = Modifier.padding(16.dp)) { ErrorBanner(errorMsg.orEmpty(), onRetry = ::loadAll) }
        }

        if (loading && modules.isEmpty() && packages.isEmpty()) {
            LoadingScreen("Loading modules and packages...")
        } else if (activeTab == 0) {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                item {
                    SectionHeader(
                        title = "Course Modules",
                        subtitle = "${modules.size} syllabus modules",
                        actionLabel = if (canManage) "New Module" else null,
                        onAction = { showCreateModule = true },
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
                    }
                }
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                item {
                    SectionHeader(
                        title = "Module Packages",
                        subtitle = "${packages.size} fee bundles",
                        actionLabel = if (canManage) "New Package" else null,
                        onAction = { showCreatePackage = true },
                    )
                }
                items(packages, key = { it.id }) { p ->
                    MitCard {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(p.name, style = MaterialTheme.typography.titleMedium, color = colors.ink)
                                Text(p.courseNames.joinToString().ifBlank { p.courseName }, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            }
                            Text(formatInr(p.effectiveFee), style = MaterialTheme.typography.titleSmall, color = colors.brand, fontWeight = FontWeight.Bold)
                        }
                        if (p.moduleNames.isNotEmpty()) {
                            Spacer(modifier = Modifier.height(6.dp))
                            Text("Modules: ${p.moduleNames.joinToString()}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                        }
                    }
                }
            }
        }
    }

    if (showCreateModule) {
        var courseId by remember { mutableStateOf(courses.firstOrNull()?.id ?: 0) }
        var name by remember { mutableStateOf("") }
        var pos by remember { mutableStateOf("${modules.size + 1}") }
        var desc by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showCreateModule = false },
            title = { Text("Create Module") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (courses.isNotEmpty()) FilterChipRow(courses.map { "${it.id}" to it.name }, "$courseId", onSelect = { courseId = it.toIntOrNull() ?: courseId })
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Module Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = pos, onValueChange = { pos = it }, label = { Text("Position") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("Description") }, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(enabled = name.isNotBlank() && courseId > 0, onClick = {
                    scope.launch {
                        try {
                            container.api.createModule(
                                buildJsonObject {
                                    put("course", courseId)
                                    put("name", name.trim())
                                    put("position", pos.toIntOrNull() ?: 0)
                                    put("description", desc.trim())
                                },
                            )
                            showCreateModule = false
                            feedback = "Created module $name."
                            loadAll()
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showCreateModule = false }) { Text("Cancel") } },
        )
    }

    if (showCreatePackage) {
        var courseId by remember { mutableStateOf(courses.firstOrNull()?.id ?: 0) }
        var name by remember { mutableStateOf("") }
        var fee by remember { mutableStateOf("12000") }
        val courseMods = modules.filter { it.course == courseId }
        var selectedMods by remember(courseId) { mutableStateOf(courseMods.map { it.id }.toSet()) }

        AlertDialog(
            onDismissRequest = { showCreatePackage = false },
            title = { Text("Create Package") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (courses.isNotEmpty()) FilterChipRow(courses.map { "${it.id}" to it.name }, "$courseId", onSelect = { courseId = it.toIntOrNull() ?: courseId })
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Package Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = fee, onValueChange = { fee = it }, label = { Text("Fee (INR)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    courseMods.forEach { m ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(
                                checked = m.id in selectedMods,
                                onCheckedChange = { c -> selectedMods = if (c) selectedMods + m.id else selectedMods - m.id },
                            )
                            Text(m.name, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            },
            confirmButton = {
                Button(enabled = name.isNotBlank() && courseId > 0 && selectedMods.isNotEmpty(), onClick = {
                    scope.launch {
                        try {
                            container.api.createModulePackage(
                                buildJsonObject {
                                    put("course", courseId)
                                    put("courses", JsonArray(listOf(JsonPrimitive(courseId))))
                                    put("name", name.trim())
                                    put("fee", fee.trim())
                                    put("is_default", false)
                                    put("modules", JsonArray(selectedMods.map { JsonPrimitive(it) }))
                                },
                            )
                            showCreatePackage = false
                            feedback = "Created package $name."
                            loadAll()
                        } catch (t: Throwable) {
                            errorMsg = ApiErrorParser.parse(t)
                        }
                    }
                }) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showCreatePackage = false }) { Text("Cancel") } },
        )
    }
}

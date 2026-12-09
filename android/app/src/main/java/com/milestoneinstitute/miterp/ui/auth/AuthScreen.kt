package com.milestoneinstitute.miterp.ui.auth

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.milestoneinstitute.miterp.core.storage.AppPreferences
import com.milestoneinstitute.miterp.core.theme.LocalMitColors
import com.milestoneinstitute.miterp.ui.components.ErrorBanner
import com.milestoneinstitute.miterp.ui.components.MitCard

@Composable
fun AuthScreen(
    serverUrl: String,
    isSigningIn: Boolean,
    authError: String?,
    healthMessage: String?,
    onServerUrlChange: (String) -> Unit,
    onTestConnection: () -> Unit,
    onSignIn: (username: String, password: String) -> Unit,
    onRequestPasswordReset: (identifier: String, onDone: (Result<String>) -> Unit) -> Unit,
    onConfirmPasswordReset: (uid: String, token: String, newPass: String, confirmPass: String, onDone: (Result<String>) -> Unit) -> Unit,
) {
    val colors = LocalMitColors.current
    var username by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var showServerSheet by remember { mutableStateOf(false) }
    var showForgotDialog by remember { mutableStateOf(false) }
    var editableUrl by remember { mutableStateOf(serverUrl) }
    LaunchedEffect(serverUrl) {
        if (editableUrl.isBlank()) editableUrl = serverUrl
    }

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = colors.canvas,
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 28.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Box(
                modifier = Modifier
                    .size(56.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(colors.brand),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = "MIT",
                    color = colors.onBrand,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.ExtraBold,
                )
            }
            Spacer(modifier = Modifier.height(14.dp))
            Text(
                text = "MIT-ERP",
                style = MaterialTheme.typography.displaySmall,
                color = colors.ink,
            )
            Text(
                text = "Milestone Institute of Technology",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.muted,
            )

            Spacer(modifier = Modifier.height(24.dp))

            MitCard(modifier = Modifier.widthIn(max = 440.dp), contentPadding = PaddingValues(20.dp)) {
                Text("Sign in", style = MaterialTheme.typography.headlineSmall, color = colors.ink)
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    "Use your institute username or student admission number.",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.muted,
                )

                if (!authError.isNullOrBlank()) {
                    Spacer(modifier = Modifier.height(14.dp))
                    ErrorBanner(message = authError)
                }

                Spacer(modifier = Modifier.height(16.dp))

                OutlinedTextField(
                    value = username,
                    onValueChange = { username = it },
                    label = { Text("Username or Admission No.") },
                    leadingIcon = { Icon(Icons.Outlined.Person, contentDescription = null) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                    modifier = Modifier.fillMaxWidth(),
                )

                Spacer(modifier = Modifier.height(12.dp))

                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("Password") },
                    leadingIcon = { Icon(Icons.Outlined.Lock, contentDescription = null) },
                    trailingIcon = {
                        IconButton(onClick = { showPassword = !showPassword }) {
                            Icon(
                                imageVector = if (showPassword) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                                contentDescription = if (showPassword) "Hide password" else "Show password",
                            )
                        }
                    },
                    singleLine = true,
                    visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Password,
                        imeAction = ImeAction.Done,
                    ),
                    keyboardActions = KeyboardActions(
                        onDone = {
                            if (username.isNotBlank() && password.isNotBlank() && !isSigningIn) {
                                onSignIn(username.trim(), password)
                            }
                        },
                    ),
                    modifier = Modifier.fillMaxWidth(),
                )

                Spacer(modifier = Modifier.height(8.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    TextButton(onClick = { showServerSheet = !showServerSheet }) {
                        Icon(Icons.Outlined.Dns, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Server URL")
                    }
                    TextButton(onClick = { showForgotDialog = true }) {
                        Text("Forgot password?")
                    }
                }

                if (showServerSheet) {
                    Surface(
                        color = colors.surfaceAlt,
                        border = BorderStroke(1.dp, colors.line),
                        shape = MaterialTheme.shapes.small,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 8.dp),
                    ) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Text("Backend Server", style = MaterialTheme.typography.labelLarge, color = colors.ink)
                            Spacer(modifier = Modifier.height(6.dp))
                            OutlinedTextField(
                                value = editableUrl,
                                onValueChange = { editableUrl = it },
                                singleLine = true,
                                placeholder = { Text("http://127.0.0.1:8000") },
                                trailingIcon = {
                                    TextButton(onClick = { onServerUrlChange(editableUrl) }) {
                                        Text("Apply")
                                    }
                                },
                                modifier = Modifier.fillMaxWidth(),
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                AssistChip(
                                    onClick = {
                                        editableUrl = AppPreferences.DEFAULT_EMULATOR_URL
                                        onServerUrlChange(AppPreferences.DEFAULT_EMULATOR_URL)
                                    },
                                    label = { Text("Emulator 10.0.2.2") },
                                )
                                AssistChip(
                                    onClick = {
                                        editableUrl = AppPreferences.DEFAULT_USB_ADB_URL
                                        onServerUrlChange(AppPreferences.DEFAULT_USB_ADB_URL)
                                    },
                                    label = { Text("ADB / Local 127.0.0.1") },
                                )
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            OutlinedButton(
                                onClick = {
                                    onServerUrlChange(editableUrl)
                                    onTestConnection()
                                },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Icon(Icons.Outlined.WifiFind, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Test Connection")
                            }
                            if (!healthMessage.isNullOrBlank()) {
                                Spacer(modifier = Modifier.height(6.dp))
                                Text(
                                    text = healthMessage,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = if (healthMessage.startsWith("Connected")) colors.success else colors.danger,
                                )
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(10.dp))

                Button(
                    onClick = {
                        onServerUrlChange(editableUrl)
                        onSignIn(username.trim(), password)
                    },
                    enabled = !isSigningIn && username.isNotBlank() && password.isNotBlank(),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    shape = MaterialTheme.shapes.small,
                ) {
                    if (isSigningIn) {
                        CircularProgressIndicator(
                            color = colors.onBrand,
                            strokeWidth = 2.dp,
                            modifier = Modifier.size(20.dp),
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Text("Signing in...")
                    } else {
                        Text("Sign in to MIT-ERP")
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
            Text(
                text = "Connected to: $serverUrl",
                style = MaterialTheme.typography.labelSmall,
                color = colors.muted,
            )
        }
    }

    if (showForgotDialog) {
        PasswordResetDialog(
            onDismiss = { showForgotDialog = false },
            onRequestReset = onRequestPasswordReset,
            onConfirmReset = onConfirmPasswordReset,
        )
    }
}

@Composable
private fun PasswordResetDialog(
    onDismiss: () -> Unit,
    onRequestReset: (String, (Result<String>) -> Unit) -> Unit,
    onConfirmReset: (String, String, String, String, (Result<String>) -> Unit) -> Unit,
) {
    var step by remember { mutableIntStateOf(0) }
    var identifier by remember { mutableStateOf("") }
    var uid by remember { mutableStateOf("") }
    var token by remember { mutableStateOf("") }
    var newPass by remember { mutableStateOf("") }
    var confirmPass by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var feedback by remember { mutableStateOf<String?>(null) }
    var isError by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (step == 0) "Reset Password" else "Enter Reset Code") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (feedback != null) {
                    Text(
                        text = feedback.orEmpty(),
                        color = if (isError) LocalMitColors.current.danger else LocalMitColors.current.success,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
                if (step == 0) {
                    Text(
                        "Enter your username or registered email address to receive reset verification details.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                    OutlinedTextField(
                        value = identifier,
                        onValueChange = { identifier = it },
                        label = { Text("Username or Email") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                } else {
                    OutlinedTextField(value = uid, onValueChange = { uid = it }, label = { Text("UID") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = token, onValueChange = { token = it }, label = { Text("Token") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(
                        value = newPass,
                        onValueChange = { newPass = it },
                        label = { Text("New Password") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = confirmPass,
                        onValueChange = { confirmPass = it },
                        label = { Text("Confirm Password") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        },
        confirmButton = {
            if (step == 0) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = { step = 1 }) { Text("Have code?") }
                    Button(
                        enabled = !busy && identifier.isNotBlank(),
                        onClick = {
                            busy = true
                            onRequestReset(identifier.trim()) { res ->
                                busy = false
                                res.onSuccess { msg ->
                                    isError = false
                                    feedback = msg
                                    step = 1
                                }.onFailure { err ->
                                    isError = true
                                    feedback = err.message
                                }
                            }
                        },
                    ) { Text(if (busy) "Sending..." else "Send") }
                }
            } else {
                Button(
                    enabled = !busy && uid.isNotBlank() && token.isNotBlank() && newPass.isNotBlank(),
                    onClick = {
                        busy = true
                        onConfirmReset(uid.trim(), token.trim(), newPass, confirmPass) { res ->
                            busy = false
                            res.onSuccess { msg ->
                                isError = false
                                feedback = msg
                                onDismiss()
                            }.onFailure { err ->
                                isError = true
                                feedback = err.message
                            }
                        }
                    },
                ) { Text(if (busy) "Saving..." else "Reset Password") }
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        },
    )
}

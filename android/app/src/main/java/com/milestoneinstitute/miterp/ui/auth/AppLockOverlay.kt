package com.milestoneinstitute.miterp.ui.auth

import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Backspace
import androidx.compose.material.icons.outlined.Fingerprint
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.milestoneinstitute.miterp.R
import com.milestoneinstitute.miterp.core.theme.LocalMitColors
import com.milestoneinstitute.miterp.ui.components.EyebrowText

@Composable
fun AppLockOverlay(
    userName: String,
    biometricEnabled: Boolean,
    onVerifyPin: (String, (Boolean) -> Unit) -> Unit,
    onUnlocked: () -> Unit,
    onSignOutFallback: () -> Unit,
) {
    val colors = LocalMitColors.current
    val context = LocalContext.current
    var pin by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    val canUseBiometric = remember(context, biometricEnabled) {
        if (!biometricEnabled) return@remember false
        val mgr = BiometricManager.from(context)
        mgr.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) == BiometricManager.BIOMETRIC_SUCCESS
    }

    fun launchBiometric() {
        val activity = context as? FragmentActivity ?: return
        val executor = ContextCompat.getMainExecutor(activity)
        val prompt = BiometricPrompt(
            activity,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    onUnlocked()
                }
            },
        )
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle("Unlock MIT-ERP")
            .setSubtitle("Authenticate to access your institute workspace")
            .setNegativeButtonText("Use Quick PIN")
            .build()
        prompt.authenticate(info)
    }

    LaunchedEffect(canUseBiometric) {
        if (canUseBiometric) {
            launchBiometric()
        }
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
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Image(
                painter = painterResource(id = R.drawable.mit_mark_logo),
                contentDescription = "MIT-ERP",
                modifier = Modifier.size(64.dp),
            )
            Spacer(modifier = Modifier.height(10.dp))
            EyebrowText("MILESTONE INSTITUTE OF TECHNOLOGY")
            Spacer(modifier = Modifier.height(4.dp))
            Text("Unlock MIT-ERP", style = MaterialTheme.typography.headlineSmall, color = colors.ink)
            Text(
                text = if (userName.isNotBlank()) "Signed in as $userName" else "Enter your 4-digit Quick PIN",
                style = MaterialTheme.typography.bodySmall,
                color = colors.muted,
            )

            Spacer(modifier = Modifier.height(22.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                repeat(4) { index ->
                    val filled = index < pin.length
                    Box(
                        modifier = Modifier
                            .size(16.dp)
                            .clip(CircleShape)
                            .background(if (filled) colors.brand else colors.line),
                    )
                }
            }

            if (!errorMsg.isNullOrBlank()) {
                Spacer(modifier = Modifier.height(10.dp))
                Text(errorMsg.orEmpty(), color = colors.danger, style = MaterialTheme.typography.bodySmall)
            }

            Spacer(modifier = Modifier.height(28.dp))

            val rows = listOf(
                listOf("1", "2", "3"),
                listOf("4", "5", "6"),
                listOf("7", "8", "9"),
                listOf(if (canUseBiometric) "BIO" else "", "0", "DEL"),
            )

            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                rows.forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                        row.forEach { key ->
                            if (key.isEmpty()) {
                                Spacer(modifier = Modifier.size(68.dp))
                            } else {
                                Surface(
                                    modifier = Modifier
                                        .size(68.dp)
                                        .clip(CircleShape)
                                        .clickable {
                                            when (key) {
                                                "BIO" -> launchBiometric()
                                                "DEL" -> {
                                                    errorMsg = null
                                                    if (pin.isNotEmpty()) pin = pin.dropLast(1)
                                                }
                                                else -> {
                                                    if (pin.length < 4) {
                                                        errorMsg = null
                                                        pin += key
                                                        if (pin.length == 4) {
                                                            val candidate = pin
                                                            onVerifyPin(candidate) { ok ->
                                                                if (ok) {
                                                                    onUnlocked()
                                                                } else {
                                                                    errorMsg = "Incorrect PIN. Try again."
                                                                    pin = ""
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        },
                                    shape = CircleShape,
                                    color = colors.surface,
                                    tonalElevation = 1.dp,
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        when (key) {
                                            "BIO" -> Icon(Icons.Outlined.Fingerprint, contentDescription = "Biometric unlock", tint = colors.brand)
                                            "DEL" -> Icon(Icons.Outlined.Backspace, contentDescription = "Backspace", tint = colors.ink)
                                            else -> Text(key, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold, color = colors.ink)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(24.dp))
            TextButton(onClick = onSignOutFallback) {
                Text("Sign out instead")
            }
        }
    }
}

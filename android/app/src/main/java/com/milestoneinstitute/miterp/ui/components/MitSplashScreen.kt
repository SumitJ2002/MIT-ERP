package com.milestoneinstitute.miterp.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.milestoneinstitute.miterp.core.theme.LocalMitColors

@Composable
fun MitSplashOverlay(
    visible: Boolean,
) {
    val colors = LocalMitColors.current
    val isDark = colors.isDark

    val bgColor = if (isDark) Color(0xFF121211) else Color(0xFFF8F7F4)
    val emblemBg = if (isDark) Color(0xFF1B1B19) else Color(0xFFFFFFFF)
    val eyebrowColor = if (isDark) Color(0xFFF58B3C) else Color(0xFFC25000)
    val titleColor = if (isDark) Color(0xFFF3F1ED) else Color(0xFF1D1D1D)
    val barTrackColor = if (isDark) Color(0xFF2E2C29) else Color(0xFFE7E3DC)

    var entered by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { entered = true }

    val textAlpha by animateFloatAsState(
        targetValue = if (entered) 1f else 0f,
        animationSpec = tween(durationMillis = 380, delayMillis = 80, easing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)),
        label = "splashTextAlpha",
    )
    val textOffsetY by animateFloatAsState(
        targetValue = if (entered) 0f else 12f,
        animationSpec = tween(durationMillis = 380, delayMillis = 80, easing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)),
        label = "splashTextOffset",
    )

    val infinite = rememberInfiniteTransition(label = "mitSplashInfinite")
    val ringRotation by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1900, easing = CubicBezierEasing(0.42f, 0.04f, 0.58f, 0.96f)),
            repeatMode = RepeatMode.Restart,
        ),
        label = "splashRingSpin",
    )
    val haloRotation by infinite.animateFloat(
        initialValue = 360f,
        targetValue = 0f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 6000, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "splashHaloSpin",
    )
    val barFraction by infinite.animateFloat(
        initialValue = -0.55f,
        targetValue = 1.25f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1150, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "splashBarProgress",
    )

    AnimatedVisibility(
        visible = visible,
        exit = fadeOut(tween(340, easing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f))) +
            scaleOut(targetScale = 1.02f, animationSpec = tween(340)),
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(bgColor)
                .statusBarsPadding()
                .navigationBarsPadding(),
            contentAlignment = Alignment.Center,
        ) {
            // Subtle radial orange aura matching #app-launch-splash::before
            Canvas(modifier = Modifier.fillMaxSize()) {
                val center = Offset(size.width * 0.5f, size.height * 0.44f)
                val radius = size.minDimension * 0.65f
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(Color(0x1CEA6A08), Color.Transparent),
                        center = center,
                        radius = radius,
                    ),
                    radius = radius,
                    center = center,
                )
            }

            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                // Emblem with dashed counter-rotating halo + spinning split ring + crisp "MIT" letters
                Box(
                    modifier = Modifier.size(116.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Canvas(modifier = Modifier.size(112.dp)) {
                        rotate(degrees = haloRotation) {
                            drawCircle(
                                color = Color(0x5CEAA97D),
                                style = Stroke(
                                    width = 1.5.dp.toPx(),
                                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 10f), 0f),
                                ),
                            )
                        }
                    }

                    Surface(
                        shape = CircleShape,
                        color = emblemBg,
                        modifier = Modifier
                            .size(96.dp)
                            .shadow(elevation = 10.dp, shape = CircleShape, ambientColor = Color(0x1A25282B)),
                    ) {
                        Canvas(modifier = Modifier.fillMaxSize().padding(4.dp)) {
                            val scaleX = size.width / 64f
                            val scaleY = size.height / 64f
                            val ringStroke = 4.2f * scaleX
                            val pad = 6f * scaleX
                            val arcSize = Size(size.width - pad * 2f, size.height - pad * 2f)

                            // Spinning split arc (#ea6a08 top, #636466 bottom)
                            rotate(degrees = ringRotation) {
                                drawArc(
                                    color = Color(0xFFEA6A08),
                                    startAngle = 180f,
                                    sweepAngle = 180f,
                                    useCenter = false,
                                    topLeft = Offset(pad, pad),
                                    size = arcSize,
                                    style = Stroke(width = ringStroke, cap = StrokeCap.Round),
                                )
                                drawArc(
                                    color = Color(0xFF636466),
                                    startAngle = 0f,
                                    sweepAngle = 180f,
                                    useCenter = false,
                                    topLeft = Offset(pad, pad),
                                    size = arcSize,
                                    style = Stroke(width = ringStroke, cap = StrokeCap.Round),
                                )
                            }

                            // Stationary MIT vector mark matching index.html viewBox (0..64)
                            val mPath = Path().apply {
                                moveTo(12.5f * scaleX, 41f * scaleY)
                                lineTo(12.5f * scaleX, 23.5f * scaleY)
                                lineTo(16.5f * scaleX, 23.5f * scaleY)
                                lineTo(21.5f * scaleX, 34.2f * scaleY)
                                lineTo(26.5f * scaleX, 23.5f * scaleY)
                                lineTo(30.5f * scaleX, 23.5f * scaleY)
                                lineTo(30.5f * scaleX, 41f * scaleY)
                                lineTo(26.8f * scaleX, 41f * scaleY)
                                lineTo(26.8f * scaleX, 30.2f * scaleY)
                                lineTo(22.8f * scaleX, 39f * scaleY)
                                lineTo(20.2f * scaleX, 39f * scaleY)
                                lineTo(16.2f * scaleX, 30.2f * scaleY)
                                lineTo(16.2f * scaleX, 41f * scaleY)
                                close()
                            }
                            drawPath(path = mPath, color = Color(0xFFEA6A08))

                            drawRoundRect(
                                color = Color(0xFF636466),
                                topLeft = Offset(32.6f * scaleX, 21.5f * scaleY),
                                size = Size(4.6f * scaleX, 20.5f * scaleY),
                                cornerRadius = CornerRadius(0.8f * scaleX, 0.8f * scaleY),
                            )

                            val tPath = Path().apply {
                                moveTo(39.2f * scaleX, 23.5f * scaleY)
                                lineTo(51.5f * scaleX, 23.5f * scaleY)
                                lineTo(51.5f * scaleX, 27.1f * scaleY)
                                lineTo(47.2f * scaleX, 27.1f * scaleY)
                                lineTo(47.2f * scaleX, 41f * scaleY)
                                lineTo(43.3f * scaleX, 41f * scaleY)
                                lineTo(43.3f * scaleX, 27.1f * scaleY)
                                lineTo(39.2f * scaleX, 27.1f * scaleY)
                                close()
                            }
                            drawPath(path = tPath, color = Color(0xFFEA6A08))
                        }
                    }
                }

                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .alpha(textAlpha)
                        .offset(y = textOffsetY.dp),
                ) {
                    Text(
                        text = "MILESTONE INSTITUTE OF TECHNOLOGY",
                        color = eyebrowColor,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 1.8.sp,
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = "MIT-ERP",
                        color = titleColor,
                        fontSize = 23.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = (-0.4).sp,
                    )
                }

                // Sliding 124dp x 3.5dp progress bar matching .splash-bar
                Box(
                    modifier = Modifier
                        .alpha(textAlpha)
                        .width(124.dp)
                        .height(3.5.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(barTrackColor),
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val thumbW = size.width * 0.46f
                        val startX = barFraction * size.width
                        drawRoundRect(
                            brush = Brush.horizontalGradient(
                                colors = listOf(Color(0xFFEC6502), Color(0xFFE9A97D)),
                            ),
                            topLeft = Offset(startX, 0f),
                            size = Size(thumbW, size.height),
                            cornerRadius = CornerRadius(size.height / 2f, size.height / 2f),
                        )
                    }
                }
            }
        }
    }
}

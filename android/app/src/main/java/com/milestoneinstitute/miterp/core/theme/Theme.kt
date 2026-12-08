package com.milestoneinstitute.miterp.core.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat

enum class ThemePreference {
    SYSTEM,
    LIGHT,
    DARK,
}

val LocalMitColors = staticCompositionLocalOf { LightMitColors }

private val LightColorScheme = lightColorScheme(
    primary = LightMitColors.brand,
    onPrimary = LightMitColors.onBrand,
    primaryContainer = LightMitColors.brandSoftBg,
    onPrimaryContainer = BrandOrange700,
    secondary = BrandOrange500,
    onSecondary = LightMitColors.onBrand,
    secondaryContainer = LightMitColors.surfaceMuted,
    onSecondaryContainer = LightMitColors.ink,
    background = LightMitColors.canvas,
    onBackground = LightMitColors.ink,
    surface = LightMitColors.surface,
    onSurface = LightMitColors.ink,
    surfaceVariant = LightMitColors.surfaceAlt,
    onSurfaceVariant = LightMitColors.muted,
    outline = LightMitColors.line,
    outlineVariant = LightMitColors.line,
    error = LightMitColors.danger,
    onError = LightMitColors.onBrand,
    errorContainer = LightMitColors.dangerSoftBg,
    onErrorContainer = LightMitColors.danger,
)

private val DarkColorScheme = darkColorScheme(
    primary = DarkMitColors.brandBright,
    onPrimary = DarkMitColors.onBrand,
    primaryContainer = DarkMitColors.brandSoftBg,
    onPrimaryContainer = DarkMitColors.brandBright,
    secondary = DarkMitColors.brand,
    onSecondary = DarkMitColors.onBrand,
    secondaryContainer = DarkMitColors.surfaceMuted,
    onSecondaryContainer = DarkMitColors.ink,
    background = DarkMitColors.canvas,
    onBackground = DarkMitColors.ink,
    surface = DarkMitColors.surface,
    onSurface = DarkMitColors.ink,
    surfaceVariant = DarkMitColors.surfaceAlt,
    onSurfaceVariant = DarkMitColors.muted,
    outline = DarkMitColors.line,
    outlineVariant = DarkMitColors.line,
    error = DarkMitColors.danger,
    onError = DarkMitColors.canvas,
    errorContainer = DarkMitColors.dangerSoftBg,
    onErrorContainer = DarkMitColors.danger,
)

private val MitShapes = Shapes(
    extraSmall = RoundedCornerShape(6.dp),
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(14.dp),
    large = RoundedCornerShape(18.dp),
    extraLarge = RoundedCornerShape(24.dp),
)

@Composable
fun MitErpTheme(
    themePreference: ThemePreference = ThemePreference.SYSTEM,
    content: @Composable () -> Unit,
) {
    val isDark = when (themePreference) {
        ThemePreference.LIGHT -> false
        ThemePreference.DARK -> true
        ThemePreference.SYSTEM -> isSystemInDarkTheme()
    }
    val mitColors = if (isDark) DarkMitColors else LightMitColors
    val colorScheme = if (isDark) DarkColorScheme else LightColorScheme

    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window
            if (window != null) {
                WindowCompat.getInsetsController(window, view).isAppearanceLightStatusBars = !isDark
                WindowCompat.getInsetsController(window, view).isAppearanceLightNavigationBars = !isDark
            }
        }
    }

    CompositionLocalProvider(LocalMitColors provides mitColors) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = MitTypography,
            shapes = MitShapes,
            content = content,
        )
    }
}

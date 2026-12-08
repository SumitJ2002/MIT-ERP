package com.milestoneinstitute.miterp.core.theme

import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color

val BrandOrange500 = Color(0xFFEC6502)
val BrandOrange600 = Color(0xFFC25000)
val BrandOrange700 = Color(0xFFA84400)
val BrandOrangeDark = Color(0xFFD45800)
val BrandOrangeDarkBright = Color(0xFFF5822D)

@Immutable
data class MitColors(
    val canvas: Color,
    val surface: Color,
    val surfaceAlt: Color,
    val surfaceMuted: Color,
    val ink: Color,
    val muted: Color,
    val line: Color,
    val brand: Color,
    val brandBright: Color,
    val brandSoftBg: Color,
    val onBrand: Color,
    val success: Color,
    val successSoftBg: Color,
    val danger: Color,
    val dangerSoftBg: Color,
    val warn: Color,
    val warnSoftBg: Color,
    val info: Color,
    val infoSoftBg: Color,
    val sidebarBg: Color,
    val sidebarInk: Color,
    val sidebarMuted: Color,
    val isDark: Boolean,
)

val LightMitColors = MitColors(
    canvas = Color(0xFFF8F7F4),
    surface = Color(0xFFFFFFFF),
    surfaceAlt = Color(0xFFFAF9F7),
    surfaceMuted = Color(0xFFF4F2EE),
    ink = Color(0xFF171717),
    muted = Color(0xFF6F6D69),
    line = Color(0xFFE7E3DC),
    brand = BrandOrange600,
    brandBright = BrandOrange500,
    brandSoftBg = Color(0xFFFFF4EB),
    onBrand = Color(0xFFFFFFFF),
    success = Color(0xFF11653C),
    successSoftBg = Color(0xFFEDF9F2),
    danger = Color(0xFFB42318),
    dangerSoftBg = Color(0xFFFEF2F2),
    warn = Color(0xFF9A5409),
    warnSoftBg = Color(0xFFFFF8EB),
    info = Color(0xFF1D4ED8),
    infoSoftBg = Color(0xFFEFF6FF),
    sidebarBg = Color(0xFFFFFFFF),
    sidebarInk = Color(0xFF171717),
    sidebarMuted = Color(0xFF6F6D69),
    isDark = false,
)

val DarkMitColors = MitColors(
    canvas = Color(0xFF121211),
    surface = Color(0xFF1B1B19),
    surfaceAlt = Color(0xFF232220),
    surfaceMuted = Color(0xFF2A2926),
    ink = Color(0xFFF3F1ED),
    muted = Color(0xFFA6A198),
    line = Color(0xFF33312D),
    brand = BrandOrangeDark,
    brandBright = BrandOrangeDarkBright,
    brandSoftBg = Color(0xFF2E1E12),
    onBrand = Color(0xFFFFFFFF),
    success = Color(0xFF5AD695),
    successSoftBg = Color(0xFF13291E),
    danger = Color(0xFFFCA5A5),
    dangerSoftBg = Color(0xFF2D1616),
    warn = Color(0xFFFCD34D),
    warnSoftBg = Color(0xFF2A2112),
    info = Color(0xFF93C5FD),
    infoSoftBg = Color(0xFF162238),
    sidebarBg = Color(0xFF171715),
    sidebarInk = Color(0xFFF3F1ED),
    sidebarMuted = Color(0xFFA6A198),
    isDark = true,
)

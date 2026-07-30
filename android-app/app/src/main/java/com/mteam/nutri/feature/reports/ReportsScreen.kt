package com.mteam.nutri.feature.reports

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.mteam.nutri.AppContainer
import com.mteam.nutri.data.remote.model.*
import com.mteam.nutri.ui.components.ErrorState
import com.mteam.nutri.ui.components.MealCard
import com.mteam.nutri.ui.components.StreakCard
import com.mteam.nutri.ui.theme.MTeamGreen
import com.mteam.nutri.ui.theme.MTeamRed
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

private enum class ReportTab(val label: String) {
    DAILY("Diario"),
    WEEKLY("Semanal"),
    MONTHLY("Mensual"),
    HISTORY("Historial")
}

@Composable
fun ReportsScreen(container: AppContainer, onMeal: (String) -> Unit) {
    val viewModel: ReportsViewModel = viewModel(
        factory = ReportsViewModel.Factory(container.nutriRepository)
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    var tab by remember { mutableStateOf(ReportTab.DAILY) }

    Column(Modifier.fillMaxSize()) {
        Text(
            "Informes",
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Black,
            modifier = Modifier.padding(18.dp, 18.dp, 18.dp, 8.dp)
        )
        Row(
            Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 14.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            ReportTab.entries.forEach { choice ->
                FilterChip(
                    selected = choice == tab,
                    onClick = { tab = choice },
                    label = { Text(choice.label) }
                )
            }
        }
        when {
            state.loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator()
            }
            state.error != null -> ErrorState(
                state.error!!,
                viewModel::load,
                Modifier.fillMaxSize()
            )
            else -> when (tab) {
                ReportTab.DAILY -> state.daily?.let { DailyReportContent(it, state.streak) }
                ReportTab.WEEKLY -> state.weekly?.let { RangeReportContent(it, false) }
                ReportTab.MONTHLY -> state.monthly?.let { RangeReportContent(it, true, state.streak) }
                ReportTab.HISTORY -> MealHistory(state.meals, onMeal)
            }
        }
    }
}

@Composable
private fun DailyReportContent(daily: DashboardResponse, streak: StreakReport?) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier.fillMaxSize()
    ) {
        item {
            Text(
                formatDate(daily.date),
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )
        }
        item {
            SummaryCard(
                title = daily.goal.visibleName,
                calories = daily.consumed.calories,
                protein = daily.consumed.proteinGrams,
                carbs = daily.consumed.carbohydrateGrams,
                fat = daily.consumed.fatGrams,
                subtitle = "${daily.target.calories.toInt()} kcal objetivo · ${statusLabel(daily.status)}"
            )
        }
        item {
            LinearProgressIndicator(
                progress = {
                    if (daily.target.calories <= 0) 0f
                    else (daily.consumed.calories / daily.target.calories).coerceIn(0.0, 1.0).toFloat()
                },
                modifier = Modifier.fillMaxWidth().height(12.dp),
                color = statusColor(daily.status),
                strokeCap = StrokeCap.Round
            )
        }
        streak?.let { item { StreakCard(it.current, it.best) } }
        item {
            Text(
                "${daily.mealCount} comidas registradas",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold
            )
        }
        items(daily.recentMeals, key = { it.id }) { meal ->
            MealCard(meal, onClick = {})
        }
    }
}

@Composable
private fun RangeReportContent(
    report: RangeReport,
    showCalendar: Boolean,
    streak: StreakReport? = null
) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
        modifier = Modifier.fillMaxSize()
    ) {
        item {
            Text(
                "${formatDate(report.startDate)} — ${formatDate(report.endDate)}",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold
            )
        }
        item {
            SummaryCard(
                title = "Promedio por día con registros",
                calories = report.averages.calories.toDouble(),
                protein = report.averages.proteinGrams,
                carbs = report.averages.carbohydrateGrams,
                fat = report.averages.fatGrams,
                subtitle = "${report.compliancePercentage.toInt()}% de cumplimiento"
            )
        }
        item {
            StatusBreakdown(
                report.completedDays,
                report.incompleteDays,
                report.noRecordDays
            )
        }
        if (report.days.isNotEmpty()) {
            item {
                ReportChartCard("Evolución de calorías") {
                    CalorieChart(report.days, Modifier.fillMaxWidth().height(150.dp))
                }
            }
        }
        if (report.weight.points.isNotEmpty()) {
            item {
                ReportChartCard("Evolución de peso") {
                    WeightChart(report.weight.points, Modifier.fillMaxWidth().height(150.dp))
                    Text(
                        report.weight.change?.let { change ->
                            val sign = if (change > 0) "+" else ""
                            "Cambio del período: $sign$change kg"
                        } ?: "Se necesita más de un registro para calcular el cambio.",
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        }
        if (showCalendar) {
            streak?.let {
                item { StreakCard(it.current, it.best) }
                item { StatusCalendar(it.calendar) }
            }
            report.longestStreak?.let {
                item {
                    Text(
                        "Racha más larga del mes: $it días",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
        if (report.frequentMeals.isNotEmpty()) {
            item {
                Card {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Comidas frecuentes", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        report.frequentMeals.forEach {
                            Text("${it.name} · ${it.frequency} veces")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MealHistory(meals: List<MealSummary>, onMeal: (String) -> Unit) {
    if (meals.isEmpty()) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text("Todavía no hay comidas en el historial.")
        }
        return
    }
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier.fillMaxSize()
    ) {
        items(meals, key = { it.id }) { meal ->
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    runCatching {
                        OffsetDateTime.parse(meal.consumedAt).toLocalDate().format(
                            DateTimeFormatter.ofPattern("d MMM yyyy", Locale.forLanguageTag("es-AR"))
                        )
                    }.getOrDefault(meal.consumedAt.take(10)),
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                MealCard(meal, onClick = { onMeal(meal.id) })
            }
        }
    }
}

@Composable
private fun SummaryCard(
    title: String,
    calories: Double,
    protein: Double,
    carbs: Double,
    fat: Double,
    subtitle: String
) {
    Card {
        Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text("${calories.toInt()} kcal", style = MaterialTheme.typography.headlineMedium, color = MTeamRed)
            Text("P ${protein.toInt()} g · C ${carbs.toInt()} g · G ${fat.toInt()} g")
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun StatusBreakdown(completed: Int, incomplete: Int, noRecords: Int) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        StatusMetric("Completos", completed, MTeamGreen, Modifier.weight(1f))
        StatusMetric("Incompletos", incomplete, Color(0xFFFFA000), Modifier.weight(1f))
        StatusMetric("Sin registro", noRecords, Color.Gray, Modifier.weight(1f))
    }
}

@Composable
private fun StatusMetric(label: String, value: Int, color: Color, modifier: Modifier = Modifier) {
    Card(modifier) {
        Column(Modifier.fillMaxWidth().padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(value.toString(), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = color)
            Text(label, style = MaterialTheme.typography.labelSmall)
        }
    }
}

@Composable
private fun ReportChartCard(title: String, content: @Composable ColumnScope.() -> Unit) {
    Card {
        Column(
            Modifier.fillMaxWidth().padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            content = {
                Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                content()
            }
        )
    }
}

@Composable
private fun CalorieChart(days: List<ReportDay>, modifier: Modifier = Modifier) {
    val max = days.maxOfOrNull { it.calories }?.coerceAtLeast(1.0) ?: 1.0
    Canvas(modifier) {
        val step = if (days.size <= 1) size.width else size.width / (days.size - 1)
        val points = days.mapIndexed { index, day ->
            Offset(index * step, size.height - (day.calories / max).toFloat() * (size.height - 12.dp.toPx()))
        }
        points.zipWithNext().forEach { (start, end) ->
            drawLine(MTeamRed, start, end, strokeWidth = 4.dp.toPx(), cap = StrokeCap.Round)
        }
        points.forEach { drawCircle(MTeamRed, 4.dp.toPx(), it) }
    }
}

@Composable
private fun WeightChart(points: List<WeightPoint>, modifier: Modifier = Modifier) {
    val min = points.minOfOrNull { it.weightKg } ?: 0.0
    val max = points.maxOfOrNull { it.weightKg } ?: min
    val spread = (max - min).coerceAtLeast(1.0)
    Canvas(modifier) {
        val step = if (points.size <= 1) size.width / 2 else size.width / (points.size - 1)
        val coordinates = points.mapIndexed { index, point ->
            Offset(
                if (points.size <= 1) step else index * step,
                size.height - ((point.weightKg - min) / spread).toFloat() * (size.height - 16.dp.toPx()) - 8.dp.toPx()
            )
        }
        coordinates.zipWithNext().forEach { (start, end) ->
            drawLine(MTeamGreen, start, end, strokeWidth = 4.dp.toPx(), cap = StrokeCap.Round)
        }
        coordinates.forEach { drawCircle(MTeamGreen, 5.dp.toPx(), it) }
    }
}

@Composable
private fun StatusCalendar(days: List<CalendarDay>) {
    Card {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Calendario del mes", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            days.chunked(7).forEach { week ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    week.forEach { day ->
                        Box(
                            Modifier.weight(1f).aspectRatio(1f).background(
                                statusColor(day.status).copy(alpha = 0.85f),
                                CircleShape
                            ),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(day.date.takeLast(2), color = Color.White, style = MaterialTheme.typography.labelSmall)
                        }
                    }
                    repeat(7 - week.size) { Spacer(Modifier.weight(1f)) }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                CalendarLegend(MTeamGreen, "Completo")
                CalendarLegend(Color(0xFFFFA000), "Incompleto")
                CalendarLegend(Color.Gray, "Sin registro")
            }
        }
    }
}

@Composable
private fun CalendarLegend(color: Color, label: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(9.dp).background(color, RoundedCornerShape(3.dp)))
        Spacer(Modifier.width(4.dp))
        Text(label, style = MaterialTheme.typography.labelSmall)
    }
}

private fun statusColor(status: String): Color = when (status) {
    "completed" -> MTeamGreen
    "incomplete" -> Color(0xFFFFA000)
    "pending" -> Color(0xFF1976D2)
    else -> Color.Gray
}

private fun statusLabel(status: String): String = when (status) {
    "completed" -> "Día completo"
    "incomplete" -> "Día incompleto"
    "pending" -> "Día en curso"
    else -> "Sin registros"
}

private fun formatDate(date: String): String = runCatching {
    LocalDate.parse(date).format(DateTimeFormatter.ofPattern("d MMM yyyy", Locale.forLanguageTag("es-AR")))
}.getOrDefault(date)

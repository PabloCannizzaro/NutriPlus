package com.mteam.nutri.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.mteam.nutri.data.remote.model.MealSummary
import com.mteam.nutri.ui.theme.MTeamGreen
import com.mteam.nutri.ui.theme.MTeamRed
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

@Composable
fun CalorieRing(consumed: Double, target: Double, modifier: Modifier = Modifier) {
    val progress = if (target <= 0) 0f else (consumed / target).coerceIn(0.0, 1.0).toFloat()
    Box(modifier.size(190.dp), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val stroke = 18.dp.toPx()
            val inset = stroke / 2
            drawArc(
                color = androidx.compose.ui.graphics.Color(0xFFE0E0E0),
                startAngle = -90f,
                sweepAngle = 360f,
                useCenter = false,
                topLeft = Offset(inset, inset),
                size = Size(size.width - stroke, size.height - stroke),
                style = Stroke(stroke, cap = StrokeCap.Round)
            )
            drawArc(
                color = MTeamRed,
                startAngle = -90f,
                sweepAngle = 360f * progress,
                useCenter = false,
                topLeft = Offset(inset, inset),
                size = Size(size.width - stroke, size.height - stroke),
                style = Stroke(stroke, cap = StrokeCap.Round)
            )
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(consumed.toInt().toString(), style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.Black)
            Text("de ${target.toInt()} kcal", color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
fun MacroProgressCard(
    title: String,
    consumed: Double,
    target: Double,
    modifier: Modifier = Modifier
) {
    val progress = if (target <= 0) 0f else (consumed / target).coerceIn(0.0, 1.0).toFloat()
    Card(modifier) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(title, fontWeight = FontWeight.SemiBold)
            Text("${consumed.toInt()} / ${target.toInt()} g", style = MaterialTheme.typography.bodySmall)
            LinearProgressIndicator(
                progress = { progress },
                modifier = Modifier.fillMaxWidth().height(7.dp),
                strokeCap = StrokeCap.Round
            )
        }
    }
}

@Composable
fun StreakCard(current: Int, best: Int, modifier: Modifier = Modifier) {
    Card(modifier) {
        Row(
            Modifier.fillMaxWidth().padding(18.dp),
            horizontalArrangement = Arrangement.SpaceEvenly
        ) {
            Metric("Racha actual", "$current días")
            VerticalDivider(Modifier.height(44.dp))
            Metric("Mejor racha", "$best días")
        }
    }
}

@Composable
private fun Metric(label: String, value: String) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = MTeamGreen)
        Text(label, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
fun MealCard(meal: MealSummary, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Card(onClick = onClick, modifier = modifier) {
        Row(
            Modifier.fillMaxWidth().padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Surface(color = MTeamRed.copy(alpha = 0.12f), shape = RoundedCornerShape(12.dp)) {
                Text("🍽", modifier = Modifier.padding(12.dp))
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(meal.mealName, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    runCatching {
                        OffsetDateTime.parse(meal.consumedAt).format(DateTimeFormatter.ofPattern("HH:mm"))
                    }.getOrDefault(meal.mealType),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Text("${meal.totals.calories.toInt()} kcal", fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
fun EmptyState(title: String, message: String, modifier: Modifier = Modifier) {
    Column(
        modifier.padding(28.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Text(message, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
fun ErrorState(message: String, onRetry: () -> Unit, modifier: Modifier = Modifier) {
    Column(
        modifier.padding(28.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(message, color = MaterialTheme.colorScheme.error)
        OutlinedButton(onClick = onRetry) { Text("Reintentar") }
    }
}


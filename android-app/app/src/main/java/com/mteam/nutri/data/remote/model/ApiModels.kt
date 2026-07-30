package com.mteam.nutri.data.remote.model

data class ErrorEnvelope(val error: ApiError)
data class ApiError(val code: String, val message: String)

data class RegisterRequest(
    val name: String,
    val email: String,
    val password: String,
    val timezone: String,
    val deviceName: String
)

data class LoginRequest(
    val email: String,
    val password: String,
    val deviceName: String
)

data class RefreshRequest(val refreshToken: String)

data class UserSummary(val id: String, val email: String, val name: String)

data class AuthResponse(
    val accessToken: String,
    val refreshToken: String,
    val accessTokenExpiresAt: String,
    val refreshTokenExpiresAt: String,
    val refreshJti: String,
    val user: UserSummary
)

data class ExerciseProfile(
    val exercises: Boolean,
    val primaryExercise: String?,
    val strengthTraining: Boolean,
    val daysPerWeek: Int,
    val sessionMinutes: Int
)

data class GoalProfile(
    val type: String,
    val visibleName: String,
    val calories: Int,
    val proteinGrams: Double,
    val carbohydrateGrams: Double,
    val fatGrams: Double,
    val isManual: Boolean,
    val effectiveFrom: String
)

data class UserProfile(
    val id: String,
    val email: String,
    val name: String,
    val birthDate: String?,
    val biologicalSex: String,
    val heightCm: Double?,
    val currentWeightKg: Double?,
    val targetWeightKg: Double?,
    val activityLevel: String,
    val timezone: String,
    val exercise: ExerciseProfile,
    val goal: GoalProfile,
    val biometricEnabled: Boolean
)

data class UpdateProfileRequest(
    val name: String,
    val email: String,
    val birthDate: String?,
    val biologicalSex: String,
    val heightCm: Double?,
    val currentWeightKg: Double?,
    val targetWeightKg: Double?,
    val activityLevel: String,
    val timezone: String
)

data class UpdateExerciseRequest(
    val exercises: Boolean,
    val primaryExercise: String?,
    val strengthTraining: Boolean,
    val daysPerWeek: Int,
    val sessionMinutes: Int
)

data class GoalRequest(
    val goalType: String,
    val confirmed: Boolean = true,
    val useRecommendation: Boolean,
    val calories: Int? = null,
    val proteinGrams: Double? = null,
    val carbohydrateGrams: Double? = null,
    val fatGrams: Double? = null
)

data class NutritionRecommendation(
    val calories: Int,
    val proteinGrams: Double,
    val carbohydrateGrams: Double,
    val fatGrams: Double,
    val maintenanceCalories: Int,
    val estimatedDeficitCalories: Int,
    val estimatedWeeklyChangeKg: Double,
    val disclaimer: String
)

data class GoalUpdateResponse(
    val profile: UserProfile,
    val recommendation: NutritionRecommendation
)

data class WeightRequest(val weightKg: Double, val recordedAt: String)
data class WeightRecord(val id: String, val weightKg: Double, val recordedAt: String)

data class NutritionValues(
    val calories: Double,
    val proteinGrams: Double,
    val carbohydrateGrams: Double,
    val fatGrams: Double
)

data class DashboardGoal(val type: String, val visibleName: String)
data class StreakValues(val current: Int, val best: Int)

data class MealSummary(
    val id: String,
    val mealName: String,
    val mealType: String,
    val consumedAt: String,
    val totals: NutritionValues
)

data class DashboardResponse(
    val date: String,
    val timezone: String,
    val goal: DashboardGoal,
    val consumed: NutritionValues,
    val target: NutritionValues,
    val remaining: NutritionValues,
    val mealCount: Int,
    val status: String,
    val streak: StreakValues,
    val recentMeals: List<MealSummary>
)

data class MealItem(
    val id: String? = null,
    val name: String,
    val grams: Double,
    val calories: Double,
    val proteinGrams: Double,
    val carbohydrateGrams: Double,
    val fatGrams: Double,
    val cookingMethod: String,
    val confidence: Double? = null
)

data class MealDraft(
    val id: String,
    val mealName: String,
    val contextText: String?,
    val mealType: String,
    val needsClarification: Boolean,
    val questions: List<String>,
    val warnings: List<String>,
    val analyzedAt: String,
    val expiresAt: String,
    val items: List<MealItem>,
    val totals: NutritionValues
)

data class UpdateDraftRequest(
    val mealName: String,
    val mealType: String,
    val items: List<MealItem>
)

data class ConfirmDraftRequest(
    val mealType: String,
    val consumedAt: String
)

data class MealDetail(
    val id: String,
    val mealName: String,
    val mealType: String,
    val consumedAt: String,
    val totals: NutritionValues,
    val items: List<MealItem>,
    val createdAt: String,
    val updatedAt: String
)

data class UpdateMealRequest(
    val mealName: String,
    val mealType: String,
    val consumedAt: String,
    val items: List<MealItem>
)

data class ConsultationRequest(val threadId: String?, val message: String)
data class ConsultationMessage(
    val id: String,
    val role: String,
    val content: String,
    val hadImage: Boolean,
    val createdAt: String? = null
)

data class ConsultationResponse(
    val threadId: String,
    val mode: String,
    val notice: String,
    val userMessage: ConsultationMessage,
    val assistantMessage: ConsultationMessage
)

data class ConsultationThread(
    val id: String,
    val title: String,
    val createdAt: String,
    val updatedAt: String,
    val messages: List<ConsultationMessage>? = null
)

data class ReportDay(
    val date: String,
    val calories: Double,
    val proteinGrams: Double,
    val carbohydrateGrams: Double,
    val fatGrams: Double,
    val mealCount: Int,
    val status: String
)

data class ReportAverages(
    val calories: Int,
    val proteinGrams: Double,
    val carbohydrateGrams: Double,
    val fatGrams: Double
)

data class WeightPoint(val weightKg: Double, val recordedAt: String)
data class WeightEvolution(
    val initial: Double?,
    val final: Double?,
    val change: Double?,
    val points: List<WeightPoint>
)

data class FrequentMeal(val name: String, val frequency: Int)

data class RangeReport(
    val startDate: String,
    val endDate: String,
    val averages: ReportAverages,
    val completedDays: Int,
    val noRecordDays: Int,
    val incompleteDays: Int,
    val compliancePercentage: Double,
    val weight: WeightEvolution,
    val frequentMeals: List<FrequentMeal>,
    val days: List<ReportDay>,
    val month: String? = null,
    val longestStreak: Int? = null
)

data class CalendarDay(val date: String, val status: String)
data class StreakReport(
    val current: Int,
    val best: Int,
    val completedDaysInMonth: Int,
    val compliancePercentage: Double,
    val calendar: List<CalendarDay>
)


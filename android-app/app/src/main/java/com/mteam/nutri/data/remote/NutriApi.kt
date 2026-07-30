package com.mteam.nutri.data.remote

import com.mteam.nutri.data.remote.model.*
import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.http.*

interface NutriApi {
    @POST("api/auth/register")
    suspend fun register(@Body body: RegisterRequest): AuthResponse

    @POST("api/auth/login")
    suspend fun login(@Body body: LoginRequest): AuthResponse

    @POST("api/auth/refresh")
    suspend fun refresh(@Body body: RefreshRequest): AuthResponse

    @POST("api/auth/logout")
    suspend fun logout()

    @GET("api/user/profile")
    suspend fun profile(): UserProfile

    @PUT("api/user/profile")
    suspend fun updateProfile(@Body body: UpdateProfileRequest): UserProfile

    @PUT("api/user/exercise-profile")
    suspend fun updateExercise(@Body body: UpdateExerciseRequest): UserProfile

    @GET("api/user/goal/recommendation")
    suspend fun recommendation(@Query("goalType") goalType: String): NutritionRecommendation

    @PUT("api/user/goal")
    suspend fun updateGoal(@Body body: GoalRequest): GoalUpdateResponse

    @POST("api/user/weight")
    suspend fun addWeight(@Body body: WeightRequest): WeightRecord

    @GET("api/user/weight-history")
    suspend fun weightHistory(
        @Query("limit") limit: Int = 100,
        @Query("offset") offset: Int = 0
    ): List<WeightRecord>

    @GET("api/dashboard")
    suspend fun dashboard(@Query("date") date: String? = null): DashboardResponse

    @Multipart
    @POST("api/meals/analyze")
    suspend fun analyzeMeal(
        @Part image: MultipartBody.Part,
        @Part("contextText") contextText: RequestBody,
        @Part("mealType") mealType: RequestBody
    ): MealDraft

    @GET("api/meals/drafts/{id}")
    suspend fun draft(@Path("id") id: String): MealDraft

    @PUT("api/meals/drafts/{id}")
    suspend fun updateDraft(@Path("id") id: String, @Body body: UpdateDraftRequest): MealDraft

    @DELETE("api/meals/drafts/{id}")
    suspend fun discardDraft(@Path("id") id: String)

    @POST("api/meals/drafts/{id}/confirm")
    suspend fun confirmDraft(@Path("id") id: String, @Body body: ConfirmDraftRequest): MealDetail

    @GET("api/meals")
    suspend fun meals(
        @Query("from") from: String? = null,
        @Query("to") to: String? = null,
        @Query("limit") limit: Int = 30,
        @Query("offset") offset: Int = 0
    ): List<MealSummary>

    @GET("api/meals/{id}")
    suspend fun meal(@Path("id") id: String): MealDetail

    @PUT("api/meals/{id}")
    suspend fun updateMeal(@Path("id") id: String, @Body body: UpdateMealRequest): MealDetail

    @DELETE("api/meals/{id}")
    suspend fun deleteMeal(@Path("id") id: String)

    @POST("api/consultations")
    suspend fun consult(@Body body: ConsultationRequest): ConsultationResponse

    @Multipart
    @POST("api/consultations/image")
    suspend fun consultImage(
        @Part image: MultipartBody.Part,
        @Part("message") message: RequestBody,
        @Part("threadId") threadId: RequestBody?
    ): ConsultationResponse

    @GET("api/consultations")
    suspend fun consultationThreads(
        @Query("limit") limit: Int = 30,
        @Query("offset") offset: Int = 0
    ): List<ConsultationThread>

    @GET("api/consultations")
    suspend fun consultationThread(
        @Query("threadId") threadId: String,
        @Query("limit") limit: Int = 100,
        @Query("offset") offset: Int = 0
    ): ConsultationThread

    @GET("api/reports/weekly")
    suspend fun weeklyReport(@Query("endDate") endDate: String? = null): RangeReport

    @GET("api/reports/daily")
    suspend fun dailyReport(@Query("date") date: String? = null): DashboardResponse

    @GET("api/reports/monthly")
    suspend fun monthlyReport(@Query("month") month: String? = null): RangeReport

    @GET("api/streak")
    suspend fun streak(): StreakReport
}

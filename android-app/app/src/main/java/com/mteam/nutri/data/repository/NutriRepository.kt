package com.mteam.nutri.data.repository

import com.mteam.nutri.data.remote.NutriApi
import com.mteam.nutri.data.remote.apiCall
import com.mteam.nutri.data.remote.model.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File

class NutriRepository(private val api: NutriApi) {
    suspend fun profile() = apiCall { api.profile() }
    suspend fun updateProfile(request: UpdateProfileRequest) = apiCall { api.updateProfile(request) }
    suspend fun updateExercise(request: UpdateExerciseRequest) = apiCall { api.updateExercise(request) }
    suspend fun recommendation(goal: String) = apiCall { api.recommendation(goal) }
    suspend fun updateGoal(request: GoalRequest) = apiCall { api.updateGoal(request) }
    suspend fun addWeight(request: WeightRequest) = apiCall { api.addWeight(request) }
    suspend fun weightHistory() = apiCall { api.weightHistory() }
    suspend fun dashboard(date: String? = null) = apiCall { api.dashboard(date) }

    suspend fun analyzeMeal(file: File, context: String, mealType: String): MealDraft =
        apiCall {
            val mediaType = "image/jpeg".toMediaType()
            api.analyzeMeal(
                MultipartBody.Part.createFormData("image", file.name, file.asRequestBody(mediaType)),
                context.toRequestBody("text/plain".toMediaType()),
                mealType.toRequestBody("text/plain".toMediaType())
            )
        }

    suspend fun draft(id: String) = apiCall { api.draft(id) }

    suspend fun updateDraft(id: String, request: UpdateDraftRequest) =
        apiCall { api.updateDraft(id, request) }

    suspend fun discardDraft(id: String) = apiCall { api.discardDraft(id) }
    suspend fun confirmDraft(id: String, request: ConfirmDraftRequest) =
        apiCall { api.confirmDraft(id, request) }

    suspend fun meals(
        from: String? = null,
        to: String? = null,
        limit: Int = 100,
        offset: Int = 0
    ) = apiCall { api.meals(from, to, limit, offset) }
    suspend fun meal(id: String) = apiCall { api.meal(id) }
    suspend fun updateMeal(id: String, request: UpdateMealRequest) =
        apiCall { api.updateMeal(id, request) }

    suspend fun deleteMeal(id: String) = apiCall { api.deleteMeal(id) }

    suspend fun consult(threadId: String?, message: String) =
        apiCall { api.consult(ConsultationRequest(threadId, message)) }

    suspend fun consultImage(file: File, threadId: String?, message: String) =
        apiCall {
            api.consultImage(
                MultipartBody.Part.createFormData(
                    "image",
                    file.name,
                    file.asRequestBody("image/jpeg".toMediaType())
                ),
                message.toRequestBody("text/plain".toMediaType()),
                threadId?.toRequestBody("text/plain".toMediaType())
            )
        }

    suspend fun consultationThreads() = apiCall { api.consultationThreads() }
    suspend fun consultationThread(id: String) = apiCall { api.consultationThread(id) }
    suspend fun dailyReport() = apiCall { api.dailyReport() }
    suspend fun weeklyReport() = apiCall { api.weeklyReport() }
    suspend fun monthlyReport() = apiCall { api.monthlyReport() }
    suspend fun streak() = apiCall { api.streak() }
}

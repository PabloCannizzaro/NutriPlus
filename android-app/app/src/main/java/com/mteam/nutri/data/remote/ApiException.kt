package com.mteam.nutri.data.remote

import com.google.gson.Gson
import com.mteam.nutri.data.remote.model.ErrorEnvelope
import retrofit2.HttpException
import java.io.IOException

class NutriException(
    val code: String,
    override val message: String,
    val status: Int? = null
) : Exception(message)

suspend fun <T> apiCall(block: suspend () -> T): T =
    try {
        block()
    } catch (error: HttpException) {
        val parsed = runCatching {
            Gson().fromJson(error.response()?.errorBody()?.string(), ErrorEnvelope::class.java)
        }.getOrNull()
        throw NutriException(
            code = parsed?.error?.code ?: "HTTP_${error.code()}",
            message = parsed?.error?.message ?: "No pudimos completar la operación",
            status = error.code()
        )
    } catch (_: IOException) {
        throw NutriException("OFFLINE", "No hay conexión con el servidor")
    }


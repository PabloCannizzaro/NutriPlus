package com.mteam.nutri.data.remote

import com.mteam.nutri.BuildConfig
import com.mteam.nutri.core.security.SessionManager
import com.mteam.nutri.data.remote.model.RefreshRequest
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okhttp3.Authenticator
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Response
import okhttp3.Route
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

class ApiClient(private val sessions: SessionManager) {
    private val refreshMutex = Mutex()

    private val logging = HttpLoggingInterceptor().apply {
        level = if (BuildConfig.DEBUG) HttpLoggingInterceptor.Level.BASIC else HttpLoggingInterceptor.Level.NONE
        redactHeader("Authorization")
    }

    private val plainClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .addInterceptor(logging)
        .build()

    private val refreshApi: NutriApi = retrofit(plainClient).create(NutriApi::class.java)

    private val authenticatedClient = plainClient.newBuilder()
        .addInterceptor(Interceptor { chain ->
            val token = sessions.accessToken()
            val request = if (token == null) {
                chain.request()
            } else {
                chain.request().newBuilder()
                    .header("Authorization", "Bearer $token")
                    .build()
            }
            chain.proceed(request)
        })
        .authenticator(TokenAuthenticator())
        .build()

    val api: NutriApi = retrofit(authenticatedClient).create(NutriApi::class.java)
    val publicApi: NutriApi = refreshApi

    private fun retrofit(client: OkHttpClient): Retrofit =
        Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()

    private inner class TokenAuthenticator : Authenticator {
        override fun authenticate(route: Route?, response: Response): okhttp3.Request? {
            if (responseCount(response) >= 2 || response.request.url.encodedPath.endsWith("/refresh")) {
                runBlocking { sessions.expire() }
                return null
            }
            val previousToken = response.request.header("Authorization")?.removePrefix("Bearer ")
            return runBlocking {
                refreshMutex.withLock {
                    val currentToken = sessions.accessToken()
                    if (currentToken != null && currentToken != previousToken) {
                        return@withLock response.request.newBuilder()
                            .header("Authorization", "Bearer $currentToken")
                            .build()
                    }
                    val refresh = sessions.refreshToken() ?: return@withLock null
                    runCatching { refreshApi.refresh(RefreshRequest(refresh)) }
                        .onSuccess { sessions.save(it) }
                        .getOrNull()
                        ?.let {
                            response.request.newBuilder()
                                .header("Authorization", "Bearer ${it.accessToken}")
                                .build()
                        }
                        ?: run {
                            sessions.expire()
                            null
                        }
                }
            }
        }

        private fun responseCount(response: Response): Int {
            var current: Response? = response
            var count = 1
            while (current?.priorResponse != null) {
                count += 1
                current = current.priorResponse
            }
            return count
        }
    }
}


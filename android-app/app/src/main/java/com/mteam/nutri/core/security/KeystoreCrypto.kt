package com.mteam.nutri.core.security

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.os.Build
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class KeystoreCrypto {
    private val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }

    fun encrypt(plainText: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateStandardKey())
        return pack(cipher.iv, cipher.doFinal(plainText.toByteArray(Charsets.UTF_8)))
    }

    fun decrypt(value: String): String {
        val (iv, encrypted) = unpack(value)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateStandardKey(), GCMParameterSpec(128, iv))
        return cipher.doFinal(encrypted).toString(Charsets.UTF_8)
    }

    fun createBiometricEncryptionCipher(): Cipher =
        Cipher.getInstance(TRANSFORMATION).apply {
            init(Cipher.ENCRYPT_MODE, getOrCreateBiometricKey())
        }

    fun createBiometricDecryptionCipher(value: String): Cipher {
        val (iv, _) = unpack(value)
        return Cipher.getInstance(TRANSFORMATION).apply {
            init(Cipher.DECRYPT_MODE, getOrCreateBiometricKey(), GCMParameterSpec(128, iv))
        }
    }

    fun encryptWithCipher(cipher: Cipher, plainText: String): String =
        pack(cipher.iv, cipher.doFinal(plainText.toByteArray(Charsets.UTF_8)))

    fun decryptWithCipher(cipher: Cipher, packed: String): String {
        val (_, encrypted) = unpack(packed)
        return cipher.doFinal(encrypted).toString(Charsets.UTF_8)
    }

    fun deleteBiometricKey() {
        if (keyStore.containsAlias(BIOMETRIC_ALIAS)) keyStore.deleteEntry(BIOMETRIC_ALIAS)
    }

    private fun getOrCreateStandardKey(): SecretKey = getOrCreateKey(STANDARD_ALIAS, false)
    private fun getOrCreateBiometricKey(): SecretKey = getOrCreateKey(BIOMETRIC_ALIAS, true)

    private fun getOrCreateKey(alias: String, biometric: Boolean): SecretKey {
        (keyStore.getKey(alias, null) as? SecretKey)?.let { return it }
        val builder = KeyGenParameterSpec.Builder(
            alias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)
        if (biometric) {
            builder
                .setUserAuthenticationRequired(true)
                .setInvalidatedByBiometricEnrollment(true)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                builder.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
            } else {
                @Suppress("DEPRECATION")
                builder.setUserAuthenticationValidityDurationSeconds(-1)
            }
        }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE).run {
            init(builder.build())
            generateKey()
        }
    }

    private fun pack(iv: ByteArray, encrypted: ByteArray): String =
        "${Base64.encodeToString(iv, Base64.NO_WRAP)}:${Base64.encodeToString(encrypted, Base64.NO_WRAP)}"

    private fun unpack(value: String): Pair<ByteArray, ByteArray> {
        val pieces = value.split(":", limit = 2)
        require(pieces.size == 2) { "Dato cifrado inválido" }
        return Base64.decode(pieces[0], Base64.NO_WRAP) to
            Base64.decode(pieces[1], Base64.NO_WRAP)
    }

    companion object {
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val STANDARD_ALIAS = "m_team_nutri_session_v1"
        private const val BIOMETRIC_ALIAS = "m_team_nutri_biometric_gate_v1"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
    }
}

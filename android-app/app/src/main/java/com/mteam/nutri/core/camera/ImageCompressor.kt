package com.mteam.nutri.core.camera

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import androidx.exifinterface.media.ExifInterface
import androidx.core.graphics.scale
import java.io.ByteArrayOutputStream
import java.io.File

object ImageCompressor {
    private const val MAX_DIMENSION = 1_600
    private const val TARGET_MAX_BYTES = 4_500_000

    fun compress(source: File, output: File): File {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(source.absolutePath, bounds)
        require(bounds.outWidth > 0 && bounds.outHeight > 0) { "La fotografía no se pudo leer" }
        var sample = 1
        while (bounds.outWidth / sample > MAX_DIMENSION * 2 || bounds.outHeight / sample > MAX_DIMENSION * 2) {
            sample *= 2
        }
        val decoded = requireNotNull(
            BitmapFactory.decodeFile(
                source.absolutePath,
                BitmapFactory.Options().apply {
                    inSampleSize = sample
                    inPreferredConfig = Bitmap.Config.ARGB_8888
                }
            )
        ) { "La fotografía no se pudo decodificar" }
        val rotation = runCatching { ExifInterface(source).rotationDegrees }.getOrDefault(0)
        val rotated = if (rotation == 0) decoded else {
            Bitmap.createBitmap(
                decoded,
                0,
                0,
                decoded.width,
                decoded.height,
                Matrix().apply { postRotate(rotation.toFloat()) },
                true
            ).also { decoded.recycle() }
        }
        val scale = minOf(1f, MAX_DIMENSION.toFloat() / maxOf(rotated.width, rotated.height))
        val resized = if (scale < 1f) {
            rotated.scale(
                (rotated.width * scale).toInt(),
                (rotated.height * scale).toInt(),
                true
            ).also { rotated.recycle() }
        } else rotated

        var quality = 86
        var encoded: ByteArray
        do {
            encoded = ByteArrayOutputStream().use { stream ->
                resized.compress(Bitmap.CompressFormat.JPEG, quality, stream)
                stream.toByteArray()
            }
            quality -= 8
        } while (encoded.size > TARGET_MAX_BYTES && quality >= 54)
        resized.recycle()
        output.outputStream().use { it.write(encoded) }
        return output
    }
}

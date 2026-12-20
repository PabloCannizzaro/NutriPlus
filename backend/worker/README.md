# Nutri+ en Cloudflare

Desde backend ejecutar npm ci, npm run quality y node worker/build.mjs. Usar el módulo generado dist.mjs como index.mjs en nutriplus-api con metadata.json. Antes de publicar una actualización confirmar que los secretos cifrados existentes se conservarán. No incluir .env ni el directorio de compilación en el despliegue.

Hyperdrive NUTRI_DB usa la conexión directa de APPNUTRI sin caché de consultas. No hace falta DATABASE_URL en el Worker. NUTRI_LIMITS apunta a Quota, una clase SQLite de Durable Objects ya creada en la migración v1. En un entorno nuevo crear la clase con new_sqlite_classes. La tarea programada corre a los 35 minutos de cada hora en UTC. Revisar la cuota de CPU en cargas grandes.

Desplegar password.ts como index.ts de la función nutriplus-password del mismo proyecto Supabase. Mantener verify_jwt=true obligatoriamente. La plataforma verifica la firma antes de validar el rol de servicio. Se mantienen bcryptjs y el costo de producción. Las fotos persistentes usan el bucket privado meal-images. La imagen de análisis se mantiene en memoria durante la solicitud. Gemini se consulta por REST desde el Worker.

Mantener en secretos NODE_ENV=production, APP_ORIGIN, BCRYPT_ROUNDS, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, JWT_ACCESS_TTL, JWT_REFRESH_TTL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY, GEMINI_MODEL, GEMINI_TIMEOUT_MS, IMAGE_RETENTION_MINUTES, MAX_IMAGE_BYTES, DAILY_CALORIE_MIN_RATIO, DAILY_CALORIE_MAX_RATIO, DAILY_PROTEIN_MIN_RATIO y TRUST_PROXY.

El Android de la rama pruebas es anterior al diseño local. El APK de prueba 1.1.1 usa una copia del proyecto local personalizado con versionCode 3 y la propiedad Gradle API_BASE_URL_DEBUG apuntando al Worker. Preservar la firma de instalación. Para volver a Render compilar con la URL anterior https://m-team-nutri-api.onrender.com/ y aumentar el código de versión. Si se vuelve a Render como único servidor, retirar la programación de Workers.

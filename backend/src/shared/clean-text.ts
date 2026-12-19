export function cleanText(text: string) {
  return text.replace(/https?:\/\/\S+|\S+@\S+|[\da-f]{8}-[\da-f-]{27,}|\b[\w.-]{32,}\b/gi,"[omitido]")
    .replace(/(?:password|clave|contrase[nñ]a|bearer|token|api[_ -]?key)\s*[:=]?\s*\S+/gi,"[omitido]");
}

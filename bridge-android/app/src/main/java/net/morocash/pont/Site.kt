package net.morocash.pont

import java.net.URI

/** Le seul site qui a le droit de parler à l'imprimante. */
object Site {
    private val HOSTS = setOf("www.morocash.net", "morocash.net")

    fun isOurs(url: String?): Boolean {
        val uri = try {
            URI(url ?: return false)
        } catch (e: Exception) {
            // Adresse avec des caractères bruts : on ne garde que son origine.
            try {
                URI(url!!.substringBefore('?').substringBefore('#'))
            } catch (e: Exception) {
                return false
            }
        }
        return uri.scheme.equals("https", true) && uri.userInfo == null &&
            (uri.port == -1 || uri.port == 443) && uri.host?.lowercase() in HOSTS
    }

    private val CODE = Regex("^[a-f0-9]{64}$")

    /**
     * Lien « morocashpont://connexion?code=… » ouvert par le site : l'adresse
     * qui échange le code contre une session. Tout autre lien : null.
     */
    fun loginUrl(link: String?): String? {
        val uri = try {
            URI(link ?: return null)
        } catch (e: Exception) {
            return null
        }
        if (!uri.scheme.equals("morocashpont", true) || uri.host != "connexion") return null
        val code = uri.rawQuery?.split('&')?.firstNotNullOfOrNull { it.removePrefix("code=").takeIf { c -> c != it } }
        if (code == null || !CODE.matches(code)) return null
        return URI(BuildConfig.START_URL).resolve("/pont/connexion?code=$code").toString()
    }
}

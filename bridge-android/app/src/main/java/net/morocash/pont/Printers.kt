package net.morocash.pont

/** Les codes compris par la page (frontend/src/lib/print/types.ts). */
enum class Code { NOT_FOUND, DISCONNECTED, UNAVAILABLE, NOT_A_PRINTER, BLUETOOTH_OFF, PERMISSION, NOT_CHOSEN, FORBIDDEN }

class PrintFailure(val code: Code, cause: Throwable? = null) : Exception(code.name, cause)

data class Found(val id: String, val name: String, val type: String, val likely: Boolean = true)

/** Un moyen d'atteindre une imprimante. Les marques à SDK (Sunmi, iMin…) s'ajouteront ici. */
interface Transport {
    /** Début des identifiants de ses imprimantes : « bt: », « usb: », « net: ». */
    val prefix: String

    /** Envoie tout, ou lève [PrintFailure]. Jamais de second essai après le premier octet : le ticket sortirait deux fois. */
    fun print(id: String, bytes: ByteArray)
}

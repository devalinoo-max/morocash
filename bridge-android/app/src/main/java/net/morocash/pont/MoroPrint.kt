package net.morocash.pont

import android.content.Context
import android.util.Base64
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import kotlin.concurrent.thread

/** Ce que l'écran doit faire pour le pont. */
interface Host {
    fun isTrustedPage(): Boolean

    /** Demande ce qui manque au Bluetooth (autorisation, allumage), puis rappelle. */
    fun prepareBluetooth(then: () -> Unit)
    fun printPage()
    fun saveFile(name: String, mime: String, bytes: ByteArray): Boolean
}

/**
 * window.MoroPrint. Rien ne bloque la page : `print` rend un numéro de travail
 * et `listPrinters` l'état de la recherche ; la page repasse voir.
 */
class MoroPrint(
    context: Context,
    private val host: Host,
    private val bluetooth: BluetoothPrinters,
    private val usb: UsbPrinters,
    private val network: NetworkPrinters,
    private val jobs: PrintJobs,
) {
    private val prefs = context.getSharedPreferences("pont", Context.MODE_PRIVATE)
    private var search: Search? = null

    private inner class Search {
        val found = LinkedHashMap<String, Found>()
        @Volatile var running = true
        val startedAt = System.currentTimeMillis()

        fun add(f: Found) = synchronized(found) { found[f.id] = f }

        fun start() = thread(isDaemon = true) {
            try {
                attempt { usb.search(::add) }
                val wifi = thread(isDaemon = true) { attempt { network.search(onFound = ::add) } }
                val ready = CountDownLatch(1)
                host.prepareBluetooth { ready.countDown() }
                ready.await()
                attempt { bluetooth.search(::add) }
                wifi.join(15_000)
            } finally {
                running = false
            }
        }

        private fun attempt(work: () -> Unit) = try {
            work()
        } catch (e: Exception) {
            // Un moyen en panne n'empêche pas les autres.
        }
    }

    /** Vérifié à CHAQUE appel : seule la page MoroCash peut imprimer. */
    private fun guarded(work: () -> JSONObject): String =
        (if (host.isTrustedPage()) work() else error(Code.FORBIDDEN)).toString()

    private fun error(code: Code) = JSONObject().put("error", code.name)

    private fun bluetoothState() = when {
        !bluetooth.exists -> "none"
        !bluetooth.allowed() -> "denied"
        !bluetooth.enabled -> "off"
        else -> "ok"
    }

    @JavascriptInterface
    fun listPrinters(): String = guarded {
        val s = synchronized(this) {
            search?.takeUnless { !it.running && System.currentTimeMillis() - it.startedAt > 60_000 }
                ?: Search().also { search = it; it.start() }
        }
        val running = s.running
        val list = synchronized(s.found) { s.found.values.sortedByDescending { it.likely } }
        if (!running) synchronized(this) { if (search === s) search = null }
        JSONObject()
            .put("searching", running)
            .put("bluetooth", bluetoothState())
            .put("printers", JSONArray(list.map { JSONObject().put("id", it.id).put("name", it.name).put("type", it.type) }))
    }

    @JavascriptInterface
    fun selectPrinter(id: String): String = guarded {
        if (!jobs.knows(id)) error(Code.NOT_FOUND)
        else {
            prefs.edit().putString("printer", id).apply()
            JSONObject().put("ok", true)
        }
    }

    @JavascriptInterface
    fun print(base64EscPos: String, optionsJson: String): String = guarded {
        val id = try {
            JSONObject(optionsJson).optString("printer")
        } catch (e: Exception) {
            ""
        }.ifEmpty { prefs.getString("printer", "")!! }
        val bytes = try {
            Base64.decode(base64EscPos, Base64.DEFAULT)
        } catch (e: IllegalArgumentException) {
            ByteArray(0)
        }
        when {
            id.isEmpty() -> error(Code.NOT_CHOSEN)
            !jobs.knows(id) || bytes.isEmpty() -> error(Code.UNAVAILABLE)
            else -> JSONObject().put("job", jobs.submit(id, bytes).id)
        }
    }

    @JavascriptInterface
    fun status(): String = guarded {
        val all = JSONObject()
        jobs.all().forEach { j -> all.put(j.id, JSONObject().put("state", j.state).put("code", j.code?.name ?: JSONObject.NULL)) }
        JSONObject()
            .put("version", BuildConfig.VERSION_NAME)
            .put("printer", prefs.getString("printer", null) ?: JSONObject.NULL)
            .put("bluetooth", bluetoothState())
            .put("jobs", all)
    }

    @JavascriptInterface
    fun version(): String = if (host.isTrustedPage()) BuildConfig.VERSION_NAME else ""

    /** La WebView n'a pas de window.print() : la page est confiée à l'impression d'Android. */
    @JavascriptInterface
    fun printPage(): String = guarded {
        host.printPage()
        JSONObject().put("ok", true)
    }

    /** Ni de téléchargement de fichiers fabriqués par la page (PDF, exports). */
    @JavascriptInterface
    fun saveFile(name: String, mime: String, base64: String): String = guarded {
        val bytes = try {
            Base64.decode(base64, Base64.DEFAULT)
        } catch (e: IllegalArgumentException) {
            return@guarded error(Code.UNAVAILABLE)
        }
        JSONObject().put("ok", host.saveFile(safeName(name), mime, bytes))
    }

    companion object {
        fun safeName(name: String): String =
            name.replace(Regex("""[\\/:*?"<>|\p{Cntrl}]"""), "_").trim().trimStart('.').takeLast(100).ifEmpty { "fichier" }
    }
}

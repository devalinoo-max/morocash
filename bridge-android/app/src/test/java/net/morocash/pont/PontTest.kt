package net.morocash.pont

import android.bluetooth.BluetoothAdapter
import android.content.Intent
import android.util.Base64
import android.webkit.WebView
import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowBluetoothDevice
import java.io.ByteArrayOutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.util.Collections
import kotlin.concurrent.thread

/** Une imprimante réseau factice : garde tout ce qu'elle reçoit. */
class FakeNetworkPrinter(private val hang: Boolean = false) : AutoCloseable {
    private val server = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
    val received = ByteArrayOutputStream()
    val port get() = server.localPort
    private val reader = thread(isDaemon = true) {
        try {
            while (true) server.accept().use { s ->
                s.getInputStream().copyTo(received)
                if (hang) Thread.sleep(10_000)
            }
        } catch (e: Exception) {
            Unit
        }
    }

    override fun close() = server.close()
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], manifest = Config.NONE)
class PontTest {
    private val app get() = RuntimeEnvironment.getApplication()

    private class FakeHost(var trusted: Boolean = true) : Host {
        var saved: String? = null
        override fun isTrustedPage() = trusted
        override fun prepareBluetooth(then: () -> Unit) = then()
        override fun printPage() = Unit
        override fun saveFile(name: String, mime: String, bytes: ByteArray): Boolean {
            saved = "$name|$mime|${bytes.size}"
            return true
        }
    }

    private fun pont(host: Host, port: Int = 9100): MoroPrint {
        val bt = BluetoothPrinters(app)
        val usb = UsbPrinters(app)
        val net = NetworkPrinters(port)
        return MoroPrint(app, host, bt, usb, net, PrintJobs(listOf(bt, usb, net)))
    }

    private fun code(work: () -> Unit): Code {
        try {
            work()
        } catch (e: PrintFailure) {
            return e.code
        }
        fail("aurait dû échouer")
        throw IllegalStateException()
    }

    private fun waitJob(p: MoroPrint, id: String): JSONObject {
        repeat(200) {
            val j = JSONObject(p.status()).getJSONObject("jobs").getJSONObject(id)
            if (j.getString("state") != "running") return j
            Thread.sleep(50)
        }
        throw AssertionError("travail jamais fini")
    }

    @Test fun `seul le site MoroCash est accepte`() {
        for (ok in listOf("https://www.morocash.net/accueil", "https://morocash.net", "https://www.morocash.net:443/a?b=c|d#x"))
            assertTrue(ok, Site.isOurs(ok))
        for (no in listOf(
            null, "", "about:blank", "http://www.morocash.net/", "https://morocash.net.evil.com/", "https://evil.com/?https://www.morocash.net",
            "https://www.morocash.net@evil.com/", "https://evilmorocash.net/", "https://www.morocash.net:8443/", "javascript:alert(1)",
            "https://evil.com\\@www.morocash.net/", "data:text/html,https://www.morocash.net", "file:///www.morocash.net", "blob:https://www.morocash.net/x",
        )) assertFalse("$no", Site.isOurs(no))
    }

    @Test fun `nom de fichier sans chemin`() {
        assertEquals("_.._etc_passwd", MoroPrint.safeName("/../etc/passwd"))
        assertEquals("fichier", MoroPrint.safeName("  .. "))
        assertEquals("Reçu 12.pdf", MoroPrint.safeName("Reçu 12.pdf"))
    }

    @Test fun `reseau - tous les octets arrivent`() = FakeNetworkPrinter().use { p ->
        val bytes = ByteArray(60_000) { it.toByte() }
        NetworkPrinters(p.port).print("net:127.0.0.1", bytes)
        Thread.sleep(100)
        assertArrayEquals(bytes, p.received.toByteArray())
    }

    @Test fun `reseau - imprimante qui ne ferme pas la ligne`() = FakeNetworkPrinter(hang = true).use { p ->
        val start = System.currentTimeMillis()
        NetworkPrinters(p.port).print("net:127.0.0.1", byteArrayOf(1, 2, 3))
        assertTrue(System.currentTimeMillis() - start < 6000)
        assertArrayEquals(byteArrayOf(1, 2, 3), p.received.toByteArray())
    }

    @Test fun `reseau - eteinte ou hors boutique`() {
        val free = ServerSocket(0).use { it.localPort }
        assertEquals(Code.NOT_FOUND, code { NetworkPrinters(free).print("net:127.0.0.1", byteArrayOf(1)) })
        for (host in listOf("8.8.8.8", "example.com", "999.1.1.1", "", "1.2.3.4.5"))
            assertEquals(host, Code.NOT_FOUND, code { NetworkPrinters().print("net:$host", byteArrayOf(1)) })
    }

    @Test fun `reseau - la recherche trouve l imprimante`() = FakeNetworkPrinter().use { p ->
        val found = Collections.synchronizedList(ArrayList<String>())
        NetworkPrinters(p.port).search(listOf("127.0.0")) { found += it.id }
        assertTrue("$found", "net:127.0.0.1" in found)
    }

    @Test fun `page etrangere - tout est refuse`() {
        val host = FakeHost(trusted = false)
        val p = pont(host)
        for (answer in listOf(p.listPrinters(), p.selectPrinter("net:127.0.0.1"), p.print("QQ==", "{}"), p.status(), p.printPage(), p.saveFile("a", "b", "QQ==")))
            assertEquals("FORBIDDEN", JSONObject(answer).getString("error"))
        assertEquals("", p.version())
        assertNull(host.saved)
    }

    @Test fun `impression de bout en bout par la page`() = FakeNetworkPrinter().use { f ->
        val p = pont(FakeHost(), f.port)
        assertEquals("NOT_CHOSEN", JSONObject(p.print("QQ==", "{}")).getString("error"))
        assertTrue(JSONObject(p.selectPrinter("net:127.0.0.1")).getBoolean("ok"))
        val ticket = byteArrayOf(0x1b, 0x40, 0x41, -126)
        val job = JSONObject(p.print(Base64.encodeToString(ticket, Base64.NO_WRAP), "{}")).getString("job")
        assertEquals("done", waitJob(p, job).getString("state"))
        Thread.sleep(100)
        assertArrayEquals(ticket, f.received.toByteArray())
    }

    @Test fun `tickets a la suite, jamais meles`() = FakeNetworkPrinter().use { f ->
        val p = pont(FakeHost(), f.port)
        val ids = (1..5).map { n ->
            val b = Base64.encodeToString(ByteArray(3000) { n.toByte() }, Base64.NO_WRAP)
            JSONObject(p.print(b, """{"printer":"net:127.0.0.1"}""")).getString("job")
        }
        ids.forEach { assertEquals("done", waitJob(p, it).getString("state")) }
        Thread.sleep(200)
        val all = f.received.toByteArray()
        assertEquals(15_000, all.size)
        assertEquals(listOf(1, 2, 3, 4, 5), all.toList().map { it.toInt() }.fold(listOf<Int>()) { l, b -> if (l.lastOrNull() == b) l else l + b })
    }

    @Test fun `demandes invalides`() {
        val p = pont(FakeHost())
        assertEquals("NOT_FOUND", JSONObject(p.selectPrinter("../x")).getString("error"))
        assertEquals("NOT_FOUND", JSONObject(p.selectPrinter("bt:")).getString("error"))
        assertEquals("UNAVAILABLE", JSONObject(p.print("", """{"printer":"net:127.0.0.1"}""")).getString("error"))
        assertEquals("UNAVAILABLE", JSONObject(p.print("QQ==", """{"printer":"zzz:1"}""")).getString("error"))
        assertEquals("NOT_CHOSEN", JSONObject(p.print("QQ==", "pas du json")).getString("error"))
        val job = JSONObject(p.print("QQ==", """{"printer":"usb:1:2"}""")).getString("job")
        assertEquals("NOT_FOUND", waitJob(p, job).getString("code"))
    }

    @Test fun `fichier enregistre`() {
        val host = FakeHost()
        assertTrue(JSONObject(pont(host).saveFile("../r.pdf", "application/pdf", "QUJD")).getBoolean("ok"))
        assertEquals("_r.pdf|application/pdf|3", host.saved)
    }

    private fun bluetooth(vararg permissions: String): BluetoothAdapter {
        shadowOf(app).grantPermissions(*permissions)
        val adapter = app.getSystemService(android.bluetooth.BluetoothManager::class.java).adapter
        shadowOf(adapter).setState(BluetoothAdapter.STATE_ON)
        return adapter
    }

    @Test fun `bluetooth - sans autorisation puis eteint`() {
        assertEquals(Code.PERMISSION, code { BluetoothPrinters(app).print("bt:00:11:22:33:44:55", byteArrayOf(1)) })
        val adapter = bluetooth(android.Manifest.permission.BLUETOOTH_CONNECT)
        shadowOf(adapter).setState(BluetoothAdapter.STATE_OFF)
        assertEquals(Code.BLUETOOTH_OFF, code { BluetoothPrinters(app).print("bt:00:11:22:33:44:55", byteArrayOf(1)) })
    }

    @Test fun `bluetooth - les appareils jumeles qui peuvent etre une imprimante`() {
        val adapter = bluetooth(android.Manifest.permission.BLUETOOTH_CONNECT)
        val printer = ShadowBluetoothDevice.newInstance("00:11:22:33:44:55")
        shadowOf(printer).setName("InnerPrinter")
        shadowOf(printer).setType(android.bluetooth.BluetoothDevice.DEVICE_TYPE_CLASSIC)
        val le = ShadowBluetoothDevice.newInstance("00:11:22:33:44:66")
        shadowOf(le).setName("Balance")
        shadowOf(le).setType(android.bluetooth.BluetoothDevice.DEVICE_TYPE_LE)
        shadowOf(adapter).setBondedDevices(setOf(printer, le))
        val found = ArrayList<Found>()
        BluetoothPrinters(app).search { found += it }
        assertEquals(listOf("bt:00:11:22:33:44:55"), found.map { it.id })
        assertTrue(found[0].likely)
    }

    @Test fun `bluetooth - envoi SPP complet`() {
        bluetooth(android.Manifest.permission.BLUETOOTH_CONNECT)
        val p = BluetoothPrinters(app)
        // La fausse liaison ne garde que 1 Ko, jamais vidé.
        p.print("bt:00:11:22:33:44:55", ByteArray(1000) { 7 })
        assertEquals(Code.NOT_FOUND, code { p.print("bt:n-importe-quoi", byteArrayOf(1)) })
    }

    @Test fun `ecran - page MoroCash ouverte, le reste sort de l app`() {
        val a = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        val web = (a.findViewById<android.view.ViewGroup>(android.R.id.content).getChildAt(0) as android.view.ViewGroup).getChildAt(0) as WebView
        assertEquals("https://www.morocash.net/accueil", shadowOf(web).lastLoadedUrl)
        assertTrue(web.settings.userAgentString.contains("MoroCashPont/"))
        assertFalse(web.settings.allowFileAccess)
        assertTrue(shadowOf(web).getJavascriptInterface("MoroPrint") is MoroPrint)

        fun ask(url: String) = shadowOf(web).webViewClient.shouldOverrideUrlLoading(web, request(url))
        assertFalse(ask("https://www.morocash.net/caisse"))
        assertTrue(ask("https://wa.me/225?text=a"))
        assertEquals(Intent.ACTION_VIEW, shadowOf(a).nextStartedActivity.action)
        assertTrue(ask("about:blank"))
        assertTrue(ask("intent://x#Intent;scheme=a;end"))
        assertTrue(ask("file:///sdcard/a"))
        assertNull(shadowOf(a).nextStartedActivity)
        // Un cadre étranger dans la page ne s'affiche pas, donc n'a pas l'imprimante.
        assertEquals(null, shadowOf(web).webViewClient.shouldInterceptRequest(web, request("https://evil.com/", false, "text/html"))!!.data)
        assertNull(shadowOf(web).webViewClient.shouldInterceptRequest(web, request("https://res.cloudinary.com/a.png", false, "image/*")))
    }

    @Test fun `ouverture - le lien du site ouvre le pont deja connecte, rien d autre`() {
        val code = "ab12".repeat(16)
        assertEquals("https://www.morocash.net/pont/connexion?code=$code", Site.loginUrl("morocashpont://connexion?code=$code"))
        for (bad in listOf(null, "", "morocashpont://connexion", "morocashpont://connexion?code=zz",
            "morocashpont://autre?code=$code", "https://connexion?code=$code", "morocashpont://connexion?code=${code}x",
            "morocashpont://connexion?code=$code%2F..%2Fx", "morocashpont://connexion?code=../$code")) {
            assertNull(bad, Site.loginUrl(bad))
        }

        val link = Intent(Intent.ACTION_VIEW, android.net.Uri.parse("morocashpont://connexion?code=$code"))
        val opened = Robolectric.buildActivity(MainActivity::class.java, link).setup().get()
        assertEquals("https://www.morocash.net/pont/connexion?code=$code", shadowOf(webOf(opened)).lastLoadedUrl)

        // Déjà ouvert : le nouveau lien y entre aussi ; un lien piégé ne change rien.
        val c = Robolectric.buildActivity(MainActivity::class.java).setup()
        c.newIntent(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("morocashpont://connexion?code=zz")))
        assertEquals("https://www.morocash.net/accueil", shadowOf(webOf(c.get())).lastLoadedUrl)
        c.newIntent(link)
        assertEquals("https://www.morocash.net/pont/connexion?code=$code", shadowOf(webOf(c.get())).lastLoadedUrl)
    }

    private fun webOf(a: MainActivity) =
        (a.findViewById<android.view.ViewGroup>(android.R.id.content).getChildAt(0) as android.view.ViewGroup).getChildAt(0) as WebView

    private fun request(url: String, main: Boolean = true, accept: String = "text/html") = object : android.webkit.WebResourceRequest {
        override fun getUrl() = android.net.Uri.parse(url)
        override fun isForMainFrame() = main
        override fun isRedirect() = false
        override fun hasGesture() = true
        override fun getMethod() = "GET"
        override fun getRequestHeaders() = mutableMapOf("Accept" to accept)
    }
}

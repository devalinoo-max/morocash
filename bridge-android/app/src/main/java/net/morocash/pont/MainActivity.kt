package net.morocash.pont

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.DownloadManager
import android.bluetooth.BluetoothAdapter
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.print.PrintManager
import android.provider.MediaStore
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** MoroCash en plein écran, avec l'imprimante en plus. */
class MainActivity : Activity(), Host {
    private lateinit var web: WebView
    private lateinit var offline: View
    private lateinit var bluetooth: BluetoothPrinters

    private val permissionAnswers = HashMap<Int, () -> Unit>()
    private val activityAnswers = HashMap<Int, (Int, Intent?) -> Unit>()
    private var nextRequest = 1

    @SuppressLint("SetJavaScriptEnabled", "AddJavascriptInterface")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        bluetooth = BluetoothPrinters(applicationContext)
        val usb = UsbPrinters(applicationContext)
        val network = NetworkPrinters()
        val jobs = PrintJobs(listOf(bluetooth, usb, network))

        web = WebView(this)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            @Suppress("DEPRECATION")
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = false
            setSupportZoom(false)
            userAgentString = "$userAgentString MoroCashPont/${BuildConfig.VERSION_NAME}"
        }
        CookieManager.getInstance().setAcceptCookie(true)
        web.webViewClient = Client()
        web.webChromeClient = Chrome()
        web.addJavascriptInterface(MoroPrint(applicationContext, this, bluetooth, usb, network, jobs), "MoroPrint")

        offline = offlineView()
        setContentView(FrameLayout(this).apply {
            addView(web, FrameLayout.LayoutParams(-1, -1))
            addView(offline, FrameLayout.LayoutParams(-1, -1))
        })
        web.loadUrl(Site.loginUrl(intent?.dataString) ?: BuildConfig.START_URL)
        warnIfTooOld()
    }

    /** Déjà ouvert : le lien « Ouvrir le pont » du site y entre quand même connecté. */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        Site.loginUrl(intent.dataString)?.let { web.loadUrl(it) }
    }

    /** La page ne s'affiche pas sur les vieux moteurs : autant le dire clairement. */
    private fun warnIfTooOld() {
        val version = Regex("""Chrome/(\d+)""").find(web.settings.userAgentString)?.groupValues?.get(1)?.toInt() ?: return
        if (version >= 111) return
        AlertDialog.Builder(this)
            .setTitle("Mise à jour conseillée")
            .setMessage("Cet appareil est trop ancien pour bien afficher MoroCash. Mets à jour « Android System WebView » et « Chrome » dans le Play Store.")
            .setPositiveButton("D’accord", null)
            .show()
    }

    private fun offlineView() = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        setBackgroundColor(0xFFFFFFFF.toInt())
        setPadding(64, 64, 64, 64)
        visibility = View.GONE
        isClickable = true
        addView(TextView(context).apply {
            text = "Pas de connexion. Ouvre MoroCash une première fois avec Internet ; ensuite il marche aussi sans."
            textSize = 17f
            gravity = Gravity.CENTER
            setTextColor(0xFF1E1B4B.toInt())
        })
        addView(Button(context).apply {
            text = "Réessayer"
            setOnClickListener {
                web.loadUrl(BuildConfig.START_URL)
            }
        })
    }

    private inner class Client : WebViewClient() {
        private var failed = false

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url.toString()
            if (Site.isOurs(url)) return false
            // Le reste (WhatsApp, appel, sites) sort de l'app : ici, il aurait l'imprimante.
            if (request.isForMainFrame) openOutside(url)
            return true
        }

        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            val html = request.requestHeaders["Accept"]?.startsWith("text/html") == true
            return if (html && !Site.isOurs(request.url.toString())) WebResourceResponse("text/plain", "utf-8", null) else null
        }

        override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
            failed = false
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (!request.isForMainFrame) return
            failed = true
            offline.visibility = View.VISIBLE
        }

        override fun onPageFinished(view: WebView, url: String) {
            if (!failed) offline.visibility = View.GONE
            CookieManager.getInstance().flush()
        }
    }

    private fun openOutside(url: String) {
        val scheme = Uri.parse(url).scheme?.lowercase()
        if (scheme !in setOf("http", "https", "tel", "mailto", "sms", "whatsapp")) return
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (e: ActivityNotFoundException) {
            say("Aucune application ne peut ouvrir ce lien.")
        }
    }

    private inner class Chrome : WebChromeClient() {
        override fun onPermissionRequest(request: PermissionRequest) {
            val camera = PermissionRequest.RESOURCE_VIDEO_CAPTURE
            if (!Site.isOurs(request.origin.toString()) || camera !in request.resources) return request.deny()
            withPermissions(listOf(Manifest.permission.CAMERA)) {
                if (granted(Manifest.permission.CAMERA)) request.grant(arrayOf(camera)) else request.deny()
            }
        }

        override fun onShowFileChooser(view: WebView, done: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            if (params.isCaptureEnabled && Build.VERSION.SDK_INT >= 29) takePhoto(done)
            else pick(params.createIntent().apply {
                if (params.mode == FileChooserParams.MODE_OPEN_MULTIPLE) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            }, done) { code, data -> FileChooserParams.parseResult(code, data) }
            return true
        }
    }

    private fun takePhoto(done: ValueCallback<Array<Uri>>) = withPermissions(listOf(Manifest.permission.CAMERA)) {
        val target = if (!granted(Manifest.permission.CAMERA)) null else contentResolver.insert(
            MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
            ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, "morocash-${System.currentTimeMillis()}.jpg")
                put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
            },
        )
        if (target == null) done.onReceiveValue(null)
        else pick(Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, target), done) { code, _ ->
            if (code == RESULT_OK) arrayOf(target)
            else null.also { contentResolver.delete(target, null, null) }
        }
    }

    private fun pick(intent: Intent, done: ValueCallback<Array<Uri>>, read: (Int, Intent?) -> Array<Uri>?) =
        launch(intent, onMissing = { done.onReceiveValue(read(RESULT_CANCELED, null)) }) { code, data -> done.onReceiveValue(read(code, data)) }

    // --- Pont -----------------------------------------------------------------

    /** Appelé hors du fil principal, le seul autorisé à lire l'adresse affichée. */
    override fun isTrustedPage(): Boolean {
        var ours = false
        val read = CountDownLatch(1)
        runOnUiThread {
            ours = Site.isOurs(web.url)
            read.countDown()
        }
        return read.await(3, TimeUnit.SECONDS) && ours
    }

    override fun prepareBluetooth(then: () -> Unit) = runOnUiThread {
        val missing = bluetooth.missingPermissions()
        if (missing.isEmpty()) return@runOnUiThread switchOn(then)
        AlertDialog.Builder(this)
            .setTitle("Trouver ton imprimante")
            .setMessage(
                if (Build.VERSION.SDK_INT >= 31) "Pour trouver ton imprimante Bluetooth, MoroCash a besoin de ton accord. Touche « Autoriser » juste après."
                else "Pour chercher une imprimante Bluetooth, cet Android demande l’accès à la position. MoroCash n’enregistre pas où tu es.",
            )
            .setCancelable(false)
            .setPositiveButton("Continuer") { _, _ -> withPermissions(missing) { switchOn(then) } }
            .setNegativeButton("Plus tard") { _, _ -> switchOn(then) }
            .show()
    }

    private fun switchOn(then: () -> Unit) {
        if (!bluetooth.exists || !bluetooth.allowed() || bluetooth.enabled) return then()
        launch(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), onMissing = then) { _, _ -> then() }
    }

    override fun printPage() = runOnUiThread {
        val name = web.title?.ifBlank { null } ?: "MoroCash"
        (getSystemService(PRINT_SERVICE) as? PrintManager)?.print(name, web.createPrintDocumentAdapter(name), null)
    }

    override fun saveFile(name: String, mime: String, bytes: ByteArray): Boolean = try {
        if (Build.VERSION.SDK_INT >= 29) saveRecent(name, mime, bytes) else saveOld(name, mime, bytes)
        true
    } catch (e: Exception) {
        runOnUiThread { say("Le fichier n’a pas pu être enregistré.") }
        false
    }

    @android.annotation.TargetApi(29)
    private fun saveRecent(name: String, mime: String, bytes: ByteArray) {
        val uri = contentResolver.insert(
            MediaStore.Downloads.EXTERNAL_CONTENT_URI,
            ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, name)
                put(MediaStore.Downloads.MIME_TYPE, mime)
            },
        ) ?: throw IllegalStateException()
        contentResolver.openOutputStream(uri)!!.use { it.write(bytes) }
        runOnUiThread {
            say("Enregistré dans Téléchargements")
            try {
                startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
            } catch (e: ActivityNotFoundException) {
                // Rien pour l'ouvrir : il est quand même enregistré.
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun saveOld(name: String, mime: String, bytes: ByteArray) = runOnUiThread {
        withPermissions(listOf(Manifest.permission.WRITE_EXTERNAL_STORAGE)) {
            try {
                val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS).apply { mkdirs() }
                val file = File(dir, name).apply { writeBytes(bytes) }
                (getSystemService(DOWNLOAD_SERVICE) as DownloadManager)
                    .addCompletedDownload(name, name, true, mime, file.path, bytes.size.toLong(), true)
                say("Enregistré dans Téléchargements")
            } catch (e: Exception) {
                say("Le fichier n’a pas pu être enregistré.")
            }
        }
    }

    private fun say(text: String) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

    // --- Réponses du système ---------------------------------------------------

    private fun granted(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED

    private fun withPermissions(wanted: List<String>, then: () -> Unit) {
        val missing = wanted.filterNot(::granted)
        if (missing.isEmpty()) return then()
        val code = nextRequest++
        permissionAnswers[code] = then
        requestPermissions(missing.toTypedArray(), code)
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
        permissionAnswers.remove(code)?.invoke()
    }

    @Suppress("DEPRECATION")
    private fun launch(intent: Intent, onMissing: () -> Unit, then: (Int, Intent?) -> Unit) {
        val code = nextRequest++
        activityAnswers[code] = then
        try {
            startActivityForResult(intent, code)
        } catch (e: Exception) {
            activityAnswers.remove(code)
            onMissing()
        }
    }

    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        activityAnswers.remove(code)?.invoke(result, data)
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode != KeyEvent.KEYCODE_BACK) return super.onKeyDown(keyCode, event)
        if (web.canGoBack()) web.goBack() else moveTaskToBack(true)
        return true
    }

    override fun onPause() {
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }
}
